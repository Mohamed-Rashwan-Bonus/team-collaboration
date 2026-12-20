#pragma once
#include <functional>
#include <map>
#include <memory>
#include "Rule.hpp"
#include "rules/BigFileRule.hpp"
#include "rules/EnvCommitRule.hpp"
#include "rules/JunkFilesRule.hpp"
#include "rules/NoLicenseRule.hpp"
#include "rules/NoReadmeRule.hpp"

namespace xray {

class RuleFactory {
public:
    using Creator = std::function<std::unique_ptr<Rule>(int weight)>;

    RuleFactory() {
        registerRule("no-readme",  15, [](int w) { return std::make_unique<NoReadmeRule>(w); });
        registerRule("no-license", 10, [](int w) { return std::make_unique<NoLicenseRule>(w); });
        registerRule("big-file",   10, [](int w) { return std::make_unique<BigFileRule>(w); });
        registerRule("junk-files",  5, [](int w) { return std::make_unique<JunkFilesRule>(w); });
        registerRule("env-commit", 30, [](int w) { return std::make_unique<EnvCommitRule>(w); });
            
    }

    void registerRule(const std::string& id, int defaultWeight, Creator c) {
        creators_[id] = Entry{defaultWeight, std::move(c)};
    }

    
    std::vector<std::unique_ptr<Rule>> createAll(const std::vector<RuleConfig>& cfg) const {
        std::vector<std::unique_ptr<Rule>> out;
        if (cfg.empty()) {
            for (const auto& [id, e] : creators_) out.push_back(e.create(e.defaultWeight));
            return out;
        }
        for (const auto& c : cfg) {
            if (!c.enabled) continue;
            auto it = creators_.find(c.id);
            if (it == creators_.end()) continue;        
            int w = c.weight > 0 ? c.weight : it->second.defaultWeight;
            out.push_back(it->second.create(w));
        }
        return out;
    }

private:
    struct Entry { int defaultWeight = 0; Creator create; };
    std::map<std::string, Entry> creators_;
};

} 
