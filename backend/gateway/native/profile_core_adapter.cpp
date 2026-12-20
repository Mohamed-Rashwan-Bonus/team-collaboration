// Gateway glue for orbithub-profile-core.
// Uses the team's checklist headers as-is (OrbitHub/*.h) and exposes their result as JSON.
// Input is a small tab-separated protocol on stdin so it stays dependency-free:
//   username\n avatarUrl\n bio\n location\n repoCount\n pinned\tname\tdescription\ttopics(comma)\n ...
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

#include "avatar_item.h"
#include "bio_item.h"
#include "pinned_repos_item.h"
#include "profile_checklist.h"
#include "topics_item.h"

namespace {

std::string clean(std::string value) {
    for (char& c : value) {
        if (c == '\t' || c == '\n' || c == '\r') c = ' ';
    }
    return value;
}

std::vector<std::string> split(const std::string& value, char sep) {
    std::vector<std::string> out;
    std::string current;
    std::stringstream stream(value);
    while (std::getline(stream, current, sep)) out.push_back(current);
    return out;
}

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

void readLine(std::string& target) {
    std::getline(std::cin, target);
    if (!target.empty() && target.back() == '\r') target.pop_back();
}

}  // namespace

int main() {
    std::ios::sync_with_stdio(false);

    ProfileData profile;
    readLine(profile.username);
    readLine(profile.avatarUrl);
    readLine(profile.bio);
    readLine(profile.location);

    std::string countLine;
    readLine(countLine);
    int repoCount = 0;
    try { repoCount = std::stoi(countLine); } catch (...) { repoCount = 0; }

    for (int i = 0; i < repoCount; ++i) {
        std::string line;
        readLine(line);
        auto fields = split(line, '\t');
        if (fields.size() < 4) fields.resize(4);
        Repo repo;
        repo.isPinned = fields[0] == "1";
        repo.name = fields[1];
        repo.description = fields[2];
        for (const auto& topic : split(fields[3], ',')) {
            if (!topic.empty()) repo.topics.push_back(topic);
        }
        profile.repos.push_back(repo);
    }

    ProfileChecklist checklist;
    checklist.addItem(new BioItem());
    checklist.addItem(new AvatarItem());
    checklist.addItem(new PinnedReposItem());
    checklist.addItem(new TopicsItem());

    // Capture the checklist's own text output while letting the team's code run unchanged.
    std::ostringstream captured;
    std::streambuf* previous = std::cout.rdbuf(captured.rdbuf());
    checklist.run(profile);
    std::cout.rdbuf(previous);

    // The team's items expose check(), name, suggestion and priority publicly.
    AvatarItem avatar;
    BioItem bio;
    PinnedReposItem pinned;
    TopicsItem topics;
    ChecklistItem* ordered[] = {&bio, &avatar, &pinned, &topics};
    int passed = 0;
    for (ChecklistItem* item : ordered) {
        if (item->check(profile)) ++passed;
    }
    int total = 4;

    std::cout << "{";
    std::cout << "\"score\":" << passed << ",";
    std::cout << "\"total\":" << total << ",";
    std::cout << "\"percent\":" << (total > 0 ? passed * 100 / total : 0) << ",";
    std::cout << "\"summary\":" << quote(clean(captured.str())) << ",";
    std::cout << "\"items\":[";
    for (int i = 0; i < 4; ++i) {
        ChecklistItem* item = ordered[i];
        if (i) std::cout << ",";
        std::cout << "{";
        std::cout << "\"name\":" << quote(item->getName()) << ",";
        std::cout << "\"passed\":" << (item->check(profile) ? "true" : "false") << ",";
        std::cout << "\"priority\":" << item->getPriority() << ",";
        std::cout << "\"suggestion\":" << quote(item->getSuggestion());
        std::cout << "}";
    }
    std::cout << "]}" << std::endl;
    return 0;
}
