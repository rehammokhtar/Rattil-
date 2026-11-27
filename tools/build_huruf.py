#!/usr/bin/env python3
"""يولّد data/huruf.json: أمثلة قرآنية لكل حرف مع كل حركة (لتعليم الحروف في ركن الأطفال).
الصيغة: {حرف: {مفتاح_الحركة: [سورة, آية, رقم_الكلمة_من_1, نص_الكلمة, رقم_مقطع_الحرف]}}
التشغيل من جذر المستودع بعد build_data.py:  python3 tools/build_huruf.py
"""
import os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import json, re
Q=json.load(open('data/quran-ar.json',encoding='utf-8'))
MARK=re.compile(r'[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]')
WAQF=re.compile(r'[ۖ-ۜ]')
ODD=re.compile(r'[ـۧ۟ۥۦٰۭٓۢ]')
def clusters(w):
    out=[]
    for ch in w:
        if MARK.match(ch) and out:
            out[-1]['t']+=ch
            if not WAQF.match(ch): out[-1]['m']+=ch
        else: out.append({'b':ch,'m':'','t':ch})
    return out
F,K,D='َ','ِ','ُ'; SH='ّ'
TF='ًࣰٗ'; TK='ٍࣲٖ'; TD='ٌࣱٞ'
LET=list("ابتثجحخدذرزسشصضطظعغفقكلمنهوي")
def base_ok(L,b): return b in "أإء" if L=="ا" else b==L
def exact(c,marks): return sorted(c['m'])==sorted(marks)
T={
 'f': (lambda cl,i: exact(cl[i],F), True), 'k': (lambda cl,i: exact(cl[i],K) and i<len(cl)-1, True), 'd': (lambda cl,i: exact(cl[i],D) and i<len(cl)-1, True),
 's': (lambda cl,i: i>0 and (exact(cl[i],'ۡ') or exact(cl[i],'ْ')), False),
 'sh':(lambda cl,i: i>0 and exact(cl[i],SH+F), False),
 'tf':(lambda cl,i: any(exact(cl[i],x) for x in TF) and (i==len(cl)-1 or (i==len(cl)-2 and cl[-1]['b'] in 'اى' and cl[-1]['m']=='')), False),
 'tk':(lambda cl,i: any(exact(cl[i],x) for x in TK) and i==len(cl)-1, False),
 'td':(lambda cl,i: any(exact(cl[i],x) for x in TD) and i==len(cl)-1, False),
 'ma':(lambda cl,i: exact(cl[i],F) and i+1<len(cl) and cl[i+1]['b']=='ا' and cl[i+1]['m']=='', False),
 'my':(lambda cl,i: exact(cl[i],K) and i+1<len(cl) and cl[i+1]['b']=='ي' and cl[i+1]['m']=='', False),
 'mw':(lambda cl,i: exact(cl[i],D) and i+1<len(cl) and cl[i+1]['b']=='و' and cl[i+1]['m']=='', False),
}
order=[1]+list(range(114,77,-1))+list(range(77,66,-1))+list(range(66,1,-1))
JA=set([1]+list(range(67,115)))
out={}; missing=[]
for L in LET:
    out[L]={}
    for k,(test,prefStart) in T.items():
        if L=='ا' and k in ('ma','my','mw','sh'): continue
        best=None
        for s in order:
            for a,v in enumerate(Q[s-1]['v'],1):
                for wi,w in enumerate(v.split(' ')):
                    cl=clusters(w); odd=1 if ODD.search(w) else 0
                    for i,c in enumerate(cl):
                        if base_ok(L,c['b']) and test(cl,i):
                            score=(odd, 0 if s in JA else 1, 0 if (not prefStart or i==0) else 1, len(cl))
                            if best is None or score<best[0]: best=(score,[s,a,wi+1,w,i])
        if best: out[L][k]=best[1]
        else: missing.append(L+':'+k)
json.dump(out,open('data/huruf.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print('missing:',missing)

