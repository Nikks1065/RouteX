#ifndef ROUTEX_TRAVERSAL_H
#define ROUTEX_TRAVERSAL_H

#include <string>
#include <vector>
#include "Graph.h"

namespace routex {

struct TraversalResult {
    std::string algorithm;
    std::vector<std::string> order;
    double executionTimeMs;
    std::string errorMessage;

    TraversalResult() : executionTimeMs(0.0) {}
};

struct ComponentsResult {
    int count;
    std::vector<std::vector<std::string>> components;
    bool isConnected;
    double executionTimeMs;

    ComponentsResult() : count(0), isConnected(false), executionTimeMs(0.0) {}
};

class Traversal {
public:
    static TraversalResult bfs(const Graph& graph, const std::string& startId, bool ignoreBlocked = false);
    static TraversalResult dfs(const Graph& graph, const std::string& startId, bool ignoreBlocked = false);
    static ComponentsResult connectedComponents(const Graph& graph, bool ignoreBlocked = false);
};

} // namespace routex

#endif // ROUTEX_TRAVERSAL_H
