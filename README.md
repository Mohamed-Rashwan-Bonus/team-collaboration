# team-collaboration 🤝

مكان شغل التيم — كلنا هنشتغل هنا مع بعض.

Repo: https://github.com/Mohamed-Rashwan-Bonus/team-collaboration (Private)

## 🚀 البداية السريعة لأي عضو جديد

```bash
# 1. انسخ الريبو
git clone https://github.com/Mohamed-Rashwan-Bonus/team-collaboration.git
cd team-collaboration

# 2. اتأكد انك على آخر main
git checkout main
git pull origin main

# 3. اعمل برانش جديد لشغلك
git checkout -b feature/اسم-الميزة
# مثال: git checkout -b feature/login-page
```

## 🌿 نظام البرانشات

| Branch | الاستخدام |
|--------|-----------|
| `main` | الكود الشغال المستقر — ممنوع تدفع عليه مباشر |
| `develop` | تجميع الشغل قبل ما يطلع `main` |
| `feature/*` | أي ميزة جديدة: `feature/cart` |
| `fix/*` | إصلاح بج: `fix/navbar-bug` |

## 🔄 دورة الشغل (مهم تمشي عليها)

1. اعمل `pull` من `develop` قبل ما تبدأ:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/my-task
   ```
2. اشتغل واعمل commit واضح:
   ```bash
   git add .
   git commit -m "feat: add login form"
   ```
   صيغة الكوميت: `feat:` / `fix:` / `docs:` / `style:` / `refactor:`
3. ارفع البرانش بتاعك:
   ```bash
   git push -u origin feature/my-task
   ```
4. افتح **Pull Request** على `develop` واستنى مراجعة واحد من التيم.
5. بعد الـ Approve اعمل Merge وامسح البرانش.

⚠️ ممنوع `push` مباشر على `main` — لازم PR ومراجعة.

## 👥 التيم

| الاسم | GitHub | الدور |
|------|--------|-------|
| Mohamed Rashwan | @Mohamed-Rashwan-Bonus | Owner / Maintainer |
| Omar Gomaa | @omargomaa78 | Member - Write access |
| Mohamed Abdallah | @mohamedabdallahalsayed-code | Member - Write access (invited) |

> ابعت اليوزرنيمات بتاعة التيم عشان نضيفهم كـ Collaborators.

## 📁 هيكل المشروع

```
team-collaboration/
├── README.md
├── CONTRIBUTING.md
├── LICENSE
├── .gitignore
├── .github/
│   └── pull_request_template.md
├── docs/          <- أي توثيق
└── src/           <- الكود (هنظبطه حسب المشروع)
```

## 🛠️ أوامر مفيدة

```bash
git status
git pull origin develop
git log --oneline -10
gh pr create --base develop --title "feat: ..." --body "شرح التغيير"
gh pr list
```

## 📞 التواصل

- أي مشكلة؟ افتح **Issue** ووضح: المشكلة + خطوات التكرار + سكرين شوت.
- أي سؤال سريع؟ ابعته في جروب التيم مع لينك البرانش أو الـ PR.
