#pragma once
#include <string>
#include "profile_data.h"
using namespace std;

class ChecklistItem {
protected:
    string name;
    string suggestion;
    int priority;

public:
    ChecklistItem(string n, string s, int p) {
        name = n;
        suggestion = s;
        priority = p;
    }

    virtual bool check(ProfileData data) = 0;

    string getName() { return name; }
    string getSuggestion() { return suggestion; }
    int getPriority() { return priority; }

    virtual ~ChecklistItem() {}
};