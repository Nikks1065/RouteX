CXX := g++
CXXFLAGS := -std=c++14 -O2 -Wall -Wextra -Iinclude
LDFLAGS :=
ifeq ($(OS),Windows_NT)
  EXE := .exe
  LDFLAGS += -lpsapi
else
  EXE :=
endif

CORE_SRCS := src/Json.cpp src/Graph.cpp src/Dijkstra.cpp src/AStar.cpp src/Traversal.cpp src/RouteOptimizer.cpp
BUILD_DIR := build

.PHONY: all test clean

all: $(BUILD_DIR)/routex_engine$(EXE) $(BUILD_DIR)/test_engine$(EXE)

$(BUILD_DIR):
	mkdir -p $(BUILD_DIR)

$(BUILD_DIR)/routex_engine$(EXE): $(CORE_SRCS) src/main.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(CORE_SRCS) src/main.cpp -o $@ $(LDFLAGS)

$(BUILD_DIR)/test_engine$(EXE): $(CORE_SRCS) tests/test_engine.cpp | $(BUILD_DIR)
	$(CXX) $(CXXFLAGS) $(CORE_SRCS) tests/test_engine.cpp -o $@ $(LDFLAGS)

test: $(BUILD_DIR)/test_engine$(EXE)
	./$(BUILD_DIR)/test_engine$(EXE)

clean:
	rm -rf $(BUILD_DIR)
