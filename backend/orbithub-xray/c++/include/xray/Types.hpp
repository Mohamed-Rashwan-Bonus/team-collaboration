#pragma once
#include <map>
#include <string>
#include <vector>

namespace xray {

enum class Severity { Low = 0, Medium = 1, High = 2, Critical = 3 };

inline const char* toString(Severity s) {
    switch (s) {
        case Severity::Low:      return "low";
        case Severity::Medium:   return "medium";
        case Severity::High:     return "high";
        case Severity::Critical: return "critical";
    }
    return "low";
}

struct FileEntry   { std::string path; long long size = 0; };
struct RuleConfig  { std::string id; int weight = 0; bool enabled = true; };

struct RepoData {
    std::string owner, name, branch;
    bool truncated = false;
    std::vector<FileEntry> files;
    std::map<std::string, long long> languages;
    bool hasReadme = false, hasLicense = false;
    std::map<std::string, std::string> contents;   
    std::vector<RuleConfig> rules;
};

struct Finding {
    std::string id;
    Severity severity = Severity::Low;
    std::string path;
    int line = 0;             
    std::string message;
    std::string fix;
    int weight = 0;            
};

} 