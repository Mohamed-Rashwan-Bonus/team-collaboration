#pragma once
#include <string>
#include <utility>
#include <vector>
#include "Types.hpp"

namespace xray {

class Rule {
public:
    Rule(std::string id, int weight, Severity sev)
        : id_(std::move(id)), weight_(weight), severity_(sev) {}
    virtual ~Rule() = default;

    virtual std::vector<Finding> evaluate(const RepoData& repo) const = 0;

    const std::string& id() const { return id_; }
    int weight() const { return weight_; }
    Severity severity() const { return severity_; }

protected:
    Finding makeFinding(std::string path, std::string message,
                        std::string fix, int line = 0) const {
        Finding f;
        f.id = id_;
        f.severity = severity_;
        f.weight = weight_;
        f.path = std::move(path);
        f.line = line;
        f.message = std::move(message);
        f.fix = std::move(fix);
        return f;
    }

private:
    std::string id_;
    int weight_;
    Severity severity_;
};

} 