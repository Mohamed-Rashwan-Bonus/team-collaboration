#include "Security/SecretScanner.h"

#include <filesystem>
#include <fstream>
#include <regex>
#include <string>
#include <vector>
#include <system_error>

namespace fs = std::filesystem;

std::vector<SecretRule> SecretScanner::getRules() const {
    return {
        {
            "api_key",
            R"((api[_-]?key)\s*[:=]\s*["']?([A-Za-z0-9_./+=-]{8,}))",
            true
        },
        {
            "secret",
            R"((secret)\s*[:=]\s*["']?([A-Za-z0-9_./+=-]{8,}))",
            true
        },
        {
            "password",
            R"((password)\s*[:=]\s*["']?([A-Za-z0-9_./+=-]{8,}))",
            true
        },
        {
            "token",
            R"((token)\s*[:=]\s*["']?([A-Za-z0-9_./+=-]{8,}))",
            true
        },
        {
            "AWS Access Key",
            R"(\b(AKIA[0-9A-Z]{16})\b)",
            true
        },
        {
            "GitHub Token",
            R"(\b(ghp_[A-Za-z0-9]{20,255})\b)",
            true
        },
        {
            "Private Key",
            R"(-----BEGIN ([A-Z0-9 ]+ )?PRIVATE KEY-----)",
            true
        }
    };
}

std::vector<SecretFinding> SecretScanner::scan(
    const std::string& filePath
) {
    std::vector<SecretFinding> findings;

    const auto rules = getRules();

    auto maskValue = [](const std::string& value) {
        if (value.size() <= 4) {
            return value;
        }

        return value.substr(0, 4) +
               std::string(value.size() - 4, '*');
    };

    auto scanFile = [&](const fs::path& path) {
        std::ifstream file(path);

        if (!file.is_open()) {
            return;
        }

        std::string line;
        int lineNumber = 0;

        while (std::getline(file, line)) {
            ++lineNumber;

            for (const auto& rule : rules) {
                try {
                    const std::regex pattern(
                        rule.regexPattern,
                        std::regex_constants::icase
                    );

                    std::smatch match;

                    if (!std::regex_search(line, match, pattern)) {
                        continue;
                    }

                    SecretFinding finding;

                    finding.fileName = path.string();
                    finding.lineNumber = lineNumber;
                    finding.secretType = rule.secretType;
                    finding.requiresRevocation =
                        rule.requiresRevocation;

                    if (rule.secretType == "Private Key") {
                        finding.maskedValue =
                            "PRIVATE KEY HEADER DETECTED";
                    }
                    else {
                        std::string value;

                        if (rule.secretType == "api_key" ||
                            rule.secretType == "secret" ||
                            rule.secretType == "password" ||
                            rule.secretType == "token") {
                            value = match[2].str();
                        }
                        else {
                            value = match[1].str();
                        }

                        finding.maskedValue = maskValue(value);
                    }

                    if (finding.requiresRevocation) {
                        finding.warning =
                            "Warning: exposed credential detected. "
                            "Revoke and rotate it immediately.";
                    }

                    findings.push_back(finding);

                    // Avoid duplicate findings for the same line.
                    break;
                }
                catch (const std::regex_error&) {
                    continue;
                }
            }
        }
    };

    std::error_code error;

    if (!fs::exists(filePath, error) || error) {
        return findings;
    }

    if (fs::is_regular_file(filePath, error) && !error) {
        scanFile(fs::path(filePath));
    }
    else if (fs::is_directory(filePath, error) && !error) {
        fs::recursive_directory_iterator it(
            filePath,
            fs::directory_options::skip_permission_denied,
            error
        );

        fs::recursive_directory_iterator end;

        while (it != end) {
            if (error) {
                error.clear();
                it.increment(error);
                continue;
            }

            std::error_code fileError;

            if (it->is_regular_file(fileError) && !fileError) {
                scanFile(it->path());
            }

            it.increment(error);
        }
    }

    return findings;
}
