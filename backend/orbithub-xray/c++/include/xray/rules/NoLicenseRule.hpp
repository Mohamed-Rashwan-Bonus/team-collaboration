#pragma once

#include "../Rule.hpp"

namespace xray {

class NoLicenseRule : public Rule {
public:

    explicit NoLicenseRule(int weight)
        : Rule("no-license", weight, Severity::Medium) {}

    std::vector<Finding> evaluate(
        const RepoData& repo
    ) const override {

        if (repo.hasLicense)
            return {};

        return {
            makeFinding(
                "LICENSE",
                "LICENSE file is missing.",
                "Add a suitable license (e.g., MIT) so people know how they can use your code."
            )
        };
    }
};

}