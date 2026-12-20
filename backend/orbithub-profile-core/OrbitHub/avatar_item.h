#pragma once
#include "checklist_item.h"

class AvatarItem : public ChecklistItem {
public:
    AvatarItem() : ChecklistItem("Avatar", "Add a profile picture", 2) {}

    bool check(ProfileData data) {
        return data.avatarUrl != "";
    }
};