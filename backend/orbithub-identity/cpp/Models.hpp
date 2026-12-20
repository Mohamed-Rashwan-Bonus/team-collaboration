#pragma once
#include <string>
#include <vector>
#include <map>

struct RepoData {
    std::string name;
    bool isFork = false;
    std::string pushedAt;
    std::map<std::string, double> languages;
    std::vector<std::string> dependencies;
};

struct ProfileData {
    bool hasAvatar = false;
    std::string bio;
    int pinnedReposCount = 0;
    bool hasTopics = false;
};

struct AnalysisInput {
    std::string username;
    ProfileData profile;
    std::vector<RepoData> repositories;
};

struct SpecResult {
    std::string name;
    double percentage;
    std::string reason;
};

struct ChecklistItemResult {
    std::string item;
    bool passed;
    std::string suggestion;
};
