#!/usr/bin/env python3
"""تصحيحات موثّقة على أخطاء موجودة في المصادر نفسها (تُطبَّق بعد build_data.py، ويستدعيها تلقائيًا).
كل تصحيح هنا تم التحقق منه بمقارنة النص بالآيات؛ لا يُضاف أي محتوى جديد غير موجود في المصدر.
التشغيل منفردًا:  python3 tools/data_fixes.py
"""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DATA = os.path.join(ROOT, "data")
def rj(p): return json.load(open(os.path.join(DATA, p), encoding="utf-8"))
def wj(p, o): json.dump(o, open(os.path.join(DATA, p), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

# معاني الكلمات (الميسر في غريب القرآن) الموضوعة تحت آية مجاورة في المصدر: (سورة، من، إلى، الكلمة كما في المصدر)
G_MOVE = [(5, 112, 113, "﴿مِنَ ٱلشَّـٰهِدِينَ﴾"), (30, 49, 50, "﴿بَعۡدَ مَوۡتِهَآ﴾"), (56, 92, 93, "﴿فَنُزُلࣱ﴾"), (56, 92, 93, "﴿حَمِيمࣲ﴾")]
G_HEAD = [(10, 28, "﴿قِطَعࣰا﴾: الزَمُوا", "﴿مَكَانَكُمۡ﴾: الزَمُوا")]  # عنوان كلمة خاطئ، والشرح لكلمة «مكانكم»
# أسباب النزول: أرقام آيات لا تطابق الآية المقتبسة في الرواية نفسها
ASBAB = {9: {(109,): [108]}, 49: {(18,): [17]}, 43: {(61,): [57, 61]}, 93: {(5,): [4]}}

def sk(t): return re.sub(r"[^\u0621-\u063A\u0641-\u064A]", "", t.replace("\u0622", "\u0627"))
def head(x): m = re.match(r"\s*﴿([^﴾]*)﴾", x); return sk(m.group(1)) if m else ""

def main():
    Q = rj("quran-ar.json")
    # مسافة رفيعة داخل كلمة «فادّارأتم» (البقرة ٧٢)
    Q[1]["v"][71] = Q[1]["v"][71].replace(" ", ""); wj("quran-ar.json", Q)
    for s in range(1, 115):
        p = f"t/{s}.json"; T = rj(p); n = len(Q[s - 1]["v"])
        T["s"] = {k: v for k, v in T["s"].items() if len(re.sub(r"[^ء-ي]", "", v)) >= 3}  # «×» و«*» و«-»
        T["m"] = [re.sub(r"\s*۝[۰-۹٠-٩]+\s*", " ", m) for m in T["m"]]
        for (ss, fr, to, w) in G_MOVE:
            if ss != s or str(fr) not in T["g"]: continue
            parts = T["g"][str(fr)].split("\n\n"); mv = [x for x in parts if head(x) == head(w)]
            if not mv: continue
            rest = [x for x in parts if head(x) != head(w)]
            if rest: T["g"][str(fr)] = "\n\n".join(rest)
            else: del T["g"][str(fr)]
            T["g"][str(to)] = "\n\n".join(([T["g"][str(to)]] if str(to) in T["g"] else []) + mv)
        for (ss, a, old, new) in G_HEAD:
            if ss == s and str(a) in T["g"]: T["g"][str(a)] = T["g"][str(a)].replace(old, new)
        for x in T["a"]:
            key = tuple(x["ayahs"])
            if s in ASBAB and key in ASBAB[s]: x["ayahs"] = ASBAB[s][key]
            x["ayahs"] = [a for a in x["ayahs"] if 1 <= a <= n]
        wj(p, T)
        tp = f"tanwir/{s}.json"  # (لم يعد مستخدمًا؛ يبقى للتوافق)
        if os.path.exists(os.path.join(DATA, tp)):
            W = rj(tp)
            for b in W["b"]: b["t"] = re.sub(r"[ \t]*صفحة [٠-٩\d]+[ \t]*\n?", "", b["t"]).strip()
            wj(tp, W)
    # القصص: أسباب النزول من البيانات المصحّحة
    K = rj("kids.json")
    for st in K["stories"]:
        A = rj(f"t/{st['s']}.json")["a"]; rng = set(range(st["a"], st["b"] + 1))
        st["sab"] = [o for x in A if set(x["ayahs"]) & rng for o in x["o"]]
    wj("kids.json", K)
    print("data fixes applied")

if __name__ == "__main__": main()
