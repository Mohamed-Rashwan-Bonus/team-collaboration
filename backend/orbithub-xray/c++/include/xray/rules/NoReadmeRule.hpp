#pragma once

#include "../Rule.hpp"

namespace xray {

class NoReadmeRule : public Rule {
public:

    explicit NoReadmeRule(int weight)
        : Rule("no-readme", weight, Severity::High) {}

    std::vector<Finding> evaluate(
        const RepoData& repo
    ) const override {

        if (repo.hasReadme)
            return {};

        return {
            makeFinding(
                "README.md",
                "README.md file is missing.",
                "Add a README.md file explaining the project and how to use it."
            )
        };
    }
};

}