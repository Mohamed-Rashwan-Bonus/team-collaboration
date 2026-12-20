#pragma once

#include "../Rule.hpp"

namespace xray {

class BigFileRule : public Rule {
public:

    explicit BigFileRule(
        int weight,
        long long limitBytes = 1024LL * 1024
    )
        : Rule("big-file", weight, Severity::Medium),
          limit_(limitBytes) {}

    std::vector<Finding> evaluate(
        const RepoData& repo
    ) const override {

        std::vector<Finding> out;

        for (const auto& f : repo.files) {

            if (f.size > limit_) {

                out.push_back(makeFinding(
                    f.path,
                    "File is too large (" +
                    std::to_string(f.size / 1024) + " KB).",
                    "Use Git LFS or remove the file from the repository."
                ));

            }
        }

        return out;
    }

private:
    long long limit_;
};

}