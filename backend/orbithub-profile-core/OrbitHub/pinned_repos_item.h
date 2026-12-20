#pragma once
#include "checklist_item.h"

class PinnedReposItem : public ChecklistItem {
public:
    PinnedReposItem() : ChecklistItem("Pinned Repos", "Pin at least 3 repositories", 3) {}

    bool check(ProfileData data) {
        int count = 0;
        for (int i = 0; i < data.repos.size(); i++) {
            if (data.repos[i].isPinned) {
                count++;
            }
        }
        return count >= 3;
    }
};