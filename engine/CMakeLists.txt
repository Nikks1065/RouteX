cmake_minimum_required(VERSION 3.10)
project(routex_engine VERSION 1.0.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 14)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

set(ROUTEX_CORE_SOURCES
    src/Json.cpp
    src/Graph.cpp
    src/Dijkstra.cpp
    src/AStar.cpp
    src/Traversal.cpp
    src/RouteOptimizer.cpp
)

add_library(routex_core STATIC ${ROUTEX_CORE_SOURCES})
target_include_directories(routex_core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/include)

if(WIN32)
    target_link_libraries(routex_core PUBLIC psapi)
endif()

if(MSVC)
    target_compile_options(routex_core PRIVATE /W4 /O2)
else()
    target_compile_options(routex_core PRIVATE -Wall -Wextra -O2)
endif()

add_executable(routex_engine src/main.cpp)
target_link_libraries(routex_engine PRIVATE routex_core)

enable_testing()
add_executable(test_engine tests/test_engine.cpp)
target_link_libraries(test_engine PRIVATE routex_core)
add_test(NAME routex_engine_tests COMMAND test_engine)
