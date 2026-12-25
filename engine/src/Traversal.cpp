#include "Traversal.h"

#include <algorithm>
#include <chrono>
#include <queue>
#include <stack>
#include <unordered_map>
#include <unordered_set>

namespace routex {

TraversalResult Traversal::bfs(const Graph& graph, const std::string& startId, bool ignoreBlocked) {
    TraversalResult res;
    res.algorithm = "bfs";
    auto t0 = std::chrono::high_resolution_clock::now();

    if (!graph.hasVertex(startId)) {
        res.errorMessage = "Start vertex not found: " + startId;
        return res;
    }

    std::unordered_set<std::string> visited;
    std::queue<std::string> q;
    visited.insert(startId);
    q.push(startId);

    while (!q.empty()) {
        std::string cur = q.front();
        q.pop();
        res.order.push_back(cur);

        const std::vector<Edge>& edges = graph.neighbors(cur);
        for (size_t i = 0; i < edges.size(); ++i) {
            if (!ignoreBlocked && edges[i].blocked) continue;
            if (visited.find(edges[i].to) == visited.end()) {
                visited.insert(edges[i].to);
                q.push(edges[i].to);
            }
        }
    }

    auto t1 = std::chrono::high_resolution_clock::now();
    res.executionTimeMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}

TraversalResult Traversal::dfs(const Graph& graph, const std::string& startId, bool ignoreBlocked) {
    TraversalResult res;
    res.algorithm = "dfs";
    auto t0 = std::chrono::high_resolution_clock::now();

    if (!graph.hasVertex(startId)) {
        res.errorMessage = "Start vertex not found: " + startId;
        return res;
    }

    std::unordered_set<std::string> visited;
    std::stack<std::string> st;
    st.push(startId);

    while (!st.empty()) {
        std::string cur = st.top();
        st.pop();
        if (visited.find(cur) != visited.end()) continue;
        visited.insert(cur);
        res.order.push_back(cur);

        const std::vector<Edge>& edges = graph.neighbors(cur);
        // Push in reverse order for natural deterministic visitation
        for (size_t i = edges.size(); i > 0; --i) {
            const Edge& e = edges[i - 1];
            if (!ignoreBlocked && e.blocked) continue;
            if (visited.find(e.to) == visited.end()) {
                st.push(e.to);
            }
        }
    }

    auto t1 = std::chrono::high_resolution_clock::now();
    res.executionTimeMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}

ComponentsResult Traversal::connectedComponents(const Graph& graph, bool ignoreBlocked) {
    ComponentsResult res;
    auto t0 = std::chrono::high_resolution_clock::now();

    // Build undirected view so directed roads still reflect physical component connectivity
    std::unordered_map<std::string, std::vector<std::string>> undirected;
    const std::unordered_map<std::string, Vertex>& verts = graph.vertices();
    std::vector<std::string> ids;
    ids.reserve(verts.size());
    for (std::unordered_map<std::string, Vertex>::const_iterator it = verts.begin(); it != verts.end(); ++it) {
        ids.push_back(it->first);
        undirected[it->first] = std::vector<std::string>();
    }
    std::sort(ids.begin(), ids.end());

    const std::vector<Edge>& edges = graph.allEdges();
    for (size_t i = 0; i < edges.size(); ++i) {
        if (!ignoreBlocked && edges[i].blocked) continue;
        undirected[edges[i].from].push_back(edges[i].to);
        undirected[edges[i].to].push_back(edges[i].from);
    }

    std::unordered_set<std::string> visited;
    for (size_t i = 0; i < ids.size(); ++i) {
        const std::string& start = ids[i];
        if (visited.find(start) != visited.end()) continue;

        std::vector<std::string> comp;
        std::queue<std::string> q;
        visited.insert(start);
        q.push(start);

        while (!q.empty()) {
            std::string cur = q.front();
            q.pop();
            comp.push_back(cur);
            const std::vector<std::string>& nbrs = undirected[cur];
            for (size_t j = 0; j < nbrs.size(); ++j) {
                if (visited.find(nbrs[j]) == visited.end()) {
                    visited.insert(nbrs[j]);
                    q.push(nbrs[j]);
                }
            }
        }
        std::sort(comp.begin(), comp.end());
        res.components.push_back(comp);
    }

    res.count = static_cast<int>(res.components.size());
    res.isConnected = (res.count <= 1);
    auto t1 = std::chrono::high_resolution_clock::now();
    res.executionTimeMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    return res;
}

} // namespace routex
