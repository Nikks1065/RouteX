#include "Dijkstra.h"

#include <algorithm>
#include <chrono>
#include <limits>
#include <queue>
#include <unordered_map>
#include <unordered_set>

namespace routex {

namespace {

struct PQEntry {
    double dist;
    std::string node;
    bool operator>(const PQEntry& other) const {
        if (dist != other.dist) return dist > other.dist;
        return node > other.node;
    }
};

std::vector<std::pair<std::string, double>> snapshotPQ(
    const std::priority_queue<PQEntry, std::vector<PQEntry>, std::greater<PQEntry>>& pq,
    const std::unordered_set<std::string>& settled,
    size_t limit = 8
) {
    std::priority_queue<PQEntry, std::vector<PQEntry>, std::greater<PQEntry>> copy = pq;
    std::vector<std::pair<std::string, double>> out;
    std::unordered_set<std::string> seen;
    while (!copy.empty() && out.size() < limit) {
        PQEntry top = copy.top();
        copy.pop();
        if (settled.find(top.node) != settled.end()) continue;
        if (seen.find(top.node) != seen.end()) continue;
        seen.insert(top.node);
        out.push_back(std::make_pair(top.node, top.dist));
    }
    return out;
}

} // namespace

DijkstraResult Dijkstra::run(
    const Graph& graph,
    const std::string& source,
    const std::string& target,
    OptimizationObjective objective,
    bool recordTrace,
    const std::set<std::string>& bannedNodes,
    const std::set<std::pair<std::string, std::string>>& bannedEdges
) {
    DijkstraResult res;
    res.metrics.algorithm = "dijkstra";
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
    if (bannedNodes.find(source) != bannedNodes.end() || bannedNodes.find(target) != bannedNodes.end()) {
        res.metrics.errorMessage = "Source or destination is excluded";
        return res;
    }

    // Trivial case: source == target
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

    std::unordered_map<std::string, double> dist;
    std::unordered_map<std::string, std::string> prev;
    std::unordered_map<std::string, std::string> prevEdgeId;
    std::unordered_set<std::string> settled;
    std::priority_queue<PQEntry, std::vector<PQEntry>, std::greater<PQEntry>> pq;

    const double kInf = std::numeric_limits<double>::infinity();
    const std::unordered_map<std::string, Vertex>& verts = graph.vertices();
    dist.reserve(verts.size());
    for (std::unordered_map<std::string, Vertex>::const_iterator it = verts.begin(); it != verts.end(); ++it) {
        dist[it->first] = kInf;
    }

    dist[source] = 0.0;
    pq.push(PQEntry{0.0, source});

    int stepCounter = 0;
    int maxTraceEvents = 600;
    bool found = false;

    while (!pq.empty()) {
        PQEntry current = pq.top();
        pq.pop();

        // Skip stale duplicate heap entries
        if (settled.find(current.node) != settled.end()) {
            if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
                TraceEvent ev;
                ev.step = ++stepCounter;
                ev.type = "pop_stale";
                ev.node = current.node;
                ev.distance = current.dist;
                ev.fScore = current.dist;
                ev.queueSize = static_cast<int>(pq.size());
                ev.visitedCount = static_cast<int>(settled.size());
                res.trace.push_back(ev);
            }
            continue;
        }

        settled.insert(current.node);
        res.metrics.visitedNodes = static_cast<int>(settled.size());

        if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
            TraceEvent ev;
            ev.step = ++stepCounter;
            ev.type = "visit";
            ev.node = current.node;
            ev.distance = current.dist;
            ev.fScore = current.dist;
            ev.queueSize = static_cast<int>(pq.size());
            ev.visitedCount = static_cast<int>(settled.size());
            ev.pqSnapshot = snapshotPQ(pq, settled);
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
                    ev.distance = current.dist;
                    ev.queueSize = static_cast<int>(pq.size());
                    ev.visitedCount = static_cast<int>(settled.size());
                    res.trace.push_back(ev);
                }
                continue;
            }
            if (bannedNodes.find(e.to) != bannedNodes.end()) continue;
            if (bannedEdges.find(std::make_pair(e.from, e.to)) != bannedEdges.end()) continue;
            if (settled.find(e.to) != settled.end()) continue;

            double weight = Graph::computeEdgeCost(e, objective);
            if (weight < 0.0) continue; // Defensive guard: Dijkstra requires non-negative weights

            double alt = current.dist + weight;
            if (alt < dist[e.to]) {
                dist[e.to] = alt;
                prev[e.to] = current.node;
                prevEdgeId[e.to] = e.id;
                pq.push(PQEntry{alt, e.to});
                res.metrics.edgesRelaxed++;

                if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
                    TraceEvent ev;
                    ev.step = ++stepCounter;
                    ev.type = "relax";
                    ev.node = e.to;
                    ev.from = e.from;
                    ev.to = e.to;
                    ev.distance = alt;
                    ev.fScore = alt;
                    ev.edgeWeight = weight;
                    ev.queueSize = static_cast<int>(pq.size());
                    ev.visitedCount = static_cast<int>(settled.size());
                    ev.pqSnapshot = snapshotPQ(pq, settled);
                    res.trace.push_back(ev);
                }
            }
        }
    }

    auto endTime = std::chrono::high_resolution_clock::now();
    res.metrics.executionTimeMs = std::chrono::duration<double, std::milli>(endTime - startTime).count();
    res.metrics.estimatedMemoryBytes =
        graph.estimateMemoryBytes() +
        dist.size() * (sizeof(std::string) + sizeof(double) + 16) +
        prev.size() * (sizeof(std::string) * 2 + 16) +
        settled.size() * (sizeof(std::string) + 16);

    if (!found) {
        res.metrics.found = false;
        res.metrics.errorMessage = "No unblocked path found from " + source + " to " + target;
        if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
            TraceEvent ev;
            ev.step = ++stepCounter;
            ev.type = "unreachable";
            ev.node = target;
            ev.visitedCount = static_cast<int>(settled.size());
            res.trace.push_back(ev);
        }
        return res;
    }

    // Reconstruct path and edge IDs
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
    res.metrics.totalCost = dist[target];
    res.metrics.totalDistanceKm = valDist;
    res.metrics.totalTimeMin = valTime;
    res.metrics.totalTrafficExposure = valTraffic;

    if (recordTrace && static_cast<int>(res.trace.size()) < maxTraceEvents) {
        TraceEvent ev;
        ev.step = ++stepCounter;
        ev.type = "found";
        ev.node = target;
        ev.distance = dist[target];
        ev.fScore = dist[target];
        ev.visitedCount = static_cast<int>(settled.size());
        res.trace.push_back(ev);
    }

    return res;
}

} // namespace routex
