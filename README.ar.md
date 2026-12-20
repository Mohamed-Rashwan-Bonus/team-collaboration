<div dir="rtl">

# OrbitHub

**اقرأ المستودع. لا تغيّر شيئًا.**

[العربية](README.ar.md) · [English](README.md)

OrbitHub أداة قراءة فقط لفحص مستودعات GitHub العامة. الصق رابط مستودع عام فيقرأ الموقع التوثيق والنشاط والمخاطر وإشارات المجتمع، ثم يعرض تقريرًا ومسودات إصلاح محلية وملخصًا للبروفايل داخل المتصفح. الصفحة نفسها لا تكتب في مستودعك.

OrbitHub مشروع مستقل تم تطويره في جامعة شرق بورسعيد الأهلية (EPNU). **غير مرتبط بشركة GitHub ولا معتمد منها.** Octicons و Mona Sans مستخدمان وفق رخصهما مفتوحة المصدر.

---

## الموقع الخلفي (Backend)

الموقع في هذا المستودع (`team-collaboration/`) ثابت بالكامل: HTML و CSS و JavaScript بدون خطوة بناء. الفحص الأساسي يتم في المتصفح عبر GitHub REST API، والنسخ الاحتياطية للإصلاحات تُولَّد محليًا.

خلف الوحدات ستة مستودعات لفريق المشروع، خارج هذا المستودع:

| المستودع | الدور | الحالة |
| --- | --- | --- |
| `orbithub-xray` | خمس قواعد: README مفقود، ترخيص مفقود، ملفات أكبر من 1 MiB، ملفات مهملة مرفوعة، وملفات `.env` مرفوعة. يبدأ التقييم من 100 ويخصم كل قاعدة مرة واحدة. | جاهز ويعمل عبر البوابة المحلية على `/api/xray`. |
| `orbithub-branch` | يخطط تنظيفًا آمنًا (نقل الصور إلى `assets/` والمستندات إلى `docs/`، حذف الملفات المهملة و`.env`، إنشاء README أو `.gitignore` الناقص، تحديث الروابط النسبية)، ثم يفتح Pull Request على فرع `orbithub/cleanup-*`. لا ينقل أكواد المصدر ولا يكتب على `main`. | المعاينة تعمل عبر البوابة على `/api/branch/preview` بنواة C++ المترجمة و`PlanService`. التنفيذ والتراجع والتدقيق في PostgreSQL يبقون في API المستودع ويحتاجون GitHub App وPostgreSQL وطبقة مصادقة. |
| `orbithub-identity` | يرتب مسارات Frontend و Data / AI و Mobile / Backend و Systems من اللغات المرجحة بالحداثة والمكتبات المرتبطة. يضيف درجة ثقة وقائمة بروفايل وخطة roadmap و README مولّدًا. | يعمل عبر البوابة على `/api/identity`: تقرير TypeScript ومحرك C++ المترجم. يستخدم GraphQL مع `GITHUB_TOKEN` و REST العام بدونه. ملف `output.schema.json` في المستودع ما زال فارغًا. |
| `orbithub-profile` | يجلب بيانات البروفايل وأفضل 50 مستودعًا وحجم اللغات والمستودعات المثبتة والمواضيع وملفات التبعيات. خط GraphQL يتحقق بـ Zod ويخزن 15 دقيقة مع نسخة احتياطية 24 ساعة. | يعمل عبر البوابة على `/api/profile`: خط GraphQL مع `GITHUB_TOKEN` و REST العام بدونه. نموذج `server.js` وذاكرة Upstash معطّلان لأن الخادم يحتاج اعتماديات و Redis. |
| `orbithub-profile-core` | قائمة C++ للتحقق من الصورة الرمزية والسيرة والمستودعات المثبتة والمواضيع ووصف كل مستودع. تطبع النتيجة والاقتراحات مرتبة حسب الأولوية. | مترجمة داخل محوّل `profile-core` في البوابة ويستدعيها `/api/profile`. لا خادم مستقل لها، وتتداخل مع قائمة Identity بحدود مختلفة. |
| `orbithub-secret-scanner` | أداة C++ تفحص ملفًا أو مجلدًا محليًا بحثًا عن مفاتيح API وكلمات المرور والرموز ومفاتيح AWS و GitHub ومفاتيح خاصة. تخفي القيم وتنبّه إلى ما يجب إلغاؤه. | تعمل عبر البوابة على `/api/secrets` على حتى 36 ملفًا نصيًا مختارًا من شجرة المستودع. محلل الإنتروبيا مترجم في البرنامج لكن الماسح لا يستدعيه. |

الوحدات التي تكتب على GitHub هي Branch فقط، وذلك عبر GitHub App وعلى فروع `orbithub/cleanup-*` فقط عبر Pull Request. الموقع الثابت نفسه للقراءة فقط.

---

## البوابة المحلية (اختيارية)

المجلدات الخلفية موجودة في مستودع منفصل: <https://github.com/Mohamed-Rashwan-Bonus/orbithub-backend>. استنسخه بجانب هذا المستودع في نفس المجلد الأب، ومن جذر المشروع شغّل `start-orbithub.cmd` أو:

```powershell
cd backend\gateway
npm install
npm start
```

ثم افتح <http://127.0.0.1:4173/>. البوابة تخدم الموقع الثابت وتوفر:

| المسار | الوظيفة |
| --- | --- |
| `GET /api/health` | حالة الوحدات |
| `GET /api/xray?repo=owner/repo` | تشغيل `orbithub-xray` (TypeScript + Wasm) |
| `GET /api/branch/preview?repo=owner/repo` | تشغيل `orbithub-branch` (`PlanService` + نواة C++) للمعاينة فقط |
| `GET /api/identity?username=name` | تشغيل `orbithub-identity` (تقرير TS + محرك C++) |
| `GET /api/profile?username=name` | تشغيل `orbithub-profile` (GraphQL/REST) + قائمة `orbithub-profile-core` |
| `GET /api/secrets?repo=owner/repo` | تشغيل `orbithub-secret-scanner` على ملفات نصية مختارة من المستودع |

تعمل المسارات دون رموز على البيانات العامة. أضف `GITHUB_TOKEN` في `backend/gateway/.env` لرفع حد GitHub من 60 إلى 5000 طلب في الساعة وتحويل Identity و Profile إلى استعلامات GraphQL الخاصة بالفريق. تفاصيل الملفات التنفيذية المترجمة ومحوّلات C++ في `backend/gateway/README.md`.

عند تشغيل البوابة يجلب كل فحص نتائج X-Ray و Branch preview و Identity و Profile و Secret Scanner بالتوازي، وتظهر النتائج الناجحة في تبويبات إضافية داخل التقرير: **Branch plan** و **Identity** و **Profile** و **Secrets**. بدون البوابة (على استضافة ثابتة مثل GitHub Pages) يعمل الموقع بالفحص داخل المتصفح فقط دون أي تعديل.

---

## التشغيل الثابت فقط

```bash
cd team-collaboration
python -m http.server 4173
```

ثم افتح <http://localhost:4173/>. لا توجد خطوة بناء ولا اعتماديات للتشغيل.

### رمز GitHub الاختياري

| الحالة | الحد |
| --- | --- |
| بدون رمز | 60 طلبًا في الساعة لكل عنوان IP |
| برمز قراءة فقط | 5000 طلب في الساعة |

الفحص في المتصفح وحده يستهلك حوالي 6 إلى 8 طلبات. مع البوابة المحلية يضيف الفحص مسارات الوحدات الخمسة ويبقى حول 25 إلى 30 طلبًا، والبوابة تخزن الردود في الذاكرة من 5 إلى 10 دقائق. الرمز يبقى في `sessionStorage` داخل التبويب ويُرسل إلى `api.github.com` فقط. لا تستخدم رمزًا له صلاحية كتابة.

---

## الخصوصية والأمان

- **الصفحة للقراءة فقط:** تستخدم طلبات `GET` ولا تنشئ فروعًا ولا commits ولا Pull Requests.
- **لا خادم مستضاف:** الفحص يتم في المتصفح. عند تشغيل البوابة المحلية تُرسل طلبات الفحص إلى ذلك الخادم المحلي، الذي يشغّل وحدات الفريق ويجلب بيانات GitHub العامة ويخزن الردود في الذاكرة.
- **مسار الكتابة منفصل:** وحدة Branch الخلفية وحدها يمكنها فتح Pull Request للتنظيف عبر GitHub App وعلى فروع `orbithub/cleanup-*` فقط. البوابة تعرض معاينة الخطة فقط، والتنفيذ والتراجع يبقيان في API المستودع وغير متصلين بالصفحة.
- **بدون تحليلات:** لا توجد سكربتات تتبع أو أدوات تحليل خارجية.
- **الرمز مؤقت:** يُخزَّن في `sessionStorage` ويُحذف بإغلاق التبويب.
- **الإصلاحات محلية:** الملفات المولّدة تبقى في الصفحة حتى تنسخها أو تنزلها.

---

## الهيكل

```text
team-collaboration/   الموقع الثابت (هذا المستودع)
├── index.html
├── styles.css
├── app.js
├── github.js
├── assets/           الأيقونات والخطوط
├── vendor/           محرك الزجاج السائل ومكوّن Skyline
└── README.md / README.ar.md
```

---

## الترخيص والنسبة

OrbitHub من تطوير جامعة شرق بورسعيد الأهلية (EPNU). للتواصل: <epnu.itm@gmail.com>.

- Octicons: MIT، © GitHub, Inc.
- Mona Sans / Mona Sans Mono: SIL Open Font License، © GitHub, Inc.
- Instrument Serif: SIL Open Font License.
- محرك الزجاج السائل: MIT، © Nordify.
- مكوّن Contribution Skyline: MIT، © kedhareswer (21st.dev).

GitHub® وشعار GitHub علامتان تجاريتان لشركة GitHub, Inc. OrbitHub غير مرتبط بها.

</div>
