#pragma once
#include "../../third_party/nlohmann/json.hpp"
#include "Types.hpp"

namespace xray {
using json = nlohmann::json;

inline RepoData parseRepo(const json& j) {
    RepoData d;
    if (j.contains("repo")) {
        const auto& r = j["repo"];
        d.owner     = r.value("owner", "");
        d.name      = r.value("name", "");
        d.branch    = r.value("branch", "");
        d.truncated = r.value("truncated", false);
    }
    if (j.contains("files"))
        for (const auto& f : j["files"])
            d.files.push_back({ f.value("path", ""), f.value("size", 0LL) });
    if (j.contains("languages"))
        for (auto it = j["languages"].begin(); it != j["languages"].end(); ++it)
            d.languages[it.key()] = it.value().get<long long>();
    if (j.contains("community")) {
        d.hasReadme  = j["community"].value("readme", false);
        d.hasLicense = j["community"].value("license", false);
    }
    if (j.contains("contents"))
        for (auto it = j["contents"].begin(); it != j["contents"].end(); ++it)
            d.contents[it.key()] = it.value().get<std::string>();
    if (j.contains("config") && j["config"].contains("rules"))
        for (const auto& r : j["config"]["rules"])
            d.rules.push_back({ r.value("id", ""), r.value("weight", 0), r.value("enabled", true) });
    return d;
}

inline json toJson(const std::vector<Finding>& findings, int score) {
    json out;
    out["score"] = score;
    out["findings"] = json::array();
    for (const auto& f : findings) {
        json o;
        o["id"] = f.id;
        o["severity"] = toString(f.severity);
        o["path"] = f.path;
        if (f.line > 0) o["line"] = f.line;
        o["message"] = f.message;
        o["fix"] = f.fix;
        out["findings"].push_back(o);
    }
    return out;
}

} 