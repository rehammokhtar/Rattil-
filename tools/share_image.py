# يولّد icons/share.png (صورة المشاركة). الاستخدام من جذر المستودع:
#   python3 tools/share_image.py <مجلد فيه fonts/ReemKufi.ttf و fonts/Plex.ttf>
# الخطوط من github.com/google/fonts: ofl/reemkufi و ofl/ibmplexsansarabic (IBMPlexSansArabic-Medium.ttf)
import sys, math
from PIL import Image, ImageDraw, ImageFont
S=sys.argv[1]; W,H=1200,630
LAPIS=(31,79,143); GOLD=(216,180,90); CREAM=(246,239,216); INK=(27,32,38)
im=Image.new("RGB",(W,H),LAPIS); d=ImageDraw.Draw(im)
def F(path,size,w=None):
    f=ImageFont.truetype(path,size)
    if w: f.set_variation_by_axes([w])
    return f
kufi=S+"/fonts/ReemKufi.ttf"; plex=S+"/fonts/Plex.ttf"
cx,cy,r=200,200,125
for rot in (0,45):
    d.polygon([(cx+r*math.cos(math.radians(rot+45+90*k)),cy+r*math.sin(math.radians(rot+45+90*k))) for k in range(4)],fill=GOLD)
d.ellipse([cx-r*.45,cy-r*.45,cx+r*.45,cy+r*.45],fill=LAPIS); d.ellipse([cx-r*.25,cy-r*.25,cx+r*.25,cy+r*.25],fill=CREAM)
for x in range(0,W,22): d.rectangle([x,0,x+10,8],fill=GOLD)
R=1140
T=lambda xy,t,f,fill,anchor="rs": d.text(xy,t,font=f,fill=fill,anchor=anchor,direction="rtl",language="ar")
T((R,138),"رتّل",F(kufi,120,700),(255,255,255))
T((R,190),"تطبيق مجاني لتعلّم القرآن الكريم",F(plex,34),CREAM)
y=248
for t in ["المصحف والتفسير وأسباب النزول","الاستماع للحصري ودروس التجويد","تسميع بالميكروفون مع تصحيح آلي"]:
    T((R,y),t,F(plex,31),(255,255,255)); d.rectangle([R+14,y-19,R+24,y-9],fill=GOLD); y+=46
top=380
d.rectangle([0,top,W,H],fill=CREAM); d.rectangle([0,top,W,top+6],fill=GOLD)
T((R,top+52),"التثبيت كتطبيق في ٣ خطوات",F(kufi,36,700),LAPIS)
steps=[("١","فتح الرابط في متصفح كروم",False),("٢","الضغط على قائمة النقاط الثلاث",True),("٣","اختيار «تثبيت التطبيق»",False)]
colw=(W-60)//3; sy=top+108; f25=F(plex,25)
for i,(n,t,dots) in enumerate(steps):
    xr=R-i*colw
    d.ellipse([xr-44,sy-22,xr,sy+22],fill=LAPIS)
    d.text((xr-22,sy+2),n,font=F(plex,30),fill=(255,255,255),anchor="mm",language="ar")
    T((xr-56,sy+12),t,f25,INK)
    if dots:
        bb=d.textbbox((xr-56,sy+12),t,font=f25,anchor="rs",direction="rtl",language="ar"); x=bb[0]-14
        for k in (-9,0,9): d.ellipse([x-3,sy-2+k-3,x+3,sy-2+k+3],fill=INK)
# سطر الآيفون
iy=sy+60; f22=F(plex,23)
seg1="على الآيفون: من سفاري ← زر المشاركة"; seg2="← «إضافة إلى الشاشة الرئيسية»"
T((R,iy),seg1,f22,INK)
bb=d.textbbox((R,iy),seg1,font=f22,anchor="rs",direction="rtl",language="ar")
ix=bb[0]-24
# أيقونة المشاركة: مربع مفتوح وسهم لأعلى
d.line([(ix-9,iy-14),(ix-9,iy+2),(ix+9,iy+2),(ix+9,iy-14)],fill=INK,width=3)
d.line([(ix,iy-24),(ix,iy-6)],fill=INK,width=3); d.line([(ix-6,iy-18),(ix,iy-24),(ix+6,iy-18)],fill=INK,width=3)
T((ix-22,iy),seg2,f22,INK)
d.text((W//2,H-18),"rehammokhtar.github.io/Rattil-",font=F(plex,26),fill=LAPIS,anchor="ms")
im.save("icons/share.png")
