#include "Security/EntropyAnalyzer.h"

#include <array>
#include <cmath>

double EntropyAnalyzer::calculateEntropy(const std::string& text) const {
    if (text.empty()) {
        return 0.0;
    }

    std::array<std::size_t, 256> counts{};

    for (unsigned char c : text) {
        ++counts[c];
    }

    double entropy = 0.0;

    for (std::size_t count : counts) {
        if (count > 0) {
            double probability =
                static_cast<double>(count) / text.size();

            entropy -= probability * std::log2(probability);
        }
    }

    return entropy;
}

bool EntropyAnalyzer::isHighEntropy(
    const std::string& text,
    double threshold
) const {
    return text.size() >= 8 &&
           calculateEntropy(text) >= threshold;
}
