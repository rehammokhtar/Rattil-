# دليل المطوّر لتطبيق «رتّل»

هذا الملف يشرح كيف يُبنى التطبيق ويُحدَّث ويُنقل إلى حساب أو استضافة أخرى.

## فكرة التطبيق باختصار
«رتّل» موقع ثابت (HTML + JavaScript + JSON) بلا خادم ولا قاعدة بيانات. كل بيانات المستخدم (الحفظ، والورد، والعلامات، والتسجيلات، ونتائج الاختبارات) تُحفظ في متصفح المستخدم نفسه. لذلك يمكن نشره على أي استضافة ملفات ثابتة.

## هيكل الملفات
| المسار | ما فيه |
|---|---|
| `index.html` | الصفحة والتصميم (CSS) |
| `app.js` | منطق التطبيق كله |
| `tajweed.js` | محرّك اكتشاف أحكام التجويد من الرسم العثماني |
| `sw.js` | العمل بدون إنترنت والتحديث التلقائي (غيّر `VERSION` عند تغيير البيانات) |
| `manifest.webmanifest`، `icons/` | بيانات التثبيت كتطبيق والأيقونات وصورة المشاركة |
| `privacy.html` | سياسة الخصوصية |
| `data/quran-ar.json` | نص المصحف |
| `data/t/<سورة>.json` | المعنى، معاني الكلمات، السعدي، أسباب النزول |
| `data/tadabbur/` | تدبّر وعمل (يُحمَّل لكل سورة عند فتحها) |
| `data/kids.json` | ركن الأطفال: تعريف السور، المعاني (المختصر)، القصص |
| `data/meta.json` | بدايات الأجزاء والأحزاب والصفحات |
| `data/huruf.json` | أمثلة الحروف والحركات من القرآن (`tools/build_huruf.py`) |
| `data/kidsenc.json` | السيرة النبوية وتفسير ١٧ سورة للأطفال (نص + رقم الصوت) من kids.islamenc.com (`tools/build_kidsenc.py`) |
| `data/kidsvid.json` | أرقام فيديوهات يوتيوب لتفسير جزأي تبارك وعمّ للأطفال (قناة «أطفالنا») |
| `data/muyassar/<سورة>.json` | نص التفسير الميسر المعروض مع التفسير الصوتي (السور ١–٣٠) |
| `engine/` | محرّك التصحيح الصوتي Tilawa مع النموذج وملفات ONNX Runtime |
| `tools/` | أدوات إعادة بناء البيانات والمحرّك وصورة المشاركة |

## التشغيل على جهازك
```bash
python3 -m http.server 8000
# ثم افتح http://localhost:8000
```
الميكروفون يحتاج `localhost` أو `https`.

## إعادة بناء البيانات
```bash
python3 tools/build_data.py --src ./sources
python3 tools/build_huruf.py   # أمثلة الحروف والحركات من القرآن
```
يحمّل المصادر المفتوحة (تحتاج `git` و`npm` و`curl`) ثم يولّد كل ملفات `data/`. تم التحقق من أنه يعيد إنتاج الملفات المنشورة نفسها حرفيًا.

## تحديث محتوى المصادر
يعمل فحص تلقائي أول كل شهر (`.github/workflows/refresh-sources.yml` ← `tools/check_sources.py`): يضيف سور التفسير الصوتي الجديدة من IslamHouse مع نصها، ويحدّث محتوى منصة الأطفال، ويرفع رقم `VERSION` في `sw.js`، ثم يحفظ التغيير في `main` فيُنشر الموقع. يمكن تشغيله يدويًا من تبويب Actions ← «تحديث المصادر شهريًا» ← Run workflow. إذا فشل الفحص يصل تنبيه من GitHub بالبريد.

التحديث اليدوي عند الحاجة:
- **السيرة وتفسير الأطفال (kids.islamenc.com):** `python3 tools/build_kidsenc.py` ثم رفع `data/kidsenc.json`.
- **التفسير الميسر الصوتي (IslamHouse):** السور المتاحة في `data/tfa.json` (حاليًا ١–٣٠). عند نشر سور جديدة تُضاف بالاسم المستخدم في روابط `d1.islamhouse.com/data/ar/ih_sounds/group/tafceer-moyassr-ayat/`، ويُضاف نصها في `data/muyassar/`.
- **فيديوهات «أطفالنا»:** إضافة رقم الفيديو لكل سورة في `data/kidsvid.json`.
- بعد أي تحديث: رفع رقم `VERSION` في `sw.js` ليصل التحديث لكل المستخدمين.

## إعادة بناء محرّك التصحيح
```bash
bash tools/engine/build.sh
```
يحتاج Node.js. يبني `engine/tilawa.bundle.mjs` وينزّل النموذج والمرجع من tilawa.dev ويتحقق من بصمة النموذج.

## النشر
- **GitHub Pages (الحالي):** Settings ← Pages ← Deploy from a branch ← `main` / `(root)`.
- **أي استضافة ثابتة أخرى** (Netlify، Cloudflare Pages، Vercel، أو استضافة خاصة): ارفع محتوى المستودع كما هو؛ لا يحتاج بناءً.
- **عند تغيير الرابط:** حدّث الروابط في `index.html` (canonical وog:url وog:image) وفي `README.md`. وإن كنت تستخدم GoatCounter فعدّل سطر `data-goatcounter` أو احذفه.

## نقل المشروع إلى حساب آخر
- **نقل الملكية:** Settings ← General ← Danger Zone ← Transfer ownership.
- **أو نسخة مستقلة:** Fork، أو Code ← Download ZIP ثم رفعه في مستودع جديد.

## تحويله إلى تطبيق أندرويد (Google Play)
عبر [PWABuilder](https://www.pwabuilder.com): أدخل رابط الموقع، ثم ولّد حزمة Android (Trusted Web Activity). يتطلب حساب مطوّر على Google Play وملف `assetlinks.json` على نطاق الموقع.

## المصادر والرخص
انظر `README.md`. محرّك Tilawa برخصة MIT ونموذجه برخصة CC BY 4.0 (`engine/TILAWA-LICENSE.txt`).
