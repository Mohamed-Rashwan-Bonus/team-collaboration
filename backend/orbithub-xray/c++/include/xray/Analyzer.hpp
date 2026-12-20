#pragma once
#include <string>
#include "JsonIO.hpp"
#include "RuleEngine.hpp"
#include "RuleFactory.hpp"
#include "ScoreCalculator.hpp"

namespace xray {

inline std::string analyze(const std::string& jsonIn) {
    try {
        RepoData repo = parseRepo(json::parse(jsonIn));
        RuleFactory factory;
        RuleEngine engine(factory.createAll(repo.rules));
        auto findings = engine.run(repo);
        int score = ScoreCalculator::calculate(findings);
        return toJson(findings, score).dump();
    } catch (const std::exception& e) {
        json err;
        err["error"] = std::string("invalid input: ") + e.what();
        return err.dump();
    }
}

} 