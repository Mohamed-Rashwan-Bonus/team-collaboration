#include "json.hpp"
#include "IdentityEngine.hpp"
#include <iostream>
#include <fstream>

using json = nlohmann::json;

std::string analyze(const std::string& jsonIn) {
    json j = json::parse(jsonIn);

    AnalysisInput input;
    input.username = j.value("username", "");

    if (j.contains("profile")) {
        auto& p = j["profile"];
        input.profile.hasAvatar = p.value("hasAvatar", false);
        input.profile.bio = p.value("bio", "");
        input.profile.pinnedReposCount = p.value("pinnedReposCount", 0);
        input.profile.hasTopics = p.value("hasTopics", false);
    }

    bool hasAnyDeps = false;
    if (j.contains("repositories") && j["repositories"].is_array()) {
        for (const auto& r : j["repositories"]) {
            RepoData repo;
            repo.name = r.value("name", "");
            repo.isFork = r.value("isFork", false);
            repo.pushedAt = r.value("pushedAt", "");

            if (r.contains("languages") && r["languages"].is_object()) {
                for (auto& [lang, bytes] : r["languages"].items()) {
                    repo.languages[lang] = bytes.get<double>();
                }
            }

            if (r.contains("dependencies") && r["dependencies"].is_array()) {
                for (const auto& dep : r["dependencies"]) {
                    repo.dependencies.push_back(dep.get<std::string>());
                    hasAnyDeps = true;
                }
            }
            input.repositories.push_back(repo);
        }
    }

    LanguageStats langStats;
    langStats.compute(input.repositories);
    auto percentages = langStats.getPercentages();

    DependencyAnalyzer depAnalyzer;
    depAnalyzer.collect(input.repositories);

    IdentityClassifier classifier;
    auto specResults = classifier.classify(percentages, depAnalyzer);

    std::string topSpec = specResults.empty() ? "Unknown" : specResults[0].name;
    double topPct = specResults.empty() ? 0.0 : specResults[0].percentage;
    int confidence = ConfidenceCalculator::calculate(
        topPct, input.repositories.size(), langStats.getTotalBytes(), hasAnyDeps
    );

    ProfileChecklist checklist;
    auto checklistResults = checklist.evaluate(input.profile);

    json out;
    out["specializations"] = json::array();
    for (const auto& s : specResults) {
        out["specializations"].push_back({
            {"name", s.name},
            {"percentage", s.percentage},
            {"reason", s.reason}
        });
    }

    out["topSpecialization"] = topSpec;
    out["confidenceScore"] = confidence;

    out["profileChecklist"] = json::array();
    for (const auto& c : checklistResults) {
        out["profileChecklist"].push_back({
            {"item", c.item},
            {"passed", c.passed},
            {"suggestion", c.suggestion}
        });
    }

    return out.dump(2);
}

int main() {
    std::ifstream file("schemas/input.schema.json");
    if (!file.is_open()) {
        std::cerr << "Could not open schemas/input.schema.json\n";
        return 1;
    }
    std::string inputStr((std::istreambuf_iterator<char>(file)), std::istreambuf_iterator<char>());
    std::cout << analyze(inputStr) << std::endl;
    return 0;
}
