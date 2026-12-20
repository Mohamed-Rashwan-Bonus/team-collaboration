
#include <gtest/gtest.h>
#include "Security/SecretScanner.h"

#include <filesystem>
#include <fstream>
#include <string>

namespace fs = std::filesystem;

class SecretScannerTest : public ::testing::Test {
protected:
    SecretScanner scanner;
    fs::path testDir;

    void SetUp() override {
        testDir = fs::temp_directory_path() / "OrbitHubTests";
        fs::remove_all(testDir);
        fs::create_directories(testDir);
    }

    void TearDown() override {
        fs::remove_all(testDir);
    }

    void createFile(
        const std::string& name,
        const std::string& content
    ) {
        std::ofstream file(testDir / name);
        file << content;
    }
};

TEST_F(SecretScannerTest, DetectsApiKey) {
    createFile("api.txt", "api_key = \"DEMO_KEY_123456789\"\n");
    auto findings = scanner.scan((testDir / "api.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "api_key");
}

TEST_F(SecretScannerTest, DetectsPassword) {
    createFile("password.txt", "password = \"PASS123456789\"\n");
    auto findings = scanner.scan((testDir / "password.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "password");
}

TEST_F(SecretScannerTest, DetectsToken) {
    createFile("token.txt", "token = \"TOKEN123456789\"\n");
    auto findings = scanner.scan((testDir / "token.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "token");
}

TEST_F(SecretScannerTest, DetectsSecret) {
    createFile("secret.txt", "secret = \"MY_SECRET_123456\"\n");
    auto findings = scanner.scan((testDir / "secret.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "secret");
}

TEST_F(SecretScannerTest, IgnoresOrdinaryText) {
    createFile("normal.txt", "name = \"hello world\"\n");
    auto findings = scanner.scan((testDir / "normal.txt").string());

    EXPECT_TRUE(findings.empty());
}

TEST_F(SecretScannerTest, MasksSecretValue) {
    createFile("mask.txt", "api_key = \"DEMO_KEY_123456789\"\n");
    auto findings = scanner.scan((testDir / "mask.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].maskedValue, "DEMO**************");
}

TEST_F(SecretScannerTest, ScansDirectory) {
    createFile("first.txt", "password = \"PASS123456789\"\n");
    createFile("second.txt", "token = \"TOKEN123456789\"\n");

    auto findings = scanner.scan(testDir.string());

    EXPECT_EQ(findings.size(), 2);
}

TEST_F(SecretScannerTest, HandlesMissingFile) {
    auto findings = scanner.scan(
        (testDir / "missing.txt").string()
    );

    EXPECT_TRUE(findings.empty());
}

TEST_F(SecretScannerTest, HandlesEmptyFile) {
    createFile("empty.txt", "");
    auto findings = scanner.scan((testDir / "empty.txt").string());

    EXPECT_TRUE(findings.empty());
}

TEST_F(SecretScannerTest, DetectsAWSAccessKey) {
    createFile(
        "aws.txt",
        "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE\n"
    );

    auto findings = scanner.scan((testDir / "aws.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "AWS Access Key");
}

TEST_F(SecretScannerTest, DetectsGitHubToken) {
    createFile(
        "github.txt",
        "ghp_abcdefghijklmnopqrstuvwxyz123456\n"
    );

    auto findings = scanner.scan((testDir / "github.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "GitHub Token");
}

TEST_F(SecretScannerTest, DetectsPrivateKeyHeader) {
    createFile(
        "private.txt",
        "-----BEGIN RSA PRIVATE KEY-----\n"
    );

    auto findings = scanner.scan((testDir / "private.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_EQ(findings[0].secretType, "Private Key");
}

TEST_F(SecretScannerTest, ProvidesRevokeWarning) {
    createFile(
        "revoke.txt",
        "api_key = \"DEMO_KEY_123456789\"\n"
    );

    auto findings = scanner.scan((testDir / "revoke.txt").string());

    ASSERT_EQ(findings.size(), 1);
    EXPECT_TRUE(findings[0].requiresRevocation);
    EXPECT_FALSE(findings[0].warning.empty());
}

