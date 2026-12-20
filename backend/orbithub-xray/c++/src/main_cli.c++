#include <fstream>
#include <iostream>
#include <sstream>
#include "xray/Analyzer.hpp"

int main(int argc, char** argv) {
    if (argc < 2) { std::cerr << "usage: xray_cli input.json\n"; return 1; }
    std::ifstream in(argv[1]);
    std::stringstream ss; ss << in.rdbuf();
    std::cout << xray::analyze(ss.str()) << "\n";
}