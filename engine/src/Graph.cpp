#include "Graph.h"

#include <algorithm>
#include <cmath>
#include <limits>
#include <sstream>

#ifdef _WIN32
#include <windows.h>
#include <psapi.h>
#else
#include <chrono>
#include <sys/resource.h>
#endif

namespace routex {

namespace {
const double kPi = 3.14159265358979323846;
const double kEarthRadiusKm = 6371.0;

double toRad(double deg) {
    return deg * kPi / 180.0;
}
} // namespace

OptimizationObjective parseObjective(const std::string& obj) {
    std::string lower = obj;
    std::transform(lower.begin(), lower.end(), lower.begin(), ::tolower);
    if (lower == "time" || lower == "fastest" || lower == "travel_time") {
        return OptimizationObjective::TIME;
    }
    if (lower == "traffic" || lower == "min_traffic" || lower == "minimum_traffic") {
        return OptimizationObjective::TRAFFIC;
    }
    return OptimizationObjective::DISTANCE;
}

std::string objectiveToString(OptimizationObjective obj) {
    switch (obj) {
        case OptimizationObjective::TIME: return "time";
        case OptimizationObjective::TRAFFIC: return "traffic";
        default: return "distance";
    }
}

Json TraceEvent::toJson() const {
    Json o = Json::object();
    o["step"] = step;
    o["type"] = type;
    o["node"] = node;
    if (!from.empty()) o["from"] = from;
    if (!to.empty()) o["to"] = to;
    o["distance"] = distance;
    o["heuristic"] = heuristic;
    o["fScore"] = fScore;
    if (edgeWeight > 0.0) o["edgeWeight"] = edgeWeight;
    o["queueSize"] = queueSize;
    o["visitedCount"] = visitedCount;
    Json pq = Json::array();
    for (size_t i = 0; i < pqSnapshot.size(); ++i) {
        Json item = Json::object();
        item["node"] = pqSnapshot[i].first;
        item["score"] = pqSnapshot[i].second;
        pq.push_back(item);
    }
    o["pqSnapshot"] = pq;
    return o;
}

Graph::Graph()
    : boundsDirty_(true),
      minDistRatio_(1.0),
      maxSpeedKmPerMin_(1.0) {}

double Graph::trafficFactorForLevel(const std::string& level) {
    if (level == "moderate") return 1.45;
    if (level == "heavy") return 2.15;
    if (level == "blocked") return 1.0;
    return 1.0;
}

bool Graph::addVertex(const Vertex& v) {
    if (v.id.empty()) return false;
    vertices_[v.id] = v;
    if (adj_.find(v.id) == adj_.end()) {
        adj_[v.id] = std::vector<Edge>();
    }
    boundsDirty_ = true;
    return true;
}

bool Graph::removeVertex(const std::string& id) {
    if (!hasVertex(id)) return false;
    vertices_.erase(id);
    adj_.erase(id);
    for (std::unordered_map<std::string, std::vector<Edge>>::iterator it = adj_.begin(); it != adj_.end(); ++it) {
        std::vector<Edge>& vec = it->second;
        vec.erase(
            std::remove_if(vec.begin(), vec.end(), [&id](const Edge& e) {
                return e.from == id || e.to == id;
            }),
            vec.end()
        );
    }
    allEdges_.erase(
        std::remove_if(allEdges_.begin(), allEdges_.end(), [&id](const Edge& e) {
            return e.from == id || e.to == id;
        }),
        allEdges_.end()
    );
    boundsDirty_ = true;
    return true;
}

bool Graph::hasVertex(const std::string& id) const {
    return vertices_.find(id) != vertices_.end();
}

const Vertex& Graph::getVertex(const std::string& id) const {
    return vertices_.at(id);
}

void Graph::addDirectedEdge(const Edge& e) {
    adj_[e.from].push_back(e);
}

bool Graph::addEdge(const Edge& raw) {
    if (raw.from.empty() || raw.to.empty()) return false;
    if (!hasVertex(raw.from) || !hasVertex(raw.to)) return false;
    if (raw.distanceKm < 0.0 || !std::isfinite(raw.distanceKm)) return false;

    Edge e = raw;
    if (e.id.empty()) {
        e.id = e.from + "__" + e.to;
    }
    if (e.baseTimeMin <= 0.0 || !std::isfinite(e.baseTimeMin)) {
        // Default urban speed ~32 km/h when travel time is not explicitly specified
        e.baseTimeMin = e.distanceKm > 0.0 ? (e.distanceKm / 32.0) * 60.0 : 0.0;
    }
    if (e.trafficLevel.empty()) {
        e.trafficLevel = e.blocked ? "blocked" : "low";
    }
    if (e.trafficFactor < 1.0 || !std::isfinite(e.trafficFactor)) {
        e.trafficFactor = trafficFactorForLevel(e.trafficLevel);
    }
    if (e.trafficLevel == "blocked") {
        e.blocked = true;
    }

    // Store logical edge
    allEdges_.push_back(e);
    addDirectedEdge(e);

    if (e.bidirectional && e.from != e.to) {
        Edge rev = e;
        rev.from = e.to;
        rev.to = e.from;
        addDirectedEdge(rev);
    }
    boundsDirty_ = true;
    return true;
}

bool Graph::removeEdge(const std::string& from, const std::string& to, bool bothDirections) {
    bool removed = false;
    if (adj_.find(from) != adj_.end()) {
        std::vector<Edge>& vec = adj_[from];
        size_t before = vec.size();
        vec.erase(
            std::remove_if(vec.begin(), vec.end(), [&to](const Edge& e) { return e.to == to; }),
            vec.end()
        );
        if (vec.size() != before) removed = true;
    }
    if (bothDirections && adj_.find(to) != adj_.end()) {
        std::vector<Edge>& vec = adj_[to];
        size_t before = vec.size();
        vec.erase(
            std::remove_if(vec.begin(), vec.end(), [&from](const Edge& e) { return e.to == from; }),
            vec.end()
        );
        if (vec.size() != before) removed = true;
    }
    if (removed) {
        allEdges_.erase(
            std::remove_if(allEdges_.begin(), allEdges_.end(), [&](const Edge& e) {
                if (e.from == from && e.to == to) return true;
                if (bothDirections && e.from == to && e.to == from) return true;
                return false;
            }),
            allEdges_.end()
        );
        boundsDirty_ = true;
    }
    return removed;
}

bool Graph::removeEdgeById(const std::string& edgeId) {
    size_t before = allEdges_.size();
    allEdges_.erase(
        std::remove_if(allEdges_.begin(), allEdges_.end(), [&edgeId](const Edge& e) { return e.id == edgeId; }),
        allEdges_.end()
    );
    for (std::unordered_map<std::string, std::vector<Edge>>::iterator it = adj_.begin(); it != adj_.end(); ++it) {
        std::vector<Edge>& vec = it->second;
        vec.erase(
            std::remove_if(vec.begin(), vec.end(), [&edgeId](const Edge& e) { return e.id == edgeId; }),
            vec.end()
        );
    }
    if (allEdges_.size() != before) {
        boundsDirty_ = true;
        return true;
    }
    return false;
}

bool Graph::updateEdgeWeight(
    const std::string& from,
    const std::string& to,
    double distanceKm,
    double baseTimeMin,
    double trafficFactor,
    const std::string& trafficLevel,
    bool blocked
) {
    if (distanceKm < 0.0 || baseTimeMin < 0.0 || trafficFactor < 1.0) return false;
    bool updated = false;
    for (size_t i = 0; i < allEdges_.size(); ++i) {
        Edge& e = allEdges_[i];
        if ((e.from == from && e.to == to) || (e.bidirectional && e.from == to && e.to == from)) {
            e.distanceKm = distanceKm;
            e.baseTimeMin = baseTimeMin;
            e.trafficFactor = trafficFactor;
            e.trafficLevel = trafficLevel;
            e.blocked = blocked;
            updated = true;
        }
    }
    for (std::unordered_map<std::string, std::vector<Edge>>::iterator it = adj_.begin(); it != adj_.end(); ++it) {
        std::vector<Edge>& vec = it->second;
        for (size_t i = 0; i < vec.size(); ++i) {
            Edge& e = vec[i];
            if ((e.from == from && e.to == to) || (e.bidirectional && e.from == to && e.to == from)) {
                e.distanceKm = distanceKm;
                e.baseTimeMin = baseTimeMin;
                e.trafficFactor = trafficFactor;
                e.trafficLevel = trafficLevel;
                e.blocked = blocked;
            }
        }
    }
    if (updated) boundsDirty_ = true;
    return updated;
}

bool Graph::setEdgeBlocked(const std::string& edgeId, bool blocked) {
    bool updated = false;
    for (size_t i = 0; i < allEdges_.size(); ++i) {
        if (allEdges_[i].id == edgeId) {
            allEdges_[i].blocked = blocked;
            if (blocked) allEdges_[i].trafficLevel = "blocked";
            else if (allEdges_[i].trafficLevel == "blocked") allEdges_[i].trafficLevel = "low";
            updated = true;
        }
    }
    for (std::unordered_map<std::string, std::vector<Edge>>::iterator it = adj_.begin(); it != adj_.end(); ++it) {
        std::vector<Edge>& vec = it->second;
        for (size_t i = 0; i < vec.size(); ++i) {
            if (vec[i].id == edgeId) {
                vec[i].blocked = blocked;
                if (blocked) vec[i].trafficLevel = "blocked";
                else if (vec[i].trafficLevel == "blocked") vec[i].trafficLevel = "low";
            }
        }
    }
    return updated;
}

bool Graph::setEdgeTraffic(const std::string& edgeId, double trafficFactor, const std::string& trafficLevel, bool blocked) {
    if (trafficFactor < 1.0) trafficFactor = 1.0;
    bool updated = false;
    for (size_t i = 0; i < allEdges_.size(); ++i) {
        if (allEdges_[i].id == edgeId) {
            allEdges_[i].trafficFactor = trafficFactor;
            allEdges_[i].trafficLevel = trafficLevel;
            allEdges_[i].blocked = blocked;
            updated = true;
        }
    }
    for (std::unordered_map<std::string, std::vector<Edge>>::iterator it = adj_.begin(); it != adj_.end(); ++it) {
        std::vector<Edge>& vec = it->second;
        for (size_t i = 0; i < vec.size(); ++i) {
            if (vec[i].id == edgeId) {
                vec[i].trafficFactor = trafficFactor;
                vec[i].trafficLevel = trafficLevel;
                vec[i].blocked = blocked;
            }
        }
    }
    if (updated) boundsDirty_ = true;
    return updated;
}

const std::vector<Edge>& Graph::neighbors(const std::string& id) const {
    std::unordered_map<std::string, std::vector<Edge>>::const_iterator it = adj_.find(id);
    return it == adj_.end() ? emptyEdges_ : it->second;
}

size_t Graph::directedEdgeCount() const {
    size_t total = 0;
    for (std::unordered_map<std::string, std::vector<Edge>>::const_iterator it = adj_.begin(); it != adj_.end(); ++it) {
        total += it->second.size();
    }
    return total;
}

double Graph::computeEdgeCost(const Edge& e, OptimizationObjective objective) {
    switch (objective) {
        case OptimizationObjective::TIME:
            return e.baseTimeMin * e.trafficFactor;
        case OptimizationObjective::TRAFFIC:
            // Squared traffic factor emphasizes avoiding congested corridors while staying strictly >= distanceKm
            return e.distanceKm * e.trafficFactor * e.trafficFactor;
        case OptimizationObjective::DISTANCE:
        default:
            return e.distanceKm;
    }
}

double Graph::haversineKm(double lat1, double lng1, double lat2, double lng2) {
    double dLat = toRad(lat2 - lat1);
    double dLng = toRad(lng2 - lng1);
    double rLat1 = toRad(lat1);
    double rLat2 = toRad(lat2);
    double a = std::sin(dLat / 2.0) * std::sin(dLat / 2.0) +
               std::cos(rLat1) * std::cos(rLat2) *
               std::sin(dLng / 2.0) * std::sin(dLng / 2.0);
    double c = 2.0 * std::atan2(std::sqrt(a), std::sqrt(std::max(0.0, 1.0 - a)));
    return kEarthRadiusKm * c;
}

void Graph::recomputeAdmissibilityBounds() const {
    minDistRatio_ = 1.0;
    maxSpeedKmPerMin_ = 0.0;
    bool hasCoords = false;

    for (size_t i = 0; i < allEdges_.size(); ++i) {
        const Edge& e = allEdges_[i];
        std::unordered_map<std::string, Vertex>::const_iterator itA = vertices_.find(e.from);
        std::unordered_map<std::string, Vertex>::const_iterator itB = vertices_.find(e.to);
        if (itA == vertices_.end() || itB == vertices_.end()) continue;

        double straight = haversineKm(itA->second.lat, itA->second.lng, itB->second.lat, itB->second.lng);
        if (straight > 1e-6) {
            hasCoords = true;
            double ratio = e.distanceKm / straight;
            if (ratio < minDistRatio_) {
                minDistRatio_ = std::max(0.0, ratio);
            }
        }
        if (e.baseTimeMin > 1e-6) {
            // Note: effective time = baseTimeMin * trafficFactor >= baseTimeMin
            double speed = straight > 1e-6 ? (straight / e.baseTimeMin) : (e.distanceKm / e.baseTimeMin);
            if (speed > maxSpeedKmPerMin_) {
                maxSpeedKmPerMin_ = speed;
            }
        }
    }

    if (!hasCoords) {
        minDistRatio_ = 0.0;
    }
    if (maxSpeedKmPerMin_ <= 1e-6) {
        maxSpeedKmPerMin_ = 1.5; // fallback 90 km/h
    }
    boundsDirty_ = false;
}

double Graph::heuristicCost(const std::string& fromId, const std::string& goalId, OptimizationObjective objective) const {
    if (fromId == goalId) return 0.0;
    std::unordered_map<std::string, Vertex>::const_iterator itA = vertices_.find(fromId);
    std::unordered_map<std::string, Vertex>::const_iterator itB = vertices_.find(goalId);
    if (itA == vertices_.end() || itB == vertices_.end()) return 0.0;

    if (boundsDirty_) {
        recomputeAdmissibilityBounds();
    }

    double straight = haversineKm(itA->second.lat, itA->second.lng, itB->second.lat, itB->second.lng);
    if (straight <= 1e-9) return 0.0;

    switch (objective) {
        case OptimizationObjective::TIME:
            // Strictly admissible: no edge can cover straight-line distance faster than maxSpeedKmPerMin_
            return (straight / maxSpeedKmPerMin_) * 0.999;
        case OptimizationObjective::TRAFFIC:
            // Strictly admissible because trafficFactor >= 1.0 => cost >= distanceKm >= straight * minDistRatio_
            return straight * minDistRatio_ * 0.999;
        case OptimizationObjective::DISTANCE:
        default:
            return straight * minDistRatio_ * 0.999;
    }
}

const Edge* Graph::findEdgeBetween(const std::string& from, const std::string& to, bool allowBlocked) const {
    std::unordered_map<std::string, std::vector<Edge>>::const_iterator it = adj_.find(from);
    if (it == adj_.end()) return nullptr;
    const Edge* best = nullptr;
    double bestDist = std::numeric_limits<double>::infinity();
    for (size_t i = 0; i < it->second.size(); ++i) {
        const Edge& e = it->second[i];
        if (e.to == to && (allowBlocked || !e.blocked)) {
            if (e.distanceKm < bestDist) {
                bestDist = e.distanceKm;
                best = &e;
            }
        }
    }
    return best;
}

bool Graph::validatePath(
    const std::vector<std::string>& path,
    OptimizationObjective objective,
    double& outCost,
    double& outDistance,
    double& outTime,
    double& outTraffic,
    std::string& outError
) const {
    outCost = 0.0;
    outDistance = 0.0;
    outTime = 0.0;
    outTraffic = 0.0;

    if (path.empty()) {
        outError = "Path is empty";
        return false;
    }
    for (size_t i = 0; i < path.size(); ++i) {
        if (!hasVertex(path[i])) {
            outError = "Vertex not found: " + path[i];
            return false;
        }
    }
    for (size_t i = 0; i + 1 < path.size(); ++i) {
        const Edge* e = findEdgeBetween(path[i], path[i + 1], false);
        if (!e) {
            outError = "No unblocked edge between " + path[i] + " and " + path[i + 1];
            return false;
        }
        outCost += computeEdgeCost(*e, objective);
        outDistance += e->distanceKm;
        outTime += e->baseTimeMin * e->trafficFactor;
        outTraffic += e->distanceKm * (e->trafficFactor - 1.0);
    }
    return true;
}

size_t Graph::estimateMemoryBytes() const {
    size_t bytes = sizeof(Graph);
    for (std::unordered_map<std::string, Vertex>::const_iterator it = vertices_.begin(); it != vertices_.end(); ++it) {
        bytes += sizeof(std::pair<const std::string, Vertex>) + it->first.capacity() + it->second.id.capacity() + it->second.name.capacity() + it->second.zone.capacity();
    }
    for (std::unordered_map<std::string, std::vector<Edge>>::const_iterator it = adj_.begin(); it != adj_.end(); ++it) {
        bytes += sizeof(std::pair<const std::string, std::vector<Edge>>) + it->second.capacity() * sizeof(Edge);
    }
    bytes += allEdges_.capacity() * sizeof(Edge);
    return bytes;
}

Graph Graph::fromJson(const Json& j, std::string& err) {
    Graph g;
    if (!j.isObject()) {
        err = "Graph JSON must be an object";
        return g;
    }
    const Json& nodes = j.at("nodes");
    if (!nodes.isArray()) {
        err = "Graph 'nodes' must be an array";
        return g;
    }
    for (size_t i = 0; i < nodes.asArray().size(); ++i) {
        const Json& n = nodes.asArray()[i];
        if (!n.isObject() || !n.has("id")) {
            err = "Each node must be an object with an 'id'";
            return g;
        }
        Vertex v;
        v.id = n.at("id").asString();
        v.name = n.has("name") ? n.at("name").asString() : v.id;
        v.lat = n.at("lat").asDouble(0.0);
        v.lng = n.at("lng").asDouble(0.0);
        v.zone = n.has("zone") ? n.at("zone").asString() : "";
        g.addVertex(v);
    }

    const Json& edges = j.at("edges");
    if (edges.isArray()) {
        for (size_t i = 0; i < edges.asArray().size(); ++i) {
            const Json& ej = edges.asArray()[i];
            if (!ej.isObject() || !ej.has("from") || !ej.has("to")) {
                err = "Each edge must be an object with 'from' and 'to'";
                return g;
            }
            Edge e;
            e.id = ej.has("id") ? ej.at("id").asString() : (ej.at("from").asString() + "__" + ej.at("to").asString() + "_" + std::to_string(i));
            e.from = ej.at("from").asString();
            e.to = ej.at("to").asString();
            e.distanceKm = ej.at("distanceKm").asDouble(ej.at("distance").asDouble(0.0));
            e.baseTimeMin = ej.at("baseTimeMin").asDouble(ej.at("timeMin").asDouble(0.0));
            e.trafficLevel = ej.has("trafficLevel") ? ej.at("trafficLevel").asString() : "low";
            e.trafficFactor = ej.at("trafficFactor").asDouble(trafficFactorForLevel(e.trafficLevel));
            e.blocked = ej.at("blocked").asBool(e.trafficLevel == "blocked");
            e.roadName = ej.has("roadName") ? ej.at("roadName").asString() : "";
            e.bidirectional = ej.has("bidirectional") ? ej.at("bidirectional").asBool(true) : true;
            if (!g.hasVertex(e.from) || !g.hasVertex(e.to)) {
                err = "Edge references missing vertex: " + e.from + " -> " + e.to;
                return g;
            }
            g.addEdge(e);
        }
    }
    return g;
}

Json Graph::toJson() const {
    Json o = Json::object();
    Json nodes = Json::array();
    for (std::unordered_map<std::string, Vertex>::const_iterator it = vertices_.begin(); it != vertices_.end(); ++it) {
        Json n = Json::object();
        n["id"] = it->second.id;
        n["name"] = it->second.name;
        n["lat"] = it->second.lat;
        n["lng"] = it->second.lng;
        n["zone"] = it->second.zone;
        nodes.push_back(n);
    }
    Json edges = Json::array();
    for (size_t i = 0; i < allEdges_.size(); ++i) {
        const Edge& e = allEdges_[i];
        Json ej = Json::object();
        ej["id"] = e.id;
        ej["from"] = e.from;
        ej["to"] = e.to;
        ej["distanceKm"] = e.distanceKm;
        ej["baseTimeMin"] = e.baseTimeMin;
        ej["trafficFactor"] = e.trafficFactor;
        ej["trafficLevel"] = e.trafficLevel;
        ej["blocked"] = e.blocked;
        ej["roadName"] = e.roadName;
        ej["bidirectional"] = e.bidirectional;
        edges.push_back(ej);
    }
    o["nodes"] = nodes;
    o["edges"] = edges;
    return o;
}

size_t getProcessPeakRssBytes() {
#ifdef _WIN32
    PROCESS_MEMORY_COUNTERS pmc;
    if (GetProcessMemoryInfo(GetCurrentProcess(), &pmc, sizeof(pmc))) {
        return static_cast<size_t>(pmc.PeakWorkingSetSize);
    }
    return 0;
#else
    struct rusage usage;
    if (getrusage(RUSAGE_SELF, &usage) == 0) {
#ifdef __APPLE__
        return static_cast<size_t>(usage.ru_maxrss);
#else
        return static_cast<size_t>(usage.ru_maxrss) * 1024;
#endif
    }
    return 0;
#endif
}

double highResNowMs() {
#ifdef _WIN32
    static LARGE_INTEGER freq = []() {
        LARGE_INTEGER f;
        QueryPerformanceFrequency(&f);
        return f;
    }();
    LARGE_INTEGER counter;
    QueryPerformanceCounter(&counter);
    return (static_cast<double>(counter.QuadPart) * 1000.0) / static_cast<double>(freq.QuadPart);
#else
    auto now = std::chrono::steady_clock::now().time_since_epoch();
    return std::chrono::duration<double, std::milli>(now).count();
#endif
}

} // namespace routex
