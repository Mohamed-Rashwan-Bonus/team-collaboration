# المساهمة في المشروع - CONTRIBUTING

أهلا بيك في التيم! امشي على الخطوات دي عشان شغلنا يبقى نضيف وبدون conflicts.

## 1. قبل ما تبدأ

- اتأكد ان عندك access على الريبو.
- نزل آخر نسخة:
  ```bash
  git checkout develop
  git pull origin develop
  ```

## 2. تسمية البرانشات والكوميتات

برانشات:
- `feature/اسم-مختصر` — مثال: `feature/search`
- `fix/اسم-البج` — مثال: `fix/cart-total`
- `docs/اسم` — مثال: `docs/update-readme`

كوميتات (Conventional Commits):
- `feat: add user profile page`
- `fix: correct total price calculation`
- `docs: update installation steps`
- `style: format navbar`
- `refactor: simplify auth logic`
- `chore: update dependencies`

## 3. Pull Request

1. ادفع البرانش: `git push -u origin feature/my-task`
2. افتح PR على `develop` (مش `main`).
3. املا التمبلت: عملت إيه؟ جربته إزاي؟ فيه سكرين؟
4. ضيف واحد reviewer على الأقل من التيم.
5. استنى الـ checks تعدي + Approve قبل الـ Merge.

## 4. الـ Code Review

- راجع الكود باحترام: اسأل بدل ما تأمر.
- لو فيه ملاحظة صغيرة استخدم `suggestion`.
- صاحب الـ PR يرد على كل التعليقات قبل الـ Merge.

## 5. قواعد مهمة

- ❌ ممنوع Push مباشر على `main` أو `develop`.
- ❌ ممنوع تكوميت ملفات حساسة (`.env`, باسوردات, توكنز).
- ✅ اسحب `pull` كل يوم قبل ما تبدأ.
- ✅ لو هتغير كبير، افتح Issue الأول واتفق مع التيم.
- ✅ امسح البرانش بعد الـ Merge.

## 6. حل الـ Conflicts

```bash
git checkout feature/my-task
git fetch origin
git rebase origin/develop
# حل التعارضات، ثم:
git add .
git rebase --continue
git push --force-with-lease
```

لو الـ rebase صعب عليك، استخدم merge عادي:
```bash
git merge origin/develop
```
