
#ifndef SECRET_SCANNER_H
#define SECRET_SCANNER_H

#include <string>
#include <vector>

struct SecretRule {
    std::string secretType;
    std::string regexPattern;
    bool requiresRevocation;
};

struct SecretFinding {
    std::string fileName;
    int lineNumber;
    std::string secretType;
    std::string maskedValue;
    bool requiresRevocation = false;
    std::string warning;
};

class SecretScanner {
public:
    std::vector<SecretFinding> scan(
        const std::string& filePath
    );

    std::vector<SecretRule> getRules() const;
};

#endif

