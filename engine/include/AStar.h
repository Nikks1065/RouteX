#ifndef ROUTEX_ASTAR_H
#define ROUTEX_ASTAR_H

#include <string>
#include <vector>
#include "Graph.h"

namespace routex {

struct AStarResult {
    RouteMetrics metrics;
    std::vector<TraceEvent> trace;
};

/**
 * Optimal A* Search using a strictly admissible Haversine-based heuristic.
 * Guarantees optimal shortest paths identical in cost to Dijkstra while
 * typically expanding fewer nodes on geographic road networks.
 */
class AStar {
public:
    static AStarResult run(
        const Graph& graph,
        const std::string& source,
        const std::string& target,
        OptimizationObjective objective = OptimizationObjective::DISTANCE,
        bool recordTrace = false
    );
};

} // namespace routex

#endif // ROUTEX_ASTAR_H
