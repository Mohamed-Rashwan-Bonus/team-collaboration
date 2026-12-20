#ifndef ENTROPY_ANALYZER_H
#define ENTROPY_ANALYZER_H

#include <string>

class EntropyAnalyzer {
public:
    double calculateEntropy(const std::string& text) const;

    bool isHighEntropy(
        const std::string& text,
        double threshold = 4.0
    ) const;
};

#endif
