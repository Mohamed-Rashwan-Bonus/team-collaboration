#include <cassert>
#include <iostream>
#include "xray/Analyzer.hpp"

using xray::json;

static json run(const std::string& in) { return json::parse(xray::analyze(in)); }

int main() {
       auto clean = run(R"({"files":[{"path":"src/a.ts","size":100}],
        "community":{"readme":true,"license":true}})");
    assert(clean["score"] == 100 && clean["findings"].empty());
    
    auto bad = run(R"({"files":[
        {"path":".env","size":50},
        {"path":"assets/video.mp4","size":3000000},
        {"path":"node_modules/x/index.js","size":10},
        {"path":"node_modules/y/index.js","size":10},
        {"path":".DS_Store","size":10}],
        "community":{"readme":false,"license":false}})");
    assert(bad["score"] == 30);
    assert(bad["findings"].size() == 6);
    assert(bad["findings"][0]["id"] == "env-commit");         
    assert(bad["findings"][0]["severity"] == "critical");

        auto ex = run(R"({"files":[{"path":".env.example","size":5}],
        "community":{"readme":true,"license":true}})");
    assert(ex["findings"].empty());

       auto off = run(R"({"files":[],"community":{"readme":false,"license":true},
        "config":{"rules":[{"id":"no-readme","weight":15,"enabled":false}]}})");
    assert(off["findings"].empty() && off["score"] == 100);

       auto w = run(R"({"files":[],"community":{"readme":false,"license":true},
        "config":{"rules":[{"id":"no-readme","weight":40,"enabled":true}]}})");
    assert(w["score"] == 60);

        assert(run("not json").contains("error"));

    std::cout << "ALL TESTS PASSED\n";
}