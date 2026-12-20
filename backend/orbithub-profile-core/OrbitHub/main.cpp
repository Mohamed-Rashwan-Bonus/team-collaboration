#include <iostream>
#include "bio_item.h"
#include "avatar_item.h"
#include "pinned_repos_item.h"
#include "topics_item.h"
#include "profile_checklist.h"
using namespace std;

int main() {
    ProfileData p;
    p.username = "ahmed123";
    p.bio = "";
    p.avatarUrl = "photo.png";

    Repo r1;
    r1.name = "calculator";
    r1.description = "A simple calculator";
    r1.topics.push_back("cpp");
    r1.isPinned = true;

    Repo r2;
    r2.name = "todo-app";
    r2.description = "";
    r2.isPinned = true;

    p.repos.push_back(r1);
    p.repos.push_back(r2);

    ProfileChecklist checklist;
    checklist.addItem(new BioItem());
    checklist.addItem(new AvatarItem());
    checklist.addItem(new PinnedReposItem());
    checklist.addItem(new TopicsItem());

    checklist.run(p);

    return 0;
}