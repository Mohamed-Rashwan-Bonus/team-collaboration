// Gateway glue for orbithub-secret-scanner.
// Usage: secret-scanner-adapter <file-or-folder>
// Uses the team's SecretScanner (and reports the rules it loaded) and prints JSON.
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

#include "Security/EntropyAnalyzer.h"
#include "Security/SecretScanner.h"

namespace {

std::string quote(const std::string& value) {
    std::string out = "\"";
    for (unsigned char c : value) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    static const char* hex = "0123456789abcdef";
                    out += "\\u00";
                    out += hex[(c >> 4) & 0xF];
                    out += hex[c & 0xF];
                } else {
                    out += static_cast<char>(c);
                }
        }
    }
    out += "\"";
    return out;
}

}  // namespace

int main(int argc, char** argv) {
    if (argc < 2) {
        std::cerr << "Usage: secret-scanner-adapter <file-or-folder>\n";
        return 2;
    }

    SecretScanner scanner;
    const auto rules = scanner.getRules();
    const auto findings = scanner.scan(argv[1]);

    // Keep the entropy helper linked the same way the team's CMake target does.
    EntropyAnalyzer entropy;
    const bool entropyReady = entropy.calculateEntropy("") == 0.0;

    std::cout << "{";
    std::cout << "\"scanner\":\"orbithub-secret-scanner\",";
    std::cout << "\"rules\":" << rules.size() << ",";
    std::cout << "\"entropyAnalyzer\":" << (entropyReady ? "true" : "false") << ",";
    std::cout << "\"findings\":[";
    for (std::size_t i = 0; i < findings.size(); ++i) {
        const auto& finding = findings[i];
        if (i) std::cout << ",";
        std::cout << "{";
        std::cout << "\"file\":" << quote(finding.fileName) << ",";
        std::cout << "\"line\":" << finding.lineNumber << ",";
        std::cout << "\"type\":" << quote(finding.secretType) << ",";
        std::cout << "\"masked\":" << quote(finding.maskedValue) << ",";
        std::cout << "\"requiresRevocation\":" << (finding.requiresRevocation ? "true" : "false") << ",";
        std::cout << "\"warning\":" << quote(finding.warning);
        std::cout << "}";
    }
    std::cout << "]}" << std::endl;
    return 0;
}
