#pragma once
#include <string>
#include <vector>
using namespace std;

struct Repo {
    string name;
    string description;
    vector<string> topics;
    bool isPinned;
};

struct ProfileData {
    string username;
    string bio;
    string avatarUrl;
    string location;
    vector<Repo> repos;
};