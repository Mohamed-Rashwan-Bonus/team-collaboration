cmake_minimum_required(VERSION 3.20)

project(OrbitHub LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

enable_testing()

find_package(GTest REQUIRED)

add_library(SecretScanner
    src/SecretScanner.cpp
    src/EntropyAnalyzer.cpp
)

target_include_directories(SecretScanner PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/include
)

add_executable(OrbitHub
    src/main.cpp
)

target_link_libraries(OrbitHub PRIVATE
    SecretScanner
)

add_executable(SecretScannerTests
    tests/SecretScannerTest.cpp
)

target_link_libraries(SecretScannerTests PRIVATE
    SecretScanner
    GTest::gtest_main
)

add_executable(EntropyAnalyzerTests
    tests/EntropyAnalyzerTest.cpp
)

target_link_libraries(EntropyAnalyzerTests PRIVATE
    SecretScanner
    GTest::gtest_main
)

include(GoogleTest)

gtest_discover_tests(SecretScannerTests)
gtest_discover_tests(EntropyAnalyzerTests)
