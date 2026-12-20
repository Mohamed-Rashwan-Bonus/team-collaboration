#pragma once
#include "Models.hpp"
#include <algorithm>
#include <cmath>
#include <memory>
#include <sstream>
#include <iomanip>

class RecencyWeighter {
public:
    static double getWeight(const std::string& pushedAt, int currentYear = 2026) {
        if (pushedAt.size() < 4) return 1.0;
        int repoYear = std::stoi(pushedAt.substr(0, 4));
        if ((currentYear - repoYear) >= 2) {
            return 0.5;
        }
        return 1.0;
    }
};

class LanguageStats {
private:
    std::map<std::string, double> weightedBytes;
    double totalBytes = 0.0;

public:
    void compute(const std::vector<RepoData>& repos) {
        weightedBytes.clear();
        totalBytes = 0.0;

        for (const auto& repo : repos) {
            if (repo.isFork) continue;
            double weight = RecencyWeighter::getWeight(repo.pushedAt);

            for (const auto& [lang, bytes] : repo.languages) {
                double wBytes = bytes * weight;
                weightedBytes[lang] += wBytes;
                totalBytes += wBytes;
            }
        }
    }

    std::map<std::string, double> getPercentages() const {
        std::map<std::string, double> percentages;
        if (totalBytes <= 0.0) return percentages;

        for (const auto& [lang, bytes] : weightedBytes) {
            percentages[lang] = (bytes / totalBytes) * 100.0;
        }
        return percentages;
    }

    double getTotalBytes() const { return totalBytes; }
};

class DependencyAnalyzer {
private:
    std::vector<std::string> allDeps;

public:
    void collect(const std::vector<RepoData>& repos) {
        allDeps.clear();
        for (const auto& repo : repos) {
            if (repo.isFork) continue;
            for (const auto& dep : repo.dependencies) {
                std::string lower = dep;
                std::transform(lower.begin(), lower.end(), lower.begin(), ::tolower);
                allDeps.push_back(lower);
            }
        }
    }

    std::vector<std::string> findMatches(const std::vector<std::string>& keywords) const {
        std::vector<std::string> matched;
        for (const auto& kw : keywords) {
            for (const auto& dep : allDeps) {
                if (dep.find(kw) != std::string::npos) {
                    if (std::find(matched.begin(), matched.end(), dep) == matched.end()) {
                        matched.push_back(dep);
                    }
                }
            }
        }
        return matched;
    }
};

class Specialization {
public:
    virtual ~Specialization() = default;
    virtual std::string getName() const = 0;
    virtual std::vector<std::string> getTargetLanguages() const = 0;
    virtual std::vector<std::string> getTargetDependencies() const = 0;

    virtual SpecResult evaluate(const std::map<std::string, double>& langPercents,
                                const DependencyAnalyzer& depAnalyzer) const {
        double langScore = 0.0;
        std::vector<std::string> foundLangs;

        for (const auto& lang : getTargetLanguages()) {
            auto it = langPercents.find(lang);
            if (it != langPercents.end() && it->second > 0.0) {
                langScore += it->second;
                foundLangs.push_back(lang);
            }
        }

        auto matchedDeps = depAnalyzer.findMatches(getTargetDependencies());
        double depBonus = std::min(15.0, matchedDeps.size() * 5.0);
        double rawScore = langScore + depBonus;

        std::ostringstream reason;
        if (langScore > 0.0 || !matchedDeps.empty()) {
            reason << std::fixed << std::setprecision(1) << langScore << "% of weighted code in ";
            if (!foundLangs.empty()) {
                for (size_t i = 0; i < foundLangs.size(); ++i) {
                    reason << foundLangs[i] << (i + 1 < foundLangs.size() ? "/" : "");
                }
            } else {
                reason << "related languages";
            }
            if (!matchedDeps.empty()) {
                reason << " with dependencies (";
                for (size_t i = 0; i < matchedDeps.size(); ++i) {
                    reason << matchedDeps[i] << (i + 1 < matchedDeps.size() ? ", " : "");
                }
                reason << ")";
            }
        } else {
            reason << "No significant " << getName() << " languages or dependencies detected";
        }

        return { getName(), rawScore, reason.str() };
    }
};

class FrontendSpec : public Specialization {
public:
    std::string getName() const override { return "Frontend"; }
    std::vector<std::string> getTargetLanguages() const override {
        return {"JavaScript", "TypeScript", "HTML", "CSS", "Vue", "Svelte"};
    }
    std::vector<std::string> getTargetDependencies() const override {
        return {"react", "next", "vue", "angular", "tailwind", "vite", "svelte"};
    }
};

class DataAISpec : public Specialization {
public:
    std::string getName() const override { return "Data / AI"; }
    std::vector<std::string> getTargetLanguages() const override {
        return {"Python", "Jupyter Notebook", "R", "Julia"};
    }
    std::vector<std::string> getTargetDependencies() const override {
        return {"torch", "tensorflow", "pandas", "numpy", "scikit-learn", "keras", "transformers"};
    }
};

class MobileBackendSpec : public Specialization {
public:
    std::string getName() const override { return "Mobile / Backend"; }
    std::vector<std::string> getTargetLanguages() const override {
        return {"Java", "Kotlin", "Swift", "Dart", "Go", "PHP", "C#", "Ruby"};
    }
    std::vector<std::string> getTargetDependencies() const override {
        return {"express", "nestjs", "django", "flask", "fastapi", "spring", "flutter", "prisma", "drizzle"};
    }
};

class SystemsSpec : public Specialization {
public:
    std::string getName() const override { return "Systems"; }
    std::vector<std::string> getTargetLanguages() const override {
        return {"C", "C++", "Rust", "Assembly", "Zig"};
    }
    std::vector<std::string> getTargetDependencies() const override {
        return {"cmake", "llvm", "boost", "tokio", "wasm"};
    }
};

class ConfidenceCalculator {
public:
    static int calculate(double topPercentage, size_t repoCount, double totalBytes, bool hasDeps) {
        double score = topPercentage * 0.6;
        if (repoCount >= 5) score += 15.0;
        else if (repoCount >= 2) score += 8.0;

        if (totalBytes > 50000) score += 15.0;
        else if (totalBytes > 10000) score += 8.0;

        if (hasDeps) score += 10.0;

        return std::min(100, static_cast<int>(std::round(score)));
    }
};

class IdentityClassifier {
private:
    std::vector<std::unique_ptr<Specialization>> specs;

public:
    IdentityClassifier() {
        specs.push_back(std::make_unique<FrontendSpec>());
        specs.push_back(std::make_unique<DataAISpec>());
        specs.push_back(std::make_unique<MobileBackendSpec>());
        specs.push_back(std::make_unique<SystemsSpec>());
    }

    std::vector<SpecResult> classify(const std::map<std::string, double>& langPercents,
                                     const DependencyAnalyzer& depAnalyzer) const {
        std::vector<SpecResult> results;
        double sumScores = 0.0;

        for (const auto& spec : specs) {
            SpecResult res = spec->evaluate(langPercents, depAnalyzer);
            results.push_back(res);
            sumScores += res.percentage;
        }

        if (sumScores > 0.0) {
            for (auto& res : results) {
                res.percentage = std::round((res.percentage / sumScores) * 1000.0) / 10.0;
            }
        }

        std::sort(results.begin(), results.end(), [](const SpecResult& a, const SpecResult& b) {
            return a.percentage > b.percentage;
        });

        return results;
    }
};

class ChecklistItem {
public:
    virtual ~ChecklistItem() = default;
    virtual ChecklistItemResult check(const ProfileData& profile) const = 0;
};

class AvatarItem : public ChecklistItem {
public:
    ChecklistItemResult check(const ProfileData& profile) const override {
        return {
            "Avatar",
            profile.hasAvatar,
            profile.hasAvatar ? "Profile picture is set." : "Upload a clear profile picture to build trust."
        };
    }
};

class BioItem : public ChecklistItem {
public:
    ChecklistItemResult check(const ProfileData& profile) const override {
        bool ok = !profile.bio.empty() && profile.bio.length() >= 10;
        return {
            "Bio",
            ok,
            ok ? "Bio looks informative." : "Add a short bio describing your tech stack and interests."
        };
    }
};

class PinnedReposItem : public ChecklistItem {
public:
    ChecklistItemResult check(const ProfileData& profile) const override {
        bool ok = profile.pinnedReposCount >= 4;
        return {
            "PinnedRepos",
            ok,
            ok ? "Great selection of pinned repositories." : "Pin at least 4 repositories to showcase your best work."
        };
    }
};

class TopicsItem : public ChecklistItem {
public:
    ChecklistItemResult check(const ProfileData& profile) const override {
        return {
            "Topics",
            profile.hasTopics,
            profile.hasTopics ? "Repositories use descriptive topics." : "Add relevant topics/tags to your repositories."
        };
    }
};

class ProfileChecklist {
private:
    std::vector<std::unique_ptr<ChecklistItem>> items;

public:
    ProfileChecklist() {
        items.push_back(std::make_unique<AvatarItem>());
        items.push_back(std::make_unique<BioItem>());
        items.push_back(std::make_unique<PinnedReposItem>());
        items.push_back(std::make_unique<TopicsItem>());
    }

    std::vector<ChecklistItemResult> evaluate(const ProfileData& profile) const {
        std::vector<ChecklistItemResult> results;
        for (const auto& item : items) {
            results.push_back(item->check(profile));
        }
        return results;
    }
};
