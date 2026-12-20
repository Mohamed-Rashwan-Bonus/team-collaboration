#pragma once

#include <set>
#include "../PathUtils.hpp"
#include "../Rule.hpp"

namespace xray {

class JunkFilesRule : public Rule {
public:

    explicit JunkFilesRule(int weight)
        : Rule("junk-files", weight, Severity::Low) {}

    std::vector<Finding> evaluate(const RepoData& repo) const override {

        static const std::vector<std::string> junkDirs = {
            "node_modules", "pycache", ".idea"
        };

        static const std::vector<std::string> junkNames = {
            ".DS_Store", "Thumbs.db", "desktop.ini"
        };

        static const std::vector<std::string> junkExts = {
            ".log", ".tmp", ".swp", ".pyc"
        };

        std::vector<Finding> out;
        std::set<std::string> reportedDirs;

        for (const auto& f : repo.files) {

            bool junkDirFound = false;

            for (const auto& d : junkDirs) {

                std::string prefix = dirPrefix(f.path, d);

                if (!prefix.empty()) {

                    junkDirFound = true;

                    if (reportedDirs.insert(prefix).second) {
                        out.push_back(makeFinding(
                            prefix,
                            "Unnecessary directory found in the repository.",
                            "Remove it from Git and add it to .gitignore."
                        ));
                    }

                    break;
                }
            }

            if (junkDirFound)
                continue;

            std::string name = baseName(f.path);
            bool junk = false;

            for (const auto& n : junkNames)
                if (name == n)
                    junk = true;

            for (const auto& e : junkExts)
                if (endsWith(name, e))
                    junk = true;

            if (junk) {
                out.push_back(makeFinding(
                    f.path,
                    "Temporary or system-generated file found.",
                    "Remove it using git rm and add it to .gitignore. Adding it to .gitignore alone does not remove it from the repository."
                ));
            }
        }

        return out;
    }
};

}