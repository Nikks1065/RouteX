#include <cmath>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

#include "AStar.h"
#include "Dijkstra.h"
#include "Graph.h"
#include "Json.h"
#include "RouteOptimizer.h"
#include "Traversal.h"

using namespace routex;

namespace {

std::string readAllStdin() {
    std::ostringstream oss;
    oss << std::cin.rdbuf();
    return oss.str();
}

void writeError(const std::string& msg, const std::string& code = "ENGINE_ERROR") {
    Json out = Json::object();
    out["ok"] = false;
    out["error"] = msg;
    out["code"] = code;
    std::cout << out.dump() << std::endl;
}

Json traceToJson(const std::vector<TraceEvent>& trace) {
    Json arr = Json::array();
    for (size_t i = 0; i < trace.size(); ++i) {
        arr.push_back(trace[i].toJson());
    }
    return arr;
}

Json graphStatsJson(const Graph& g) {
    ComponentsResult comps = Traversal::connectedComponents(g, false);
    ComponentsResult fullComps = Traversal::connectedComponents(g, true);
    int blockedCount = 0;
    int heavyCount = 0;
    int moderateCount = 0;
    int lowCount = 0;
    double totalDist = 0.0;
    const std::vector<Edge>& edges = g.allEdges();
    for (size_t i = 0; i < edges.size(); ++i) {
        totalDist += edges[i].distanceKm;
        if (edges[i].blocked) blockedCount++;
        else if (edges[i].trafficLevel == "heavy") heavyCount++;
        else if (edges[i].trafficLevel == "moderate") moderateCount++;
        else lowCount++;
    }

    double avgDegree = g.vertexCount() > 0 ? (2.0 * static_cast<double>(g.edgeCount()) / static_cast<double>(g.vertexCount())) : 0.0;

    Json out = Json::object();
    out["nodeCount"] = static_cast<int>(g.vertexCount());
    out["edgeCount"] = static_cast<int>(g.edgeCount());
    out["directedEdgeCount"] = static_cast<int>(g.directedEdgeCount());
    out["blockedRoads"] = blockedCount;
    out["heavyTrafficRoads"] = heavyCount;
    out["moderateTrafficRoads"] = moderateCount;
    out["lowTrafficRoads"] = lowCount;
    out["totalRoadLengthKm"] = totalDist;
    out["averageDegree"] = avgDegree;
    out["connectedComponents"] = comps.count;
    out["isConnected"] = comps.isConnected;
    out["physicalComponents"] = fullComps.count;
    out["estimatedMemoryBytes"] = static_cast<double>(g.estimateMemoryBytes());

    Json compArr = Json::array();
    for (size_t i = 0; i < comps.components.size(); ++i) {
        Json c = Json::array();
        for (size_t j = 0; j < comps.components[i].size(); ++j) {
            c.push_back(comps.components[i][j]);
        }
        compArr.push_back(c);
    }
    out["components"] = compArr;
    return out;
}

} // namespace

int main() {
    std::string input = readAllStdin();
    if (input.empty()) {
        writeError("Empty JSON request on stdin", "INVALID_INPUT");
        return 1;
    }

    std::string parseErr;
    Json req = Json::parse(input, parseErr);
    if (!parseErr.empty() || !req.isObject()) {
        writeError("Malformed JSON input: " + parseErr, "MALFORMED_JSON");
        return 1;
    }

    std::string cmd = req.at("command").asString();
    if (cmd.empty()) {
        writeError("Missing 'command' field", "MISSING_COMMAND");
        return 1;
    }

    if (cmd == "ping") {
        Json out = Json::object();
        out["ok"] = true;
        out["engine"] = "RouteX C++ Core Engine";
        out["version"] = "1.0.0";
        out["compiler"] =
#if defined(__clang__)
            "Clang";
#elif defined(__GNUC__)
            "GCC";
#elif defined(_MSC_VER)
            "MSVC";
#else
            "Unknown";
#endif
        out["algorithms"] = Json::array();
        out["algorithms"].push_back("dijkstra");
        out["algorithms"].push_back("astar");
        out["algorithms"].push_back("yen_k_shortest");
        out["algorithms"].push_back("bfs");
        out["algorithms"].push_back("dfs");
        out["algorithms"].push_back("connected_components");
        out["algorithms"].push_back("multistop_tsp");
        out["peakRssBytes"] = static_cast<double>(getProcessPeakRssBytes());
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "benchmark_scaling") {
        OptimizationObjective obj = parseObjective(req.at("objective").asString());
        int iterations = req.at("iterations").asInt(5);
        if (iterations < 1) iterations = 1;
        if (iterations > 30) iterations = 30;

        std::vector<int> gridDims;
        const Json& dims = req.at("gridSizes");
        if (dims.isArray() && !dims.asArray().empty()) {
            for (size_t i = 0; i < dims.asArray().size(); ++i) {
                int d = dims.asArray()[i].asInt(0);
                if (d >= 2 && d <= 35) gridDims.push_back(d);
            }
        }
        if (gridDims.empty()) {
            gridDims.push_back(5);
            gridDims.push_back(8);
            gridDims.push_back(12);
            gridDims.push_back(16);
            gridDims.push_back(22);
        }

        Json results = Json::array();
        for (size_t i = 0; i < gridDims.size(); ++i) {
            int dim = gridDims[i];
            Graph grid = RouteOptimizer::buildGridGraph(dim, dim, 42 + static_cast<unsigned int>(dim));
            std::string src = "n_0_0";
            std::string dst = "n_" + std::to_string(dim - 1) + "_" + std::to_string(dim - 1);
            BenchmarkPoint bp = RouteOptimizer::benchmarkPair(grid, src, dst, obj, iterations);

            Json item = Json::object();
            item["gridSize"] = dim;
            item["nodes"] = bp.nodes;
            item["edges"] = bp.edges;
            item["source"] = bp.source;
            item["target"] = bp.target;
            item["objective"] = bp.objective;
            item["iterations"] = iterations;
            item["optimalCostMatch"] = bp.optimalCostMatch;
            item["peakRssBytes"] = static_cast<double>(bp.peakRssBytes);
            item["dijkstra"] = RouteOptimizer::routeMetricsToJson(bp.dijkstra);
            item["astar"] = RouteOptimizer::routeMetricsToJson(bp.astar);
            results.push_back(item);
        }

        Json out = Json::object();
        out["ok"] = true;
        out["results"] = results;
        out["peakRssBytes"] = static_cast<double>(getProcessPeakRssBytes());
        std::cout << out.dump() << std::endl;
        return 0;
    }

    // All remaining commands operate on a supplied graph
    if (!req.has("graph")) {
        writeError("Missing 'graph' field for command: " + cmd, "MISSING_GRAPH");
        return 1;
    }

    std::string graphErr;
    Graph graph = Graph::fromJson(req.at("graph"), graphErr);
    if (!graphErr.empty()) {
        writeError("Invalid graph payload: " + graphErr, "INVALID_GRAPH");
        return 1;
    }

    if (cmd == "stats") {
        Json out = Json::object();
        out["ok"] = true;
        out["stats"] = graphStatsJson(graph);
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "components") {
        bool ignoreBlocked = req.at("ignoreBlocked").asBool(false);
        ComponentsResult comps = Traversal::connectedComponents(graph, ignoreBlocked);
        Json out = Json::object();
        out["ok"] = true;
        out["count"] = comps.count;
        out["isConnected"] = comps.isConnected;
        out["executionTimeMs"] = comps.executionTimeMs;
        Json arr = Json::array();
        for (size_t i = 0; i < comps.components.size(); ++i) {
            Json c = Json::array();
            for (size_t j = 0; j < comps.components[i].size(); ++j) c.push_back(comps.components[i][j]);
            arr.push_back(c);
        }
        out["components"] = arr;
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "traversal") {
        std::string algo = req.at("algorithm").asString();
        std::string start = req.at("start").asString();
        bool ignoreBlocked = req.at("ignoreBlocked").asBool(false);
        TraversalResult tr = (algo == "dfs")
            ? Traversal::dfs(graph, start, ignoreBlocked)
            : Traversal::bfs(graph, start, ignoreBlocked);
        if (!tr.errorMessage.empty()) {
            writeError(tr.errorMessage, "TRAVERSAL_ERROR");
            return 0;
        }
        Json out = Json::object();
        out["ok"] = true;
        out["algorithm"] = tr.algorithm;
        out["executionTimeMs"] = tr.executionTimeMs;
        Json orderArr = Json::array();
        for (size_t i = 0; i < tr.order.size(); ++i) orderArr.push_back(tr.order[i]);
        out["order"] = orderArr;
        std::cout << out.dump() << std::endl;
        return 0;
    }

    OptimizationObjective objective = parseObjective(req.at("objective").asString());
    bool recordTrace = req.at("trace").asBool(false);
    std::string source = req.at("source").asString();
    std::string target = req.at("target").asString();

    if (cmd == "dijkstra") {
        DijkstraResult dr = Dijkstra::run(graph, source, target, objective, recordTrace);
        Json out = Json::object();
        out["ok"] = dr.metrics.found;
        out["route"] = RouteOptimizer::routeMetricsToJson(dr.metrics);
        if (recordTrace) out["trace"] = traceToJson(dr.trace);
        if (!dr.metrics.found) out["error"] = dr.metrics.errorMessage;
        out["peakRssBytes"] = static_cast<double>(getProcessPeakRssBytes());
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "astar") {
        AStarResult ar = AStar::run(graph, source, target, objective, recordTrace);
        Json out = Json::object();
        out["ok"] = ar.metrics.found;
        out["route"] = RouteOptimizer::routeMetricsToJson(ar.metrics);
        if (recordTrace) out["trace"] = traceToJson(ar.trace);
        if (!ar.metrics.found) out["error"] = ar.metrics.errorMessage;
        out["peakRssBytes"] = static_cast<double>(getProcessPeakRssBytes());
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "compare") {
        DijkstraResult dr = Dijkstra::run(graph, source, target, objective, recordTrace);
        AStarResult ar = AStar::run(graph, source, target, objective, recordTrace);
        Json out = Json::object();
        out["ok"] = dr.metrics.found || ar.metrics.found;
        out["dijkstra"] = RouteOptimizer::routeMetricsToJson(dr.metrics);
        out["astar"] = RouteOptimizer::routeMetricsToJson(ar.metrics);
        if (recordTrace) {
            out["dijkstraTrace"] = traceToJson(dr.trace);
            out["astarTrace"] = traceToJson(ar.trace);
        }
        out["optimalCostMatch"] = (!dr.metrics.found && !ar.metrics.found) ||
            (dr.metrics.found && ar.metrics.found && std::fabs(dr.metrics.totalCost - ar.metrics.totalCost) < 1e-6);
        out["peakRssBytes"] = static_cast<double>(getProcessPeakRssBytes());
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "alternatives") {
        int maxRoutes = req.at("maxRoutes").asInt(3);
        std::vector<RouteMetrics> routes = RouteOptimizer::findAlternativeRoutes(graph, source, target, objective, maxRoutes);
        Json arr = Json::array();
        for (size_t i = 0; i < routes.size(); ++i) {
            arr.push_back(RouteOptimizer::routeMetricsToJson(routes[i]));
        }
        bool anyFound = !routes.empty() && routes[0].found;
        Json out = Json::object();
        out["ok"] = anyFound;
        out["routes"] = arr;
        if (!anyFound && !routes.empty()) out["error"] = routes[0].errorMessage;
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "multistop") {
        std::vector<std::string> stops;
        const Json& stopsArr = req.at("stops");
        if (stopsArr.isArray()) {
            for (size_t i = 0; i < stopsArr.asArray().size(); ++i) {
                stops.push_back(stopsArr.asArray()[i].asString());
            }
        }
        bool returnToStart = req.at("returnToStart").asBool(false);
        MultiStopResult mr = RouteOptimizer::optimizeMultiStop(graph, stops, objective, returnToStart);
        Json out = Json::object();
        out["ok"] = mr.found;
        out["method"] = mr.method;
        out["limitations"] = mr.limitations;
        out["totalCost"] = mr.totalCost;
        out["totalDistanceKm"] = mr.totalDistanceKm;
        out["totalTimeMin"] = mr.totalTimeMin;
        out["totalTrafficExposure"] = mr.totalTrafficExposure;
        out["visitedNodes"] = mr.visitedNodes;
        out["executionTimeMs"] = mr.executionTimeMs;
        Json osArr = Json::array();
        for (size_t i = 0; i < mr.orderedStops.size(); ++i) osArr.push_back(mr.orderedStops[i]);
        out["orderedStops"] = osArr;
        Json fpArr = Json::array();
        for (size_t i = 0; i < mr.fullPath.size(); ++i) fpArr.push_back(mr.fullPath[i]);
        out["path"] = fpArr;
        Json eArr = Json::array();
        for (size_t i = 0; i < mr.edgeIds.size(); ++i) eArr.push_back(mr.edgeIds[i]);
        out["edgeIds"] = eArr;
        if (!mr.errorMessage.empty()) out["error"] = mr.errorMessage;
        std::cout << out.dump() << std::endl;
        return 0;
    }

    if (cmd == "benchmark") {
        int iterations = req.at("iterations").asInt(10);
        BenchmarkPoint bp = RouteOptimizer::benchmarkPair(graph, source, target, objective, iterations);
        Json out = Json::object();
        out["ok"] = bp.dijkstra.found && bp.astar.found;
        out["nodes"] = bp.nodes;
        out["edges"] = bp.edges;
        out["source"] = bp.source;
        out["target"] = bp.target;
        out["objective"] = bp.objective;
        out["iterations"] = iterations;
        out["optimalCostMatch"] = bp.optimalCostMatch;
        out["peakRssBytes"] = static_cast<double>(bp.peakRssBytes);
        out["dijkstra"] = RouteOptimizer::routeMetricsToJson(bp.dijkstra);
        out["astar"] = RouteOptimizer::routeMetricsToJson(bp.astar);
        if (!bp.dijkstra.found) out["error"] = bp.dijkstra.errorMessage;
        std::cout << out.dump() << std::endl;
        return 0;
    }

    writeError("Unknown command: " + cmd, "UNKNOWN_COMMAND");
    return 1;
}
