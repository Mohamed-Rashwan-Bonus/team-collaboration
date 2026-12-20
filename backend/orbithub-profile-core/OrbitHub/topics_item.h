#pragma once
#include "checklist_item.h"

class TopicsItem : public ChecklistItem {
public:
    TopicsItem() : ChecklistItem("Topics", "Add a description and topics to each repository", 4) {}

    bool check(ProfileData data) {
        if (data.repos.size() == 0) {
            return false;
        }
        for (int i = 0; i < data.repos.size(); i++) {
            if (data.repos[i].description == "" || data.repos[i].topics.size() == 0) {
                return false;
            }
        }
        return true;
    }
};