# يولّد icons/share.png (صورة المشاركة). الاستخدام من جذر المستودع:
#   python3 tools/share_image.py <مجلد فيه fonts/ReemKufi.ttf و fonts/Plex.ttf>
# الخطوط من github.com/google/fonts: ofl/reemkufi و ofl/ibmplexsansarabic (IBMPlexSansArabic-Medium.ttf)
import sys, math
from PIL import Image, ImageDraw, ImageFont
S = sys.argv[1]; W, H = 1200, 630
LAPIS = (31, 79, 143); GOLD = (216, 180, 90); CREAM = (246, 239, 216); INK = (27, 32, 38); WHITE = (255, 255, 255)
im = Image.new("RGB", (W, H), LAPIS); d = ImageDraw.Draw(im)
def F(path, size, w=None):
    f = ImageFont.truetype(path, size)
    if w: f.set_variation_by_axes([w])
    return f
kufi = S + "/fonts/ReemKufi.ttf"; plex = S + "/fonts/Plex.ttf"
T = lambda xy, t, f, fill, anchor="rs": d.text(xy, t, font=f, fill=fill, anchor=anchor, direction="rtl", language="ar")
def star(cx, cy, r):
    for rot in (0, 45):
        d.polygon([(cx + r * math.cos(math.radians(rot + 45 + 90 * k)), cy + r * math.sin(math.radians(rot + 45 + 90 * k))) for k in range(4)], fill=GOLD)
    d.ellipse([cx - r * .45, cy - r * .45, cx + r * .45, cy + r * .45], fill=LAPIS); d.ellipse([cx - r * .25, cy - r * .25, cx + r * .25, cy + r * .25], fill=CREAM)
for x in range(0, W, 22): d.rectangle([x, 0, x + 10, 8], fill=GOLD)
R = 1140
T((R, 118), "رتّل", F(kufi, 104, 700), WHITE)
bb = d.textbbox((R, 118), "رتّل", font=F(kufi, 104, 700), anchor="rs", direction="rtl", language="ar")
star(bb[0] - 58, 82, 40)
T((R, 160), "تطبيق مجاني لتعلّم القرآن الكريم · يعمل بدون إنترنت", F(plex, 28), CREAM)
# المميزات العامة (يمين) وركن الأطفال في صندوق منفصل (يسار)
feats = ["المصحف والتفسير وأسباب النزول", "تسميع بالميكروفون مع تصحيح آلي", "تلاوة مع التفسير الصوتي (الميسر)",
         "تدبّر واختبار بنتيجة من ١٠٠", "١٤ قارئًا والورد اليومي والختمة", "متابعة الحفظ والمراجعة والبحث"]
f25 = F(plex, 25); y = 210
for t in feats:
    T((R, y), t, f25, WHITE); d.rectangle([R + 12, y - 16, R + 20, y - 8], fill=GOLD); y += 30
bx0, by0, bx1, by1 = 50, 186, 560, 368
d.rounded_rectangle([bx0, by0, bx1, by1], radius=18, fill=CREAM)
T((bx1 - 22, by0 + 40), "ركن الأطفال", F(kufi, 32, 700), LAPIS)
kids = ["حفظ جزء عمّ وتبارك بالترديد والنجوم", "تفسير السور بالفيديو والصوت", "قصص القرآن والسيرة النبوية بالصوت", "تعليم الحروف والحركات بأمثلة من القرآن"]
f22k = F(plex, 22); ky = by0 + 78
for t in kids:
    T((bx1 - 22, ky), t, f22k, INK); d.ellipse([bx1 - 16, ky - 14, bx1 - 8, ky - 6], fill=GOLD); ky += 28
top = 380
d.rectangle([0, top, W, H], fill=CREAM); d.rectangle([0, top, W, top + 6], fill=GOLD)
T((R, top + 52), "التثبيت كتطبيق في ٣ خطوات", F(kufi, 36, 700), LAPIS)
steps = [("١", "فتح الرابط في كروم", False), ("٢", "قائمة النقاط الثلاث", True), ("٣", "«تثبيت التطبيق»", False)]
colw = (W - 240) // 3; sy = top + 108; f25 = F(plex, 25)
for i, (n, t, dots) in enumerate(steps):
    xr = R - i * colw
    d.ellipse([xr - 44, sy - 22, xr, sy + 22], fill=LAPIS)
    d.text((xr - 22, sy + 2), n, font=F(plex, 30), fill=WHITE, anchor="mm", language="ar")
    T((xr - 56, sy + 12), t, f25, INK)
    if dots:
        b2 = d.textbbox((xr - 56, sy + 12), t, font=f25, anchor="rs", direction="rtl", language="ar"); x = b2[0] - 14
        for k in (-9, 0, 9): d.ellipse([x - 3, sy - 2 + k - 3, x + 3, sy - 2 + k + 3], fill=INK)
iy = sy + 60; f22 = F(plex, 23)
seg1 = "على الآيفون: من سفاري ← زر المشاركة"; seg2 = "← «إضافة إلى الشاشة الرئيسية»"
T((R, iy), seg1, f22, INK)
b3 = d.textbbox((R, iy), seg1, font=f22, anchor="rs", direction="rtl", language="ar"); ix = b3[0] - 24
d.line([(ix - 9, iy - 14), (ix - 9, iy + 2), (ix + 9, iy + 2), (ix + 9, iy - 14)], fill=INK, width=3)
d.line([(ix, iy - 24), (ix, iy - 6)], fill=INK, width=3); d.line([(ix - 6, iy - 18), (ix, iy - 24), (ix + 6, iy - 18)], fill=INK, width=3)
T((ix - 22, iy), seg2, f22, INK)
d.text((W // 2 + 90, H - 18), "rehammokhtar.github.io/Rattil-", font=F(plex, 26), fill=LAPIS, anchor="ms")
# رمز QR للرابط
qr = Image.open("icons/qr.png").convert("RGB").resize((170, 170), Image.NEAREST)
d.rounded_rectangle([28, top + 30, 28 + 190, top + 30 + 190], radius=14, fill=WHITE)
im.paste(qr, (38, top + 40))
d.text((28 + 95, H - 8), "امسح للفتح", font=F(plex, 18), fill=INK, anchor="ms", direction="rtl", language="ar")
im.save("icons/share.png")
