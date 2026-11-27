#!/usr/bin/env python3
"""فحص شهري للمصادر وتحديث بيانات «رتّل» تلقائيًا (يُشغَّل من GitHub Actions).
1) التفسير الميسر الصوتي على IslamHouse: يبحث عن سور جديدة غير الموجودة في data/tfa.json،
   ويتحقق أن لكل آية ملفًا (الأولى والأخيرة موجودتان، وما بعد الأخيرة غير موجود)، ثم يضيف نص الميسر لها.
2) «ما لا يسع أطفال المسلمين جهله»: يعيد توليد data/kidsenc.json.
3) عند أي تغيير: يرفع رقم VERSION في sw.js ليصل التحديث للمستخدمين.
لا يُضاف شيء لا يجتاز التحقق؛ وأي خطأ يُفشل الفحص فيصل تنبيه من GitHub.
"""
import json, os, re, subprocess, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); DATA = os.path.join(ROOT, "data")
BASE = "https://d1.islamhouse.com/data/ar/ih_sounds/group/tafceer-moyassr-ayat/"
UA = {"User-Agent": "Mozilla/5.0 (rattil source check)"}
NAMES = ("alfatihah albaqarah alimran annisa almaidah alanam alaraf alanfal attaubah yunus hud yusuf arrad ibrahim alhijr annahl alisraa alkahf "
 "maryam taha alanbiya alhajj almuminun annur alfurqan ashshuara annaml alqasas alankabut arrum luqman assajdah alahzab saba fatir yasin assaffat "
 "sad azzumar ghafir fussilat ashshura azzukhruf addukhan aljathiyah alahqaf muhammad alfath alhujurat qaf adhdhariyat attur annajm alqamar arrahman "
 "alwaqiah alhadid almujadilah alhashr almumtahanah assaff aljumuah almunafiqun attaghabun attalaq attahrim almulk alqalam alhaqqah almaarij nuh aljinn "
 "almuzzammil almuddaththir alqiyamah alinsan almursalat annaba annaziat abasa attakwir alinfitar almutaffifin alinshiqaq alburuj attariq alala alghashiyah "
 "alfajr albalad ashshams allail adduha ashsharh attin alalaq alqadr albayyinah azzalzalah aladiyat alqariah attakathur alasr alhumazah alfil quraish "
 "almaun alkauthar alkafirun annasr almasad alikhlas alfalaq annas").split()
SUBS = [("ah", "a"), ("a", "ah"), ("th", "s"), ("dhdh", "zz"), ("dh", "z"), ("au", "aw"), ("aw", "au"), ("ai", "ay"), ("ay", "ai"), ("iy", "i"), ("yy", "y"),
        ("kauthar", "kawthar"), ("allail", "allayl"), ("quraish", "quraysh"), ("alala", "alaala"), ("alinsan", "addahr"), ("almasad", "allahab"),
        ("ashsharh", "alinshirah"), ("yasin", "yaseen"), ("ghafir", "almumin"), ("aladiyat", "aladiyaat"), ("annaziat", "annaziaat")]
def variants(n):
    v = {n}
    for _ in range(2):
        for x in list(v):
            for a, b in SUBS:
                if a in x: v.add(x.replace(a, b, 1))
    return sorted(v, key=lambda x: (x != n, x))
def exists(url):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers={**UA, "Range": "bytes=0-10"}), timeout=30); return r.status in (200, 206)
    except Exception: return False
def get(url): return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode("utf-8")
def strip_intro(t):
    if "[التفسير]" in t: return t.split("[التفسير]", 1)[1].strip()
    if t.startswith("تسمية السورة"):
        ps = [p.strip() for p in t.split("\n\n") if p.strip()]
        last = max(i for i, p in enumerate(ps) if p.startswith("•") or p in ("تسمية السورة", "من مقاصد السورة"))
        return "\n\n".join(ps[last + 1:]).strip()
    return t
def main():
    changed = []
    Q = json.load(open(os.path.join(DATA, "quran-ar.json"), encoding="utf-8"))
    tfa_p = os.path.join(DATA, "tfa.json"); tfa = json.load(open(tfa_p))
    for s in range(1, 115):
        if str(s) in tfa or s == 1: continue
        n = len(Q[s - 1]["v"]); url = lambda g, a: f"{BASE}ar-{s:03d}-{g}/ar-{a:03d}-tafceer-{g}.mp3"
        for g in variants(NAMES[s - 1]):
            if exists(url(g, 1)):
                if exists(url(g, n)) and not exists(url(g, n + 1)):
                    m = sorted(json.loads(get(f"https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/ar-tafsir-muyassar/{s}.json")), key=lambda x: x["ayah"])
                    assert [x["ayah"] for x in m] == list(range(1, n + 1)), s
                    out, prev = [], None
                    for x in m:
                        t = strip_intro(x["text"].strip()); assert t and "مقاصد السورة" not in t, (s, x["ayah"])
                        out.append("" if t == prev else t); prev = t
                    json.dump({"t": out}, open(os.path.join(DATA, "muyassar", f"{s}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
                    tfa[str(s)] = g; changed.append(f"tafsir audio: surah {s}")
                else: print(f"surah {s}: files incomplete for '{g}', skipped")
                break
    if any(c.startswith("tafsir") for c in changed):
        json.dump({k: tfa[k] for k in sorted(tfa, key=int)}, open(tfa_p, "w"), separators=(",", ":"))
    before = open(os.path.join(DATA, "kidsenc.json"), encoding="utf-8").read()
    subprocess.run([sys.executable, os.path.join(ROOT, "tools", "build_kidsenc.py")], check=True)
    if open(os.path.join(DATA, "kidsenc.json"), encoding="utf-8").read() != before: changed.append("kids seerah/tafsir")
    if changed:
        sw = os.path.join(ROOT, "sw.js"); t = open(sw).read()
        t = re.sub(r'rattil-v(\d+)', lambda m: f"rattil-v{int(m.group(1)) + 1}", t, count=1); open(sw, "w").write(t)
    print("changes:", changed or "none")
if __name__ == "__main__": main()
