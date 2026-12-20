#pragma once
#include <algorithm>
#include <iterator>
#include <memory>
#include "Rule.hpp"

namespace xray {

class RuleEngine {
public:
    explicit RuleEngine(std::vector<std::unique_ptr<Rule>> rules)
        : rules_(std::move(rules)) {}

    std::vector<Finding> run(const RepoData& repo) const {
        std::vector<Finding> all;
        for (const auto& rule : rules_) {            
            auto found = rule->evaluate(repo);
            all.insert(all.end(),
                       std::make_move_iterator(found.begin()),
                       std::make_move_iterator(found.end()));
        }
        std::stable_sort(all.begin(), all.end(),
            [](const Finding& a, const Finding& b) { return a.severity > b.severity; });
        return all;
    }

private:
    std::vector<std::unique_ptr<Rule>> rules_;
};

} 