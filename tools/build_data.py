#!/usr/bin/env python3
"""
يبني كل ملفات data/ في «رتّل» من المصادر المفتوحة.

الاستخدام:
    python3 tools/build_data.py --src ./sources        # يحمّل المصادر إلى ./sources إن لم تكن موجودة
    python3 tools/build_data.py --src ./sources --only quran,tafsir

المصادر (تُحمَّل تلقائيًا بـ git و npm و curl):
  - quran-json (npm)                     نص المصحف بالرسم العثماني (QuranEnc)
  - spa5k/tafsir_api (GitHub)            المختصر، الميسر في غريب القرآن، السعدي، التفسير الميسر،
                                         تدبر وعمل، الإعراب الميسر
  - mostafaahmed97/asbab-al-nuzul-dataset صحيح أسباب النزول
  - TarteelAI/quran-assets               بيانات الأجزاء والأحزاب والصفحات (Tanzil)
"""
import argparse, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
TAFSIR_EDITIONS = ["ar-tafsir-al-mukhtasar", "al-muyassar-fi-al-gharib", "ar-tafseer-al-saddi",
                   "ar-tafsir-muyassar", "tadabbur-wa-amal", "al-i-rab-al-muyassar", "tahlil-kalimat-al-qur-an"]

def sh(cmd, cwd=None):
    print("$", cmd); subprocess.run(cmd, shell=True, check=True, cwd=cwd)

def fetch_sources(src):
    os.makedirs(src, exist_ok=True)
    qj = os.path.join(src, "quran-json")
    if not os.path.isdir(os.path.join(qj, "package")):
        os.makedirs(qj, exist_ok=True)
        sh("npm pack -q quran-json@3.1.2 && tar xzf quran-json-3.1.2.tgz", cwd=qj)
    tf = os.path.join(src, "tafsir_api")
    if not os.path.isdir(tf):
        sh(f"git clone -q --depth 1 --filter=blob:none --sparse https://github.com/spa5k/tafsir_api.git {tf}")
        sh("git sparse-checkout set " + " ".join("tafsir/" + e for e in TAFSIR_EDITIONS), cwd=tf)
    ab = os.path.join(src, "asbab")
    if not os.path.isdir(ab):
        sh(f"git clone -q --depth 1 https://github.com/mostafaahmed97/asbab-al-nuzul-dataset.git {ab}")
    qd = os.path.join(src, "quran-data.js")
    if not os.path.exists(qd):
        sh(f"curl -sL -o {qd} https://raw.githubusercontent.com/TarteelAI/quran-assets/HEAD/metadata/quran-data.js")

def wjson(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f: json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))

def tafsir(src, ed, s):
    return json.load(open(os.path.join(src, "tafsir_api", "tafsir", ed, f"{s}.json"), encoding="utf-8"))

def build_quran(src):
    d = os.path.join(src, "quran-json", "package", "dist", "chapters", "en")
    out = []
    for i in range(1, 115):
        c = json.load(open(os.path.join(d, f"{i}.json"), encoding="utf-8"))
        out.append({"id": c["id"], "ar": c["name"], "type": c["type"], "v": [v["text"] for v in c["verses"]]})
    assert sum(len(s["v"]) for s in out) == 6236
    wjson(os.path.join(DATA, "quran-ar.json"), out)
    return out

def build_tafsir(src, Q):
    A = os.path.join(src, "asbab", "data", "structured", "json")
    for su in Q:
        n = su["id"]; out = {}
        m = tafsir(src, "ar-tafsir-al-mukhtasar", n); out["m"] = [x["text"].strip() for x in sorted(m, key=lambda x: x["ayah"])]
        for key, ed in [("g", "al-muyassar-fi-al-gharib"), ("s", "ar-tafseer-al-saddi")]:
            out[key] = {str(x["ayah"]): x["text"].strip() for x in tafsir(src, ed, n) if x["text"].strip()}
        p = os.path.join(A, f"{n:03d}.json")
        out["a"] = [{"ayahs": x["ayahs"], "o": [o.strip() for o in x["occasions"]]} for x in json.load(open(p, encoding="utf-8"))] if os.path.exists(p) else []
        wjson(os.path.join(DATA, "t", f"{n}.json"), out)

def build_meta(src):
    t = open(os.path.join(src, "quran-data.js"), encoding="utf-8").read()
    def grab(name):
        i = t.index("QuranData." + name); j = t.index("];", i)
        return [[int(a), int(b)] for a, b in re.findall(r"\[(\d+),\s*(\d+)\]", t[i:j])]
    wjson(os.path.join(DATA, "meta.json"), {"juz": grab("Juz")[:30], "hq": grab("HizbQaurter")[:240], "page": grab("Page")[:604]})

KID_STORIES = [  # (العنوان، الرمز، السورة، من، إلى، الجزء) — نص القصة من القرآن و«المختصر في التفسير» فقط، بلا نص مولَّد
    ("أصحاب الفيل", "🐘", 105, 1, 5, 30), ("قريش ورحلة الشتاء والصيف", "🐪", 106, 1, 4, 30),
    ("الصحابي الأعمى ابن أم مكتوم", "🤲", 80, 1, 10, 30), ("موسى عليه السلام وفرعون", "🌊", 79, 15, 26, 30),
    ("أصحاب الأخدود", "🔥", 85, 4, 10, 30), ("عاد وثمود وفرعون", "🏛️", 89, 6, 14, 30),
    ("ناقة صالح عليه السلام", "🐫", 91, 11, 15, 30), ("أبو لهب وامرأته", "⛰️", 111, 1, 5, 30),
    ("قل هو الله أحد", "☝️", 112, 1, 4, 30), ("الضحى: الله لم يترك نبيه ﷺ", "☀️", 93, 1, 11, 30),
    ("أصحاب البستان", "🌳", 68, 17, 33, 29), ("يونس عليه السلام صاحب الحوت", "🐋", 68, 48, 50, 29),
    ("عاد وثمود وفرعون في سورة الحاقة", "🌪️", 69, 4, 12, 29), ("نوح عليه السلام يدعو قومه", "⛵", 71, 1, 28, 29),
    ("الجن يستمعون إلى القرآن", "✨", 72, 1, 15, 29)]

def build_kids(src, Q):
    A = os.path.join(src, "asbab", "data", "structured", "json")
    out = {"intro": {}, "m": {}, "stories": []}
    for s in [1] + list(range(78, 115)) + list(range(67, 78)):
        d = sorted(tafsir(src, "ar-tafsir-muyassar", s), key=lambda x: x["ayah"])
        assert len(d) == len(Q[s - 1]["v"]), s
        m = re.search(r"تسمية السورة\s*(.*?)\s*من مقاصد السورة\s*(.*?)\s*\[التفسير\]\s*(.*)", d[0]["text"], re.S)
        out["intro"][str(s)] = {"name": m.group(1).strip().lstrip("•").strip(), "goals": [g.strip().lstrip("•").strip() for g in m.group(2).split("•") if g.strip()]}
        # المعاني من «المختصر» (آية آية، جمل قصيرة)؛ نسخة «الميسر» هنا تكرّر نص الآية الأولى مع مقدمة السورة في الآيات المجمّعة
        mk = sorted(tafsir(src, "ar-tafsir-al-mukhtasar", s), key=lambda x: x["ayah"])
        assert len(mk) == len(Q[s - 1]["v"]), s
        out["m"][str(s)] = [x["text"].strip() for x in mk]
    def sab(s, rng):
        p = os.path.join(A, f"{s:03d}.json")
        if not os.path.exists(p): return []
        return [o.strip() for x in json.load(open(p, encoding="utf-8")) if set(x["ayahs"]) & set(rng) for o in x["occasions"]]
    for t, e, s, a, b, j in KID_STORIES:
        out["stories"].append({"t": t, "e": e, "s": s, "a": a, "b": b, "sab": sab(s, range(a, b + 1)), "juz": j})
    wjson(os.path.join(DATA, "kids.json"), out)

HEAD = re.compile(r"^(الوقفات التدبرية|التوجيهات|العمل بالآيات|معاني الكلمات)$")
NUM = re.compile(r"^([٠-٩]+)-\s*(.*)$")
def parse_tadabbur(t):
    sec = None; W = []; G = []; Ac = []
    for line in [l.strip() for l in t.split("\n")]:
        if not line: continue
        if HEAD.match(line): sec = line; continue
        if sec == "الوقفات التدبرية":
            m = NUM.match(line)
            if m and line[len(m.group(1)) + 1:].strip().startswith("﴿"): W.append({"qt": m.group(2).strip(), "b": "", "q": ""}); continue
            if line.startswith("السؤال:") and W: W[-1]["q"] = line[len("السؤال:"):].strip(); continue
            if W: W[-1]["b"] = (W[-1]["b"] + "\n" + line).strip()
        elif sec in ("التوجيهات", "العمل بالآيات"):
            m = NUM.match(line); body = m.group(2) if m else line
            k = body.find("﴿"); txt = (body[:k] if k > 0 else body).strip().rstrip("،,").strip(); qt = body[k:] if k > 0 else ""
            (G if sec == "التوجيهات" else Ac).append({"t": txt, "qt": qt})
    return W, G, Ac

def uniq_blocks(src, ed, s):
    out = []; idx = {}
    for x in sorted(tafsir(src, ed, s), key=lambda x: x["ayah"]):
        t = x["text"].strip()
        if t in idx: out[idx[t]]["ayat"].append(x["ayah"]); continue
        idx[t] = len(out); out.append({"ayat": [x["ayah"]], "text": t})
    return out

def excerpt(t, n=1600):
    if len(t) <= n: return t, False
    cut = t[:n]; k = max(cut.rfind(". "), cut.rfind(".\n"), cut.rfind("،"))
    return (cut[:k + 1] if k > n * 0.6 else cut).strip() + " …", True

def build_study(src, Q):
    for su in Q:
        s = su["id"]
        res = []
        for b in uniq_blocks(src, "tadabbur-wa-amal", s):
            W, G, Ac = parse_tadabbur(b["text"]); res.append({"ayat": b["ayat"], "w": W, "g": G, "a": Ac})
        wjson(os.path.join(DATA, "tadabbur", f"{s}.json"), {"b": res})
        ir = sorted(tafsir(src, "al-i-rab-al-muyassar", s), key=lambda x: x["ayah"])
        assert [x["ayah"] for x in ir] == list(range(1, len(su["v"]) + 1)), s
        tk = sorted(tafsir(src, "tahlil-kalimat-al-qur-an", s), key=lambda x: x["ayah"]); assert len(tk) == len(ir), s
        wjson(os.path.join(DATA, "irab", f"{s}.json"), {"t": [x["text"].strip() for x in ir], "w": [x["text"].strip() for x in tk]})

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--src", default=os.path.join(ROOT, "sources"))
    ap.add_argument("--only", default="quran,tafsir,meta,kids,study"); a = ap.parse_args()
    fetch_sources(a.src); only = set(a.only.split(","))
    Q = build_quran(a.src) if "quran" in only else json.load(open(os.path.join(DATA, "quran-ar.json"), encoding="utf-8"))
    if "tafsir" in only: build_tafsir(a.src, Q)
    if "meta" in only: build_meta(a.src)
    if "kids" in only: build_kids(a.src, Q)
    if "study" in only: build_study(a.src, Q)
    import subprocess, sys; subprocess.run([sys.executable, os.path.join(ROOT, "tools", "data_fixes.py")], check=True)
    print("done →", DATA)

if __name__ == "__main__": main()
