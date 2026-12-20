#pragma once
#include <algorithm>
#include <set>
#include "Types.hpp"

namespace xray {

class ScoreCalculator {
public:
        static int calculate(const std::vector<Finding>& findings) {
        std::set<std::string> counted;
        int score = 100;
        for (const auto& f : findings)
            if (counted.insert(f.id).second) score -= f.weight;
        return std::max(0, score);
    }
};

} // namespace xray