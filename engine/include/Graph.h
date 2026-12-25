#ifndef ROUTEX_GRAPH_H
#define ROUTEX_GRAPH_H

#include <string>
#include <unordered_map>
#include <vector>
#include <utility>
#include "Json.h"

namespace routex {

enum class OptimizationObjective {
    DISTANCE,
    TIME,
    TRAFFIC
};

OptimizationObjective parseObjective(const std::string& obj);
std::string objectiveToString(OptimizationObjective obj);

struct Vertex {
    std::string id;
    std::string name;
    double lat;
    double lng;
    std::string zone;

    Vertex() : lat(0.0), lng(0.0) {}
    Vertex(const std::string& id_, const std::string& name_, double lat_, double lng_, const std::string& zone_ = "")
        : id(id_), name(name_), lat(lat_), lng(lng_), zone(zone_) {}
};

struct Edge {
    std::string id;
    std::string from;
    std::string to;
    double distanceKm;
    double baseTimeMin;
    double trafficFactor;
    std::string trafficLevel; // "low", "moderate", "heavy", "blocked"
    bool blocked;
    std::string roadName;
    bool bidirectional;

    Edge()
        : distanceKm(0.0),
          baseTimeMin(0.0),
          trafficFactor(1.0),
          trafficLevel("low"),
          blocked(false),
          bidirectional(true) {}
};

struct RouteMetrics {
    bool found;
    double totalCost;
    double totalDistanceKm;
    double totalTimeMin;
    double totalTrafficExposure;
    int visitedNodes;
    int edgesRelaxed;
    double executionTimeMs;
    size_t estimatedMemoryBytes;
    std::vector<std::string> path;
    std::vector<std::string> edgeIds;
    std::string algorithm;
    std::string objective;
    std::string errorMessage;

    RouteMetrics()
        : found(false),
          totalCost(0.0),
          totalDistanceKm(0.0),
          totalTimeMin(0.0),
          totalTrafficExposure(0.0),
          visitedNodes(0),
          edgesRelaxed(0),
          executionTimeMs(0.0),
          estimatedMemoryBytes(0) {}
};

struct TraceEvent {
    int step;
    std::string type; // "visit", "relax", "skip_blocked", "pop_stale", "found", "unreachable"
    std::string node;
    std::string from;
    std::string to;
    double distance;
    double heuristic;
    double fScore;
    double edgeWeight;
    int queueSize;
    int visitedCount;
    std::vector<std::pair<std::string, double>> pqSnapshot;

    TraceEvent()
        : step(0),
          distance(0.0),
          heuristic(0.0),
          fScore(0.0),
          edgeWeight(0.0),
          queueSize(0),
          visitedCount(0) {}

    Json toJson() const;
};

/**
 * Adjacency-list directed/bidirectional weighted urban road graph.
 * Preserves geographic coordinates and separates distance, travel time,
 * and traffic exposure metrics.
 */
class Graph {
public:
    Graph();

    // Vertex operations
    bool addVertex(const Vertex& v);
    bool removeVertex(const std::string& id);
    bool hasVertex(const std::string& id) const;
    const Vertex& getVertex(const std::string& id) const;
    const std::unordered_map<std::string, Vertex>& vertices() const { return vertices_; }
    size_t vertexCount() const { return vertices_.size(); }

    // Edge operations
    bool addEdge(const Edge& e);
    bool removeEdge(const std::string& from, const std::string& to, bool bothDirections = true);
    bool removeEdgeById(const std::string& edgeId);
    bool updateEdgeWeight(
        const std::string& from,
        const std::string& to,
        double distanceKm,
        double baseTimeMin,
        double trafficFactor,
        const std::string& trafficLevel,
        bool blocked
    );
    bool setEdgeBlocked(const std::string& edgeId, bool blocked);
    bool setEdgeTraffic(const std::string& edgeId, double trafficFactor, const std::string& trafficLevel, bool blocked);

    const std::vector<Edge>& neighbors(const std::string& id) const;
    const std::vector<Edge>& allEdges() const { return allEdges_; }
    size_t edgeCount() const { return allEdges_.size(); }
    size_t directedEdgeCount() const;

    // Weight & heuristic helpers
    static double computeEdgeCost(const Edge& e, OptimizationObjective objective);
    static double haversineKm(double lat1, double lng1, double lat2, double lng2);
    double heuristicCost(const std::string& fromId, const std::string& goalId, OptimizationObjective objective) const;
    // Computes min(distanceKm / haversineKm) and max(distanceKm / baseTimeMin) to keep A* strictly admissible.
    void recomputeAdmissibilityBounds() const;

    // Lookup helpers
    const Edge* findEdgeBetween(const std::string& from, const std::string& to, bool allowBlocked = false) const;
    bool validatePath(
        const std::vector<std::string>& path,
        OptimizationObjective objective,
        double& outCost,
        double& outDistance,
        double& outTime,
        double& outTraffic,
        std::string& outError
    ) const;

    size_t estimateMemoryBytes() const;

    // Serialization
    static Graph fromJson(const Json& j, std::string& err);
    Json toJson() const;

private:
    std::unordered_map<std::string, Vertex> vertices_;
    std::unordered_map<std::string, std::vector<Edge>> adj_;
    std::vector<Edge> allEdges_; // unique logical edges for stats & serialization
    std::vector<Edge> emptyEdges_;

    // Admissibility bounds cached lazily
    mutable bool boundsDirty_;
    mutable double minDistRatio_;     // min(distanceKm / haversineKm) capped at 1.0
    mutable double maxSpeedKmPerMin_; // max(distanceKm / baseTimeMin)

    void addDirectedEdge(const Edge& e);
    static double trafficFactorForLevel(const std::string& level);
};

// Cross-platform peak RSS measurement (0 if unavailable on platform)
size_t getProcessPeakRssBytes();
// True sub-microsecond monotonic timer (QueryPerformanceCounter on Windows, steady_clock elsewhere)
double highResNowMs();

} // namespace routex

#endif // ROUTEX_GRAPH_H
