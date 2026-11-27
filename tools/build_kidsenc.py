#!/usr/bin/env python3
"""يولّد data/kidsenc.json من منصة «ما لا يسع أطفال المسلمين جهله» (kids.islamenc.com)
— جمعية خدمة المحتوى الإسلامي باللغات (القائمون على IslamHouse وموسوعة القرآن الكريم).
يأخذ قسمي السيرة النبوية (30) والتفسير (40): السؤال والجواب ورقم الملف الصوتي
(الصوت يُشغَّل من موقعهم: https://kids.islamenc.com/assets/audios/ar/<id>.mp3).
التشغيل:  python3 tools/build_kidsenc.py
"""
import json, os, re, html, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=60).read().decode("utf-8", "ignore")
def clean(t):
    t = re.sub(r"<br\s*/?>|</p>", "\n", t); t = html.unescape(re.sub(r"<[^>]+>", "", t))
    return "\n".join(l.strip() for l in t.splitlines() if l.strip())
def cat(n):
    s = get(f"https://kids.islamenc.com/ar/browse/category/{n}"); out = []
    for blk in s.split('<div class="collapse-item">')[1:]:
        q = re.search(r'class="question-span">(.*?)</span>', blk, re.S); au = re.search(r"playAudio\(event,this,'(\d+)'\)", blk)
        body = re.search(r'<div class="card card-body">(.*?)<a onclick="share', blk, re.S)
        if not q or not body: continue
        qt = re.sub(r"^\s*س\s*[\d٠-٩]+\s*[:\-–]\s*", "", clean(q.group(1)))
        at = re.sub(r"^\s*ج\s*[\-–:]\s*", "", clean(body.group(1)))
        out.append({"q": qt, "a": at, "au": au.group(1) if au else ""})
    return out
seera, tafsir = cat(30), cat(40)
SUR = {"الفاتحة": 1, "الزلزلة": 99, "العاديات": 100, "القارعة": 101, "التكاثر": 102, "العصر": 103, "الهمزة": 104, "الفيل": 105, "قريش": 106,
       "الماعون": 107, "الكوثر": 108, "الكافرون": 109, "النصر": 110, "المسد": 111, "الإخلاص": 112, "الفلق": 113, "الناس": 114}
tf = {}
for x in tafsir:
    m = re.search(r"(?:سورة\s+)?(" + "|".join(SUR) + r")", x["q"])
    if m: tf[str(SUR[m.group(1)])] = {"a": x["a"], "au": x["au"]}
assert len(seera) >= 30 and len(tf) == 17, (len(seera), len(tf))
json.dump({"src": "ما لا يسع أطفال المسلمين جهله — kids.islamenc.com", "seera": seera, "tafsir": tf},
          open(os.path.join(ROOT, "data", "kidsenc.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("seera", len(seera), "tafsir", len(tf))
