#ifndef ROUTEX_DIJKSTRA_H
#define ROUTEX_DIJKSTRA_H

#include <set>
#include <string>
#include <vector>
#include "Graph.h"

namespace routex {

struct DijkstraResult {
    RouteMetrics metrics;
    std::vector<TraceEvent> trace;
};

/**
 * Optimal shortest-path solver for non-negative edge weights using
 * a binary-heap priority queue (std::priority_queue).
 * Supports optional edge/node bans for Yen's k-shortest alternative paths
 * and optional trace event recording for step-by-step visualization.
 */
class Dijkstra {
public:
    static DijkstraResult run(
        const Graph& graph,
        const std::string& source,
        const std::string& target,
        OptimizationObjective objective = OptimizationObjective::DISTANCE,
        bool recordTrace = false,
        const std::set<std::string>& bannedNodes = std::set<std::string>(),
        const std::set<std::pair<std::string, std::string>>& bannedEdges = std::set<std::pair<std::string, std::string>>()
    );
};

} // namespace routex

#endif // ROUTEX_DIJKSTRA_H
