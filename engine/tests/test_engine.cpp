#include <cassert>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>

#include "AStar.h"
#include "Dijkstra.h"
#include "Graph.h"
#include "Json.h"
#include "RouteOptimizer.h"
#include "Traversal.h"

using namespace routex;

static int gPassed = 0;
static int gFailed = 0;

#define CHECK(cond, msg) do { \
    if (cond) { \
        ++gPassed; \
    } else { \
        ++gFailed; \
        std::cerr << "[FAIL] " << msg << " (line " << __LINE__ << ")\n"; \
    } \
} while (0)

static Graph buildSampleCity() {
    Graph g;
    g.addVertex(Vertex("A", "Vijay Nagar", 22.7533, 75.8937, "North"));
    g.addVertex(Vertex("B", "Palasia", 22.7244, 75.8839, "Central"));
    g.addVertex(Vertex("C", "Geeta Bhawan", 22.7176, 75.8830, "Central"));
    g.addVertex(Vertex("D", "Rajwada", 22.7186, 75.8555, "West"));
    g.addVertex(Vertex("E", "Bhawarkua", 22.6926, 75.8676, "South"));
    g.addVertex(Vertex("F", "Airport", 22.7218, 75.8011, "West"));

    auto add = [&](const std::string& id, const std::string& u, const std::string& v, double d, double t, double tf, const std::string& lvl, bool blocked = false) {
        Edge e;
        e.id = id;
        e.from = u;
        e.to = v;
        e.distanceKm = d;
        e.baseTimeMin = t;
        e.trafficFactor = tf;
        e.trafficLevel = lvl;
        e.blocked = blocked;
        e.bidirectional = true;
        g.addEdge(e);
    };

    add("e1", "A", "B", 3.8, 9.0, 1.0, "low");
    add("e2", "B", "C", 1.2, 4.0, 2.15, "heavy");
    add("e3", "C", "D", 3.3, 10.0, 1.0, "low");
    add("e4", "B", "D", 3.6, 11.0, 1.0, "low");
    add("e5", "C", "E", 3.5, 9.0, 1.0, "low");
    add("e6", "D", "F", 6.2, 14.0, 1.0, "low");
    add("e7", "E", "D", 3.9, 10.0, 1.45, "moderate");
    add("e8", "A", "F", 11.8, 22.0, 1.0, "low");
    return g;
}

static void testEmptyAndSingleNode() {
    Graph empty;
    DijkstraResult dr = Dijkstra::run(empty, "A", "B");
    CHECK(!dr.metrics.found, "Dijkstra on empty graph should return not found");
    AStarResult ar = AStar::run(empty, "A", "B");
    CHECK(!ar.metrics.found, "A* on empty graph should return not found");
    ComponentsResult cr = Traversal::connectedComponents(empty);
    CHECK(cr.count == 0, "Empty graph has 0 connected components");

    Graph single;
    single.addVertex(Vertex("S", "Solo", 22.7, 75.8));
    DijkstraResult ds = Dijkstra::run(single, "S", "S");
    CHECK(ds.metrics.found && ds.metrics.path.size() == 1 && ds.metrics.totalCost == 0.0, "Single-node S->S succeeds with cost 0");
    AStarResult as = AStar::run(single, "S", "S");
    CHECK(as.metrics.found && as.metrics.path.size() == 1 && as.metrics.totalCost == 0.0, "A* single-node S->S succeeds with cost 0");
}

static void testInvalidSourceDestination() {
    Graph g = buildSampleCity();
    CHECK(!Dijkstra::run(g, "MISSING", "B").metrics.found, "Dijkstra rejects missing source");
    CHECK(!Dijkstra::run(g, "A", "MISSING").metrics.found, "Dijkstra rejects missing destination");
    CHECK(!AStar::run(g, "MISSING", "B").metrics.found, "A* rejects missing source");
    CHECK(!AStar::run(g, "A", "MISSING").metrics.found, "A* rejects missing destination");
    CHECK(!Traversal::bfs(g, "MISSING").errorMessage.empty(), "BFS reports error on missing start");
    CHECK(!Traversal::dfs(g, "MISSING").errorMessage.empty(), "DFS reports error on missing start");
}

static void testOptimalityDijkstraVsAStar() {
    Graph g = buildSampleCity();
    for (int oi = 0; oi < 3; ++oi) {
        OptimizationObjective obj = static_cast<OptimizationObjective>(oi);
        DijkstraResult d = Dijkstra::run(g, "A", "E", obj, true);
        AStarResult a = AStar::run(g, "A", "E", obj, true);
        CHECK(d.metrics.found && a.metrics.found, "Both algorithms find path A->E");
        CHECK(std::fabs(d.metrics.totalCost - a.metrics.totalCost) < 1e-6, "A* cost equals Dijkstra optimal cost for objective " + objectiveToString(obj));
        CHECK(!d.trace.empty() && !a.trace.empty(), "Trace events emitted for both algorithms");
    }

    // Large grid optimality check
    Graph grid = RouteOptimizer::buildGridGraph(12, 12, 99);
    for (int oi = 0; oi < 3; ++oi) {
        OptimizationObjective obj = static_cast<OptimizationObjective>(oi);
        DijkstraResult d = Dijkstra::run(grid, "n_0_0", "n_11_11", obj, false);
        AStarResult a = AStar::run(grid, "n_0_0", "n_11_11", obj, false);
        CHECK(d.metrics.found && a.metrics.found, "Grid path found");
        CHECK(std::fabs(d.metrics.totalCost - a.metrics.totalCost) < 1e-6, "A* matches Dijkstra on 12x12 grid for " + objectiveToString(obj));
    }
}

static void testBlockedRoads() {
    Graph g = buildSampleCity();
    // Block B->D and verify neither Dijkstra nor A* uses e4
    CHECK(g.setEdgeBlocked("e4", true), "Edge e4 blocked successfully");
    DijkstraResult d = Dijkstra::run(g, "B", "D", OptimizationObjective::DISTANCE);
    CHECK(d.metrics.found, "Alternative path B->C->D found when B->D is blocked");
    for (size_t i = 0; i < d.metrics.edgeIds.size(); ++i) {
        CHECK(d.metrics.edgeIds[i] != "e4", "Blocked edge e4 never appears in Dijkstra route");
    }
    AStarResult a = AStar::run(g, "B", "D", OptimizationObjective::DISTANCE);
    CHECK(a.metrics.found && std::fabs(a.metrics.totalCost - d.metrics.totalCost) < 1e-6, "A* matches Dijkstra with blocked road");

    // Isolate node F by blocking e6 and e8
    g.setEdgeBlocked("e6", true);
    g.setEdgeBlocked("e8", true);
    CHECK(!Dijkstra::run(g, "A", "F").metrics.found, "Isolated node F is unreachable in Dijkstra");
    CHECK(!AStar::run(g, "A", "F").metrics.found, "Isolated node F is unreachable in A*");
    ComponentsResult comps = Traversal::connectedComponents(g, false);
    CHECK(comps.count == 2 && !comps.isConnected, "Blocking cuts into 2 connected components");
}

static void testDisconnectedAndTraversals() {
    Graph g = buildSampleCity();
    g.addVertex(Vertex("Z1", "Island 1", 22.8, 76.0));
    g.addVertex(Vertex("Z2", "Island 2", 22.81, 76.01));
    Edge e;
    e.id = "iz";
    e.from = "Z1";
    e.to = "Z2";
    e.distanceKm = 2.0;
    g.addEdge(e);

    ComponentsResult comps = Traversal::connectedComponents(g, false);
    CHECK(comps.count == 2, "Disconnected graph reports 2 components");
    CHECK(!Dijkstra::run(g, "A", "Z1").metrics.found, "Cannot route between disconnected components");

    TraversalResult bfsRes = Traversal::bfs(g, "A");
    CHECK(bfsRes.order.size() == 6 && bfsRes.order[0] == "A", "BFS reaches all 6 nodes in main component");
    TraversalResult dfsRes = Traversal::dfs(g, "A");
    CHECK(dfsRes.order.size() == 6 && dfsRes.order[0] == "A", "DFS reaches all 6 nodes in main component");
}

static void testAlternativeRoutesAndMultiStop() {
    Graph g = buildSampleCity();
    std::vector<RouteMetrics> alts = RouteOptimizer::findAlternativeRoutes(g, "A", "F", OptimizationObjective::DISTANCE, 3);
    CHECK(alts.size() >= 2, "At least 2 alternative routes found from A to F");
    CHECK(alts[0].found && alts[1].found, "Alternative routes are valid");
    CHECK(alts[0].path != alts[1].path, "Alternative route differs from primary route");
    CHECK(alts[0].totalCost <= alts[1].totalCost + 1e-6, "Routes are ordered by cost");

    std::vector<std::string> stops = {"A", "E", "D", "F"};
    MultiStopResult ms = RouteOptimizer::optimizeMultiStop(g, stops, OptimizationObjective::DISTANCE, false);
    CHECK(ms.found && ms.method == "held_karp_exact", "Multi-stop uses exact Held-Karp for 4 stops");
    CHECK(ms.orderedStops.size() == 4 && ms.orderedStops[0] == "A", "Multi-stop tour starts at A and visits all 4 stops");
}

static void testEdgeUpdateAndJsonRoundTrip() {
    Graph g = buildSampleCity();
    CHECK(g.updateEdgeWeight("A", "F", 2.0, 4.0, 1.0, "low", false), "Edge weight update succeeds");
    DijkstraResult d = Dijkstra::run(g, "A", "F", OptimizationObjective::DISTANCE);
    CHECK(d.metrics.found && d.metrics.path.size() == 2 && std::fabs(d.metrics.totalDistanceKm - 2.0) < 1e-6, "Updated direct edge becomes optimal");

    CHECK(g.removeEdge("A", "F", true), "Edge removal succeeds");
    DijkstraResult d2 = Dijkstra::run(g, "A", "F", OptimizationObjective::DISTANCE);
    CHECK(d2.metrics.found && d2.metrics.path.size() > 2, "Route reroutes after removing edge");

    std::string jsonStr = g.toJson().dump();
    std::string err;
    Json parsed = Json::parse(jsonStr, err);
    CHECK(err.empty(), "JSON serialization round-trip parses cleanly");
    Graph g2 = Graph::fromJson(parsed, err);
    CHECK(err.empty() && g2.vertexCount() == g.vertexCount() && g2.edgeCount() == g.edgeCount(), "Graph JSON round-trip preserves counts");
}

static void testMalformedJson() {
    std::string err;
    Json::parse("{bad json", err);
    CHECK(!err.empty(), "Malformed JSON produces parse error");
}

int main() {
    testEmptyAndSingleNode();
    testInvalidSourceDestination();
    testOptimalityDijkstraVsAStar();
    testBlockedRoads();
    testDisconnectedAndTraversals();
    testAlternativeRoutesAndMultiStop();
    testEdgeUpdateAndJsonRoundTrip();
    testMalformedJson();

    std::cout << "RouteX C++ Engine Tests: " << gPassed << " passed, " << gFailed << " failed.\n";
    return gFailed == 0 ? 0 : 1;
}
