#pragma once

#include "../PathUtils.hpp"
#include "../Rule.hpp"

namespace xray {

class EnvCommitRule : public Rule {
public:

    explicit EnvCommitRule(int weight)
        : Rule("env-commit", weight, Severity::Critical) {}

    std::vector<Finding> evaluate(const RepoData& repo) const override {

        std::vector<Finding> out;

        for (const auto& f : repo.files) {

            if (isEnvFile(baseName(f.path))) {

                out.push_back(makeFinding(
                    f.path,
                    "Environment file (.env) committed to the repository. It may contain secrets.",
                    "Remove it from the repository, add it to .gitignore, and revoke any exposed credentials because they remain in Git history."
                ));

            }
        }

        return out;
    }

private:

    static bool isEnvFile(const std::string& name) {

        if (name == ".env")
            return true;

        if (!startsWith(name, ".env."))
            return false;

        return !(endsWith(name, ".example") ||
                 endsWith(name, ".sample") ||
                 endsWith(name, ".template") ||
                 endsWith(name, ".dist"));
    }
};

}