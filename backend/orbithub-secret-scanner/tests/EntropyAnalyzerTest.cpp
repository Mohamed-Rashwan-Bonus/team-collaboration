#include <gtest/gtest.h>
#include "Security/EntropyAnalyzer.h"

TEST(EntropyAnalyzerTest, EmptyString) {
    EntropyAnalyzer analyzer;
    EXPECT_DOUBLE_EQ(analyzer.calculateEntropy(""), 0.0);
}

TEST(EntropyAnalyzerTest, RepeatedCharacters) {
    EntropyAnalyzer analyzer;
    EXPECT_DOUBLE_EQ(analyzer.calculateEntropy("aaaaaaaa"), 0.0);
}

TEST(EntropyAnalyzerTest, HighEntropyString) {
    EntropyAnalyzer analyzer;
    EXPECT_GT(
        analyzer.calculateEntropy("aB3$xY9!pQ7@mN2#"),
        3.0
    );
}

TEST(EntropyAnalyzerTest, DetectsHighEntropy) {
    EntropyAnalyzer analyzer;
    EXPECT_TRUE(analyzer.isHighEntropy("aB3$xY9!pQ7@mN2#"));
}

TEST(EntropyAnalyzerTest, RejectsShortString) {
    EntropyAnalyzer analyzer;
    EXPECT_FALSE(analyzer.isHighEntropy("abc"));
}
