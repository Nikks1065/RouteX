#ifndef ROUTEX_ROUTE_OPTIMIZER_H
#define ROUTEX_ROUTE_OPTIMIZER_H

#include <string>
#include <vector>
#include "Graph.h"

namespace routex {

struct MultiStopResult {
    bool found;
    std::string method;
    std::string limitations;
    std::vector<std::string> orderedStops;
    std::vector<std::string> fullPath;
    std::vector<std::string> edgeIds;
    double totalCost;
    double totalDistanceKm;
    double totalTimeMin;
    double totalTrafficExposure;
    double executionTimeMs;
    int visitedNodes;
    std::string errorMessage;

    MultiStopResult()
        : found(false),
          totalCost(0.0),
          totalDistanceKm(0.0),
          totalTimeMin(0.0),
          totalTrafficExposure(0.0),
          executionTimeMs(0.0),
          visitedNodes(0) {}
};

struct BenchmarkPoint {
    int nodes;
    int edges;
    std::string source;
    std::string target;
    std::string objective;
    RouteMetrics dijkstra;
    RouteMetrics astar;
    size_t peakRssBytes;
    bool optimalCostMatch;

    BenchmarkPoint() : nodes(0), edges(0), peakRssBytes(0), optimalCostMatch(true) {}
};

class RouteOptimizer {
public:
    /**
     * Yen's loopless k-shortest paths algorithm using Dijkstra as subroutine.
     * Guarantees every returned route is valid, unblocked, loopless, and distinct.
     */
    static std::vector<RouteMetrics> findAlternativeRoutes(
        const Graph& graph,
        const std::string& source,
        const std::string& target,
        OptimizationObjective objective = OptimizationObjective::DISTANCE,
        int maxRoutes = 3
    );

    /**
     * Multi-stop route optimization (open path starting at stops[0] and visiting all stops).
     * Uses exact Held-Karp bitmask DP for <= 10 stops, and Nearest Neighbor + 2-opt heuristic
     * for larger stop lists (with documented optimality limitations).
     */
    static MultiStopResult optimizeMultiStop(
        const Graph& graph,
        const std::vector<std::string>& stops,
        OptimizationObjective objective = OptimizationObjective::DISTANCE,
        bool returnToStart = false
    );

    /**
     * Generates a deterministic weighted geographic grid graph of `rows x cols` nodes
     * for scalable performance benchmarking (with real Dijkstra and A* executions).
     */
    static Graph buildGridGraph(int rows, int cols, unsigned int seed = 42);

    /**
     * Runs real paired Dijkstra vs A* benchmarks on a provided graph or generated grids.
     */
    static BenchmarkPoint benchmarkPair(
        const Graph& graph,
        const std::string& source,
        const std::string& target,
        OptimizationObjective objective,
        int iterations = 1
    );

    static Json routeMetricsToJson(const RouteMetrics& m);
};

} // namespace routex

#endif // ROUTEX_ROUTE_OPTIMIZER_H
