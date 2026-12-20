#pragma once
#include "checklist_item.h"

class BioItem : public ChecklistItem {
public:
    BioItem() : ChecklistItem("Bio", "Add a short bio to your profile", 1) {}

    bool check(ProfileData data) {
        return data.bio != "";
    }
};