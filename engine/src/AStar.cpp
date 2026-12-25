#include "AStar.h"

#include <algorithm>
#include <chrono>
#include <limits>
#include <queue>
#include <unordered_map>
#include <unordered_set>

namespace routex {

namespace {

struct AStarEntry {
    double fScore;
    double gScore;
    std::string node;
    bool operator>(const AStarEntry& other) const {
        if (fScore != other.fScore) return fScore > other.fScore;
        if (gScore != other.gScore) return gScore < other.gScore; // Prefer deeper nodes on tie
        return node > other.node;
    }
};

std::vector<std::pair<std::string, double>> snapshotOpen(
    const std::priority_queue<AStarEntry, std::vector<AStarEntry>, std::greater<AStarEntry>>& pq,
    const std::unordered_set<std::string>& closed,
    size_t limit = 8
) {
    std::priority_queue<AStarEntry, std::vector<AStarEntry>, std::greater<AStarEntry>> copy = pq;
    std::vector<std::pair<std::string, double>> out;
    std::unordered_set<std::string> seen;
    while (!copy.empty() && out.size() < limit) {
        AStarEntry top = copy.top();
        copy.pop();
        if (closed.find(top.node) != closed.end()) continue;
        if (seen.find(top.node) != seen.end()) continue;
        seen.insert(top.node);
        out.push_back(std::make_pair(top.node, top.fScore));
    }
    return out;
}

} // namespace

AStarResult AStar::run(
    const Graph& graph,
    const std::string& source,
    const std::string& target,
    OptimizationObjective objective,
    bool recordTrace
) {
    AStarResult res;
    res.metrics.algorithm = "astar";
    res.metrics.objective = objectiveToString(objective);

    auto startTime = std::chrono::high_resolution_clock::now();

    if (graph.vertexCount() == 0) {
        res.metrics.errorMessage = "Graph is empty";
        return res;
    }
    if (!graph.hasVertex(source)) {
        res.metrics.errorMessage = "Source vertex not found: " + source;
        return res;
    }
    if (!graph.hasVertex(target)) {
        res.metrics.errorMessage = "Destination vertex not found: " + target;
        return res;
    }

    if (source == target) {
        res.metrics.found = true;
        res.metrics.path.push_back(source);
        res.metrics.visitedNodes = 1;
        res.metrics.estimatedMemoryBytes = graph.estimateMemoryBytes();
        if (recordTrace) {
            TraceEvent ev;
            ev.step = 1;
            ev.type = "found";
            ev.node = source;
            ev.visitedCount = 1;
            res.trace.push_back(ev);
        }
        auto endTime = std::chrono::high_resolution_clock::now();
        res.metrics.executionTimeMs = std::chrono::duration<double, std::milli>(endTime - startTime).count();
        return res;
    }

    // Ensure heuristic admissibility bounds are computed before starting search
    graph.recomputeAdmissibilityBounds();

    std::unordered_map<std::string, double> gScore;
    std::unordered_map<std::string, std::string> prev;
    std::unordered_map<std::string, std::string> prevEdgeId;
    std::unordered_set<std::string> closed;
    std::priority_queue<AStarEntry, std::vector<AStarEntry>, std::greater<AStarEntry>> openSet;

    const double kInf = std::numeric_limits<double>::infinity();
    const std::unordered_map<std::string, Vertex>& verts = graph.vertices();
    gScore.reserve(verts.size());
    for (std::unordered_map<std::string, Vertex>::const_iterator it = verts.begin(); it != verts.end(); ++it) {
        gScore[it->first] = kInf;
    }

    double h0 = graph.heuristicCost(source, target, objective);
    gScore[source] = 0.0;
    openSet.push(AStarEntry{h0, 0.0, source});

    int stepCounter = 0;
    int maxTraceEvents = 600;
    bool found = false;

    while (!openSet.empty()) {
        AStarEntry current = openSet.top();
        openSet.pop();

        if (closed.find(current.node) != closed.end()) {
            if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
                TraceEvent ev;
                ev.step = ++stepCounter;
                ev.type = "pop_stale";
                ev.node = current.node;
                ev.distance = current.gScore;
                ev.fScore = current.fScore;
                ev.heuristic = current.fScore - current.gScore;
                ev.queueSize = static_cast<int>(openSet.size());
                ev.visitedCount = static_cast<int>(closed.size());
                res.trace.push_back(ev);
            }
            continue;
        }

        closed.insert(current.node);
        res.metrics.visitedNodes = static_cast<int>(closed.size());

        if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
            TraceEvent ev;
            ev.step = ++stepCounter;
            ev.type = "visit";
            ev.node = current.node;
            ev.distance = current.gScore;
            ev.heuristic = std::max(0.0, current.fScore - current.gScore);
            ev.fScore = current.fScore;
            ev.queueSize = static_cast<int>(openSet.size());
            ev.visitedCount = static_cast<int>(closed.size());
            ev.pqSnapshot = snapshotOpen(openSet, closed);
            res.trace.push_back(ev);
        }

        if (current.node == target) {
            found = true;
            break;
        }

        const std::vector<Edge>& edges = graph.neighbors(current.node);
        for (size_t i = 0; i < edges.size(); ++i) {
            const Edge& e = edges[i];

            if (e.blocked) {
                if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
                    TraceEvent ev;
                    ev.step = ++stepCounter;
                    ev.type = "skip_blocked";
                    ev.node = e.to;
                    ev.from = e.from;
                    ev.to = e.to;
                    ev.distance = current.gScore;
                    ev.queueSize = static_cast<int>(openSet.size());
                    ev.visitedCount = static_cast<int>(closed.size());
                    res.trace.push_back(ev);
                }
                continue;
            }
            if (closed.find(e.to) != closed.end()) continue;

            double weight = Graph::computeEdgeCost(e, objective);
            if (weight < 0.0) continue;

            double tentativeG = current.gScore + weight;
            if (tentativeG < gScore[e.to]) {
                gScore[e.to] = tentativeG;
                prev[e.to] = current.node;
                prevEdgeId[e.to] = e.id;
                double h = graph.heuristicCost(e.to, target, objective);
                double f = tentativeG + h;
                openSet.push(AStarEntry{f, tentativeG, e.to});
                res.metrics.edgesRelaxed++;

                if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
                    TraceEvent ev;
                    ev.step = ++stepCounter;
                    ev.type = "relax";
                    ev.node = e.to;
                    ev.from = e.from;
                    ev.to = e.to;
                    ev.distance = tentativeG;
                    ev.heuristic = h;
                    ev.fScore = f;
                    ev.edgeWeight = weight;
                    ev.queueSize = static_cast<int>(openSet.size());
                    ev.visitedCount = static_cast<int>(closed.size());
                    ev.pqSnapshot = snapshotOpen(openSet, closed);
                    res.trace.push_back(ev);
                }
            }
        }
    }

    auto endTime = std::chrono::high_resolution_clock::now();
    res.metrics.executionTimeMs = std::chrono::duration<double, std::milli>(endTime - startTime).count();
    res.metrics.estimatedMemoryBytes =
        graph.estimateMemoryBytes() +
        gScore.size() * (sizeof(std::string) + sizeof(double) + 16) +
        prev.size() * (sizeof(std::string) * 2 + 16) +
        closed.size() * (sizeof(std::string) + 16);

    if (!found) {
        res.metrics.found = false;
        res.metrics.errorMessage = "No unblocked path found from " + source + " to " + target;
        if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
            TraceEvent ev;
            ev.step = ++stepCounter;
            ev.type = "unreachable";
            ev.node = target;
            ev.visitedCount = static_cast<int>(closed.size());
            res.trace.push_back(ev);
        }
        return res;
    }

    std::vector<std::string> path;
    std::vector<std::string> edgeIds;
    std::string cur = target;
    while (cur != source) {
        path.push_back(cur);
        edgeIds.push_back(prevEdgeId[cur]);
        cur = prev[cur];
    }
    path.push_back(source);
    std::reverse(path.begin(), path.end());
    std::reverse(edgeIds.begin(), edgeIds.end());

    double valCost = 0.0, valDist = 0.0, valTime = 0.0, valTraffic = 0.0;
    std::string valErr;
    if (!graph.validatePath(path, objective, valCost, valDist, valTime, valTraffic, valErr)) {
        res.metrics.found = false;
        res.metrics.errorMessage = "Path validation failed: " + valErr;
        return res;
    }

    res.metrics.found = true;
    res.metrics.path = path;
    res.metrics.edgeIds = edgeIds;
    res.metrics.totalCost = gScore[target];
    res.metrics.totalDistanceKm = valDist;
    res.metrics.totalTimeMin = valTime;
    res.metrics.totalTrafficExposure = valTraffic;

    if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
        TraceEvent ev;
        ev.step = ++stepCounter;
        ev.type = "found";
        ev.node = target;
        ev.distance = gScore[target];
        ev.heuristic = 0.0;
        ev.fScore = gScore[target];
        ev.visitedCount = static_cast<int>(closed.size());
        res.trace.push_back(ev);
    }

    return res;
}

} // namespace routex
