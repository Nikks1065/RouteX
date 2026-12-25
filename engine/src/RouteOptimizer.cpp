#include "RouteOptimizer.h"
#include "AStar.h"
#include "Dijkstra.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <limits>
#include <random>
#include <set>
#include <sstream>

namespace routex {

namespace {

std::string pathSignature(const std::vector<std::string>& path) {
    std::string sig;
    for (size_t i = 0; i < path.size(); ++i) {
        if (i > 0) sig += "->";
        sig += path[i];
    }
    return sig;
}

double edgeOverlapRatio(const std::vector<std::string>& a, const std::vector<std::string>& b) {
    if (a.empty() || b.empty()) return 0.0;
    std::set<std::string> setA(a.begin(), a.end());
    size_t shared = 0;
    for (size_t i = 0; i < b.size(); ++i) {
        if (setA.find(b[i]) != setA.end()) ++shared;
    }
    return static_cast<double>(shared) / static_cast<double>(std::min(a.size(), b.size()));
}

struct Candidate {
    double cost;
    RouteMetrics metrics;
    std::string signature;
    bool operator<(const Candidate& other) const {
        if (cost != other.cost) return cost < other.cost;
        return signature < other.signature;
    }
};

} // namespace

std::vector<RouteMetrics> RouteOptimizer::findAlternativeRoutes(
    const Graph& graph,
    const std::string& source,
    const std::string& target,
    OptimizationObjective objective,
    int maxRoutes
) {
    std::vector<RouteMetrics> accepted;
    if (maxRoutes < 1) maxRoutes = 1;
    if (maxRoutes > 5) maxRoutes = 5;

    DijkstraResult first = Dijkstra::run(graph, source, target, objective, false);
    if (!first.metrics.found) {
        accepted.push_back(first.metrics);
        return accepted;
    }
    accepted.push_back(first.metrics);

    if (source == target || maxRoutes == 1) {
        return accepted;
    }

    std::set<std::string> seenSignatures;
    seenSignatures.insert(pathSignature(first.metrics.path));
    std::vector<Candidate> candidates;

    // Yen's Algorithm: iterate spur nodes along previously accepted paths
    for (int k = 1; k < maxRoutes; ++k) {
        if (k - 1 >= static_cast<int>(accepted.size())) break;
        const RouteMetrics& prevPath = accepted[k - 1];
        const std::vector<std::string>& prevNodes = prevPath.path;

        for (size_t spurIdx = 0; spurIdx + 1 < prevNodes.size(); ++spurIdx) {
            const std::string& spurNode = prevNodes[spurIdx];
            std::vector<std::string> rootPath(prevNodes.begin(), prevNodes.begin() + static_cast<long>(spurIdx) + 1);

            std::set<std::pair<std::string, std::string>> bannedEdges;
            std::set<std::string> bannedNodes;

            // Remove outgoing edges shared with already-accepted paths that have the same rootPath
            for (size_t pIdx = 0; pIdx < accepted.size(); ++pIdx) {
                const std::vector<std::string>& p = accepted[pIdx].path;
                if (p.size() > spurIdx + 1) {
                    bool samePrefix = true;
                    for (size_t j = 0; j <= spurIdx; ++j) {
                        if (p[j] != rootPath[j]) {
                            samePrefix = false;
                            break;
                        }
                    }
                    if (samePrefix) {
                        bannedEdges.insert(std::make_pair(p[spurIdx], p[spurIdx + 1]));
                    }
                }
            }

            // Exclude rootPath nodes (except spurNode) to guarantee loopless simple paths
            for (size_t j = 0; j < spurIdx; ++j) {
                bannedNodes.insert(rootPath[j]);
            }

            DijkstraResult spurRes = Dijkstra::run(graph, spurNode, target, objective, false, bannedNodes, bannedEdges);
            if (!spurRes.metrics.found) continue;

            std::vector<std::string> totalPath = rootPath;
            for (size_t j = 1; j < spurRes.metrics.path.size(); ++j) {
                totalPath.push_back(spurRes.metrics.path[j]);
            }

            std::string sig = pathSignature(totalPath);
            if (seenSignatures.find(sig) != seenSignatures.end()) continue;

            double cost = 0.0, dist = 0.0, timeMin = 0.0, traffic = 0.0;
            std::string err;
            if (!graph.validatePath(totalPath, objective, cost, dist, timeMin, traffic, err)) continue;

            std::vector<std::string> edgeIds;
            for (size_t j = 0; j + 1 < totalPath.size(); ++j) {
                const Edge* e = graph.findEdgeBetween(totalPath[j], totalPath[j + 1], false);
                if (e) edgeIds.push_back(e->id);
            }

            RouteMetrics m;
            m.found = true;
            m.algorithm = "yen_dijkstra";
            m.objective = objectiveToString(objective);
            m.path = totalPath;
            m.edgeIds = edgeIds;
            m.totalCost = cost;
            m.totalDistanceKm = dist;
            m.totalTimeMin = timeMin;
            m.totalTrafficExposure = traffic;
            m.visitedNodes = spurRes.metrics.visitedNodes;
            m.edgesRelaxed = spurRes.metrics.edgesRelaxed;
            m.executionTimeMs = spurRes.metrics.executionTimeMs;
            m.estimatedMemoryBytes = spurRes.metrics.estimatedMemoryBytes;

            Candidate cand;
            cand.cost = cost;
            cand.metrics = m;
            cand.signature = sig;
            candidates.push_back(cand);
            seenSignatures.insert(sig);
        }

        if (candidates.empty()) break;

        std::sort(candidates.begin(), candidates.end());

        // Prefer a meaningfully different candidate (edge overlap <= 0.85) when available
        size_t chosenIdx = 0;
        bool foundDistinct = false;
        for (size_t i = 0; i < candidates.size(); ++i) {
            bool distinct = true;
            for (size_t a = 0; a < accepted.size(); ++a) {
                if (edgeOverlapRatio(accepted[a].edgeIds, candidates[i].metrics.edgeIds) > 0.85) {
                    distinct = false;
                    break;
                }
            }
            if (distinct) {
                chosenIdx = i;
                foundDistinct = true;
                break;
            }
        }
        if (!foundDistinct) {
            chosenIdx = 0;
        }
        accepted.push_back(candidates[chosenIdx].metrics);
        candidates.erase(candidates.begin() + static_cast<long>(chosenIdx));
    }

    return accepted;
}

MultiStopResult RouteOptimizer::optimizeMultiStop(
    const Graph& graph,
    const std::vector<std::string>& stops,
    OptimizationObjective objective,
    bool returnToStart
) {
    MultiStopResult res;
    auto t0 = std::chrono::high_resolution_clock::now();

    if (stops.size() < 2) {
        res.errorMessage = "At least 2 stops are required for multi-stop optimization";
        return res;
    }

    // Deduplicate consecutive identical stops while preserving start
    std::vector<std::string> uniqueStops;
    std::set<std::string> seen;
    for (size_t i = 0; i < stops.size(); ++i) {
        if (!graph.hasVertex(stops[i])) {
            res.errorMessage = "Stop vertex not found: " + stops[i];
            return res;
        }
        if (seen.find(stops[i]) == seen.end()) {
            seen.insert(stops[i]);
            uniqueStops.push_back(stops[i]);
        }
    }

    size_t n = uniqueStops.size();
    if (n == 1) {
        res.found = true;
        res.method = "trivial";
        res.orderedStops = uniqueStops;
        res.fullPath = uniqueStops;
        return res;
    }

    // Build all-pairs shortest path matrix between selected stops via real Dijkstra
    const double kInf = std::numeric_limits<double>::infinity();
    std::vector<std::vector<double>> costMat(n, std::vector<double>(n, kInf));
    std::vector<std::vector<RouteMetrics>> legMat(n, std::vector<RouteMetrics>(n));

    int totalVisited = 0;
    for (size_t i = 0; i < n; ++i) {
        costMat[i][i] = 0.0;
        for (size_t j = 0; j < n; ++j) {
            if (i == j) continue;
            DijkstraResult d = Dijkstra::run(graph, uniqueStops[i], uniqueStops[j], objective, false);
            totalVisited += d.metrics.visitedNodes;
            if (!d.metrics.found) {
                res.errorMessage = "Stop " + uniqueStops[j] + " is unreachable from " + uniqueStops[i];
                return res;
            }
            costMat[i][j] = d.metrics.totalCost;
            legMat[i][j] = d.metrics;
        }
    }

    std::vector<size_t> order;

    if (n <= 10) {
        // Exact Held-Karp bitmask DP: O(n^2 * 2^n)
        res.method = "held_karp_exact";
        res.limitations = "Exact optimal solution computed via Held-Karp bitmask DP for up to 10 unique stops. Assumes static road weights during the tour.";
        size_t fullMask = (static_cast<size_t>(1) << n) - 1;
        std::vector<std::vector<double>> dp(static_cast<size_t>(1) << n, std::vector<double>(n, kInf));
        std::vector<std::vector<int>> parent(static_cast<size_t>(1) << n, std::vector<int>(n, -1));

        dp[1][0] = 0.0;
        for (size_t mask = 1; mask <= fullMask; ++mask) {
            if ((mask & 1) == 0) continue;
            for (size_t last = 0; last < n; ++last) {
                if ((mask & (static_cast<size_t>(1) << last)) == 0) continue;
                double curCost = dp[mask][last];
                if (!std::isfinite(curCost)) continue;
                for (size_t next = 0; next < n; ++next) {
                    if (mask & (static_cast<size_t>(1) << next)) continue;
                    size_t nextMask = mask | (static_cast<size_t>(1) << next);
                    double cand = curCost + costMat[last][next];
                    if (cand < dp[nextMask][next]) {
                        dp[nextMask][next] = cand;
                        parent[nextMask][next] = static_cast<int>(last);
                    }
                }
            }
        }

        double bestCost = kInf;
        size_t bestLast = 0;
        for (size_t last = 1; last < n; ++last) {
            double total = dp[fullMask][last] + (returnToStart ? costMat[last][0] : 0.0);
            if (total < bestCost) {
                bestCost = total;
                bestLast = last;
            }
        }

        size_t curMask = fullMask;
        int curNode = static_cast<int>(bestLast);
        while (curNode != -1) {
            order.push_back(static_cast<size_t>(curNode));
            int prevNode = parent[curMask][static_cast<size_t>(curNode)];
            curMask ^= (static_cast<size_t>(1) << static_cast<size_t>(curNode));
            curNode = prevNode;
        }
        std::reverse(order.begin(), order.end());
    } else {
        // Heuristic: Nearest Neighbor + 2-opt improvement
        res.method = "nearest_neighbor_2opt";
        res.limitations = "Heuristic approximation used for > 10 stops (Nearest Neighbor + 2-opt). Not guaranteed globally optimal; assumes static road weights.";
        std::vector<bool> used(n, false);
        order.push_back(0);
        used[0] = true;
        for (size_t step = 1; step < n; ++step) {
            size_t last = order.back();
            double best = kInf;
            size_t pick = 0;
            for (size_t cand = 0; cand < n; ++cand) {
                if (!used[cand] && costMat[last][cand] < best) {
                    best = costMat[last][cand];
                    pick = cand;
                }
            }
            used[pick] = true;
            order.push_back(pick);
        }

        // 2-opt local search
        bool improved = true;
        int maxPasses = 50;
        while (improved && maxPasses-- > 0) {
            improved = false;
            for (size_t i = 1; i + 1 < order.size(); ++i) {
                for (size_t j = i + 1; j < order.size(); ++j) {
                    double before = costMat[order[i - 1]][order[i]];
                    double after = costMat[order[i - 1]][order[j]];
                    if (j + 1 < order.size()) {
                        before += costMat[order[j]][order[j + 1]];
                        after += costMat[order[i]][order[j + 1]];
                    } else if (returnToStart) {
                        before += costMat[order[j]][order[0]];
                        after += costMat[order[i]][order[0]];
                    }
                    if (after + 1e-9 < before) {
                        std::reverse(order.begin() + static_cast<long>(i), order.begin() + static_cast<long>(j) + 1);
                        improved = true;
                    }
                }
            }
        }
    }

    if (returnToStart) {
        order.push_back(0);
    }

    // Stitch full path across consecutive legs
    for (size_t i = 0; i < order.size(); ++i) {
        res.orderedStops.push_back(uniqueStops[order[i]]);
    }
    for (size_t i = 0; i + 1 < order.size(); ++i) {
        const RouteMetrics& leg = legMat[order[i]][order[i + 1]];
        if (i == 0) {
            res.fullPath.insert(res.fullPath.end(), leg.path.begin(), leg.path.end());
        } else {
            res.fullPath.insert(res.fullPath.end(), leg.path.begin() + 1, leg.path.end());
        }
        res.edgeIds.insert(res.edgeIds.end(), leg.edgeIds.begin(), leg.edgeIds.end());
        res.totalCost += leg.totalCost;
        res.totalDistanceKm += leg.totalDistanceKm;
        res.totalTimeMin += leg.totalTimeMin;
        res.totalTrafficExposure += leg.totalTrafficExposure;
    }

    res.found = true;
    res.visitedNodes = totalVisited;
    auto t1 = std::chrono::high_resolution_clock::now();
    res.executionTimeMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}

Graph RouteOptimizer::buildGridGraph(int rows, int cols, unsigned int seed) {
    Graph g;
    if (rows < 2) rows = 2;
    if (cols < 2) cols = 2;
    if (rows > 40) rows = 40;
    if (cols > 40) cols = 40;

    std::mt19937 rng(seed);
    std::uniform_real_distribution<double> trafficDist(1.0, 2.0);
    std::uniform_real_distribution<double> jitterDist(-0.0012, 0.0012);

    const double baseLat = 22.65;
    const double baseLng = 75.78;
    const double stepLat = 0.012;
    const double stepLng = 0.013;

    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            std::string id = "n_" + std::to_string(r) + "_" + std::to_string(c);
            Vertex v(id, "Node " + std::to_string(r) + "," + std::to_string(c),
                     baseLat + r * stepLat + jitterDist(rng),
                     baseLng + c * stepLng + jitterDist(rng),
                     "grid");
            g.addVertex(v);
        }
    }

    int edgeIdx = 0;
    auto connect = [&](int r1, int c1, int r2, int c2) {
        std::string u = "n_" + std::to_string(r1) + "_" + std::to_string(c1);
        std::string v = "n_" + std::to_string(r2) + "_" + std::to_string(c2);
        const Vertex& vu = g.getVertex(u);
        const Vertex& vv = g.getVertex(v);
        double d = Graph::haversineKm(vu.lat, vu.lng, vv.lat, vv.lng) * 1.15; // realistic road winding factor
        double tf = trafficDist(rng);
        Edge e;
        e.id = "ge_" + std::to_string(edgeIdx++);
        e.from = u;
        e.to = v;
        e.distanceKm = d;
        e.baseTimeMin = (d / 35.0) * 60.0;
        e.trafficFactor = tf;
        e.trafficLevel = tf > 1.7 ? "heavy" : (tf > 1.3 ? "moderate" : "low");
        e.blocked = false;
        e.bidirectional = true;
        g.addEdge(e);
    };

    for (int r = 0; r < rows; ++r) {
        for (int c = 0; c < cols; ++c) {
            if (c + 1 < cols) connect(r, c, r, c + 1);
            if (r + 1 < rows) connect(r, c, r + 1, c);
            // Add occasional diagonal arterials for realistic urban topology
            if (r + 1 < rows && c + 1 < cols && ((r + c) % 3 == 0)) {
                connect(r, c, r + 1, c + 1);
            }
        }
    }
    return g;
}

BenchmarkPoint RouteOptimizer::benchmarkPair(
    const Graph& graph,
    const std::string& source,
    const std::string& target,
    OptimizationObjective objective,
    int iterations
) {
    if (iterations < 1) iterations = 1;
    if (iterations > 50) iterations = 50;

    BenchmarkPoint bp;
    bp.nodes = static_cast<int>(graph.vertexCount());
    bp.edges = static_cast<int>(graph.edgeCount());
    bp.source = source;
    bp.target = target;
    bp.objective = objectiveToString(objective);

    double dSumMs = 0.0;
    double aSumMs = 0.0;
    DijkstraResult lastD;
    AStarResult lastA;

    for (int i = 0; i < iterations; ++i) {
        lastD = Dijkstra::run(graph, source, target, objective, false);
        dSumMs += lastD.metrics.executionTimeMs;
        lastA = AStar::run(graph, source, target, objective, false);
        aSumMs += lastA.metrics.executionTimeMs;
    }

    bp.dijkstra = lastD.metrics;
    bp.dijkstra.executionTimeMs = dSumMs / static_cast<double>(iterations);
    bp.astar = lastA.metrics;
    bp.astar.executionTimeMs = aSumMs / static_cast<double>(iterations);
    bp.peakRssBytes = getProcessPeakRssBytes();

    if (bp.dijkstra.found && bp.astar.found) {
        bp.optimalCostMatch = std::fabs(bp.dijkstra.totalCost - bp.astar.totalCost) < 1e-6;
    } else {
        bp.optimalCostMatch = (bp.dijkstra.found == bp.astar.found);
    }
    return bp;
}

Json RouteOptimizer::routeMetricsToJson(const RouteMetrics& m) {
    Json o = Json::object();
    o["found"] = m.found;
    o["algorithm"] = m.algorithm;
    o["objective"] = m.objective;
    o["totalCost"] = m.totalCost;
    o["totalDistanceKm"] = m.totalDistanceKm;
    o["totalTimeMin"] = m.totalTimeMin;
    o["totalTrafficExposure"] = m.totalTrafficExposure;
    o["visitedNodes"] = m.visitedNodes;
    o["edgesRelaxed"] = m.edgesRelaxed;
    o["executionTimeMs"] = m.executionTimeMs;
    o["estimatedMemoryBytes"] = static_cast<double>(m.estimatedMemoryBytes);

    Json pathArr = Json::array();
    for (size_t i = 0; i < m.path.size(); ++i) pathArr.push_back(m.path[i]);
    o["path"] = pathArr;

    Json edgeArr = Json::array();
    for (size_t i = 0; i < m.edgeIds.size(); ++i) edgeArr.push_back(m.edgeIds[i]);
    o["edgeIds"] = edgeArr;

    if (!m.errorMessage.empty()) o["error"] = m.errorMessage;
    return o;
}

} // namespace routex
