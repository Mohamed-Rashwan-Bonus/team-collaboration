#include <iostream>
#include "Security/SecretScanner.h"

int main() {
    SecretScanner scanner;

    auto findings = scanner.scan("test_folder");

    if (findings.empty()) {
        std::cout << "No secrets found." << std::endl;
    } else {
        std::cout << "Secrets found: "
                  << findings.size() << std::endl;

        for (const auto& finding : findings) {
            std::cout << "File: " << finding.fileName << std::endl;
            std::cout << "Line: " << finding.lineNumber << std::endl;
            std::cout << "Type: " << finding.secretType << std::endl;
            std::cout << "Masked Value: " << finding.maskedValue << std::endl;
        }
    }

    return 0;
}
