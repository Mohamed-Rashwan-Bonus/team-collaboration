#pragma once
#include <iostream>
#include <vector>
#include "checklist_item.h"
using namespace std;

class ProfileChecklist {
private:
    vector<ChecklistItem*> items;

public:
    void addItem(ChecklistItem* item) {
        items.push_back(item);
    }

    void run(ProfileData data) {
        vector<ChecklistItem*> failed;
        int passed = 0;

        for (int i = 0; i < items.size(); i++) {
            if (items[i]->check(data)) {
                passed++;
            } else {
                failed.push_back(items[i]);
            }
        }

        int n = failed.size();
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n - 1 - i; j++) {
                if (failed[j]->getPriority() > failed[j + 1]->getPriority()) {
                    ChecklistItem* temp = failed[j];
                    failed[j] = failed[j + 1];
                    failed[j + 1] = temp;
                }
            }
        }

        int total = items.size();
        cout << "Score: " << passed << " / " << total;
        cout << " (" << passed * 100 / total << "%)" << endl;

        if (n > 0) {
            cout << "Suggestions:" << endl;
            for (int i = 0; i < n; i++) {
                cout << "- [priority " << failed[i]->getPriority() << "] ";
                cout << failed[i]->getSuggestion() << endl;
            }
        }
    }

    ~ProfileChecklist() {
        for (int i = 0; i < items.size(); i++) {
            delete items[i];
        }
    }
};


