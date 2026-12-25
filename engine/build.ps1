$ErrorActionPreference = "Stop"
$EngineDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BuildDir = Join-Path $EngineDir "build"
New-Item -ItemType Directory -Force -Path $BuildDir | Out-Null

if (Get-Command cmake -ErrorAction SilentlyContinue) {
    Write-Host "Building RouteX C++ engine with CMake..." -ForegroundColor Cyan
    cmake -S $EngineDir -B $BuildDir -DCMAKE_BUILD_TYPE=Release
    cmake --build $BuildDir --config Release
    Write-Host "Running C++ unit tests..." -ForegroundColor Cyan
    ctest --test-dir $BuildDir --output-on-failure
} elseif (Get-Command g++ -ErrorAction SilentlyContinue) {
    Write-Host "CMake not found; building RouteX C++ engine directly with g++..." -ForegroundColor Yellow
    $CoreSrcs = @(
        (Join-Path $EngineDir "src/Json.cpp"),
        (Join-Path $EngineDir "src/Graph.cpp"),
        (Join-Path $EngineDir "src/Dijkstra.cpp"),
        (Join-Path $EngineDir "src/AStar.cpp"),
        (Join-Path $EngineDir "src/Traversal.cpp"),
        (Join-Path $EngineDir "src/RouteOptimizer.cpp")
    )
    $IncDir = Join-Path $EngineDir "include"
    $EngineExe = Join-Path $BuildDir "routex_engine.exe"
    $TestExe = Join-Path $BuildDir "test_engine.exe"

    & g++ -std=c++14 -O2 -Wall -Wextra "-I$IncDir" @CoreSrcs (Join-Path $EngineDir "src/main.cpp") -o $EngineExe -lpsapi
    if ($LASTEXITCODE -ne 0) { throw "Failed to compile routex_engine.exe" }

    & g++ -std=c++14 -O2 -Wall -Wextra "-I$IncDir" @CoreSrcs (Join-Path $EngineDir "tests/test_engine.cpp") -o $TestExe -lpsapi
    if ($LASTEXITCODE -ne 0) { throw "Failed to compile test_engine.exe" }

    Write-Host "Running C++ unit tests..." -ForegroundColor Cyan
    & $TestExe
    if ($LASTEXITCODE -ne 0) { throw "C++ unit tests failed" }
} else {
    throw "Neither cmake nor g++ was found in PATH."
}
Write-Host "RouteX C++ engine build & tests succeeded!" -ForegroundColor Green
