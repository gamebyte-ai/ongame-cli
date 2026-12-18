"""Build OnGame Play Black from independently generated and hand-authored contours."""
import json, unicodedata
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString

HERE = Path(__file__).resolve().parent
atlas = json.loads((HERE/'nb-glyphs.json').read_text())
glyphs = {}; metrics = {}; cmap = {}
def name(ch): return f'uni{ord(ch):04X}'
def getpen(): return TTGlyphPen(glyphs)
def save(ch,p,advance):
    g=p.glyph(); key=name(ch); glyphs[key]=g
    metrics[key]=(int(advance),min((z[0] for z in g.coordinates),default=0) if hasattr(g,'coordinates') else metrics[name(unicodedata.normalize('NFD',ch)[0])][1]); cmap[ord(ch)]=key
def place(p,d,x=0,y=0,sx=1,sy=1): parse_path(d,TransformPen(Cu2QuPen(p,1.1,reverse_direction=True),(sx,0,0,sy,x,y)))
def rect(x,y,w,h,r=14):
    return f'M{x+r} {y} H{x+w-r} Q{x+w} {y} {x+w} {y+r} V{y+h-r} Q{x+w} {y+h} {x+w-r} {y+h} H{x+r} Q{x} {y+h} {x} {y+h-r} V{y+r} Q{x} {y} {x+r} {y} Z'
def dot(x,y,d): return rect(x,y,d,d,d*.19)
def custom(ch,d,adv):
    p=getpen(); place(p,d); save(ch,p,adv)

glyphs['.notdef']=TTGlyphPen(None).glyph();metrics['.notdef']=(520,0)
for ch,(w,h,d) in atlas.items():
    if ch in 'acemnorsuvwxz': top,base=522,0
    elif ch in 'gpqy': top,base=522,-175
    elif ch=='j': top,base=728,-178
    elif ch=='i': top,base=728,0
    elif ch=='Q': top,base=704,-58
    elif ch=='t': top,base=667,0
    else: top,base=700,0
    sy=(top-base)/h
    sx=sy*.955
    if ch in 'Il': sx*=.84
    if ch in '!?': sx*=.88
    wid=int(w*sx); side=42 if ch in 'CTAVWYXrvwy' else 45
    if ch.isdigit(): adv=720; left=(adv-wid)//2
    elif ch in 'Il': adv=wid+104; left=52
    else: adv=wid+side*2; left=side
    p=getpen();place(p,d,left,top,sx,-sy)
    if ch=='l':
        # A slight rounded exit distinguishes lowercase l from the straight capital I.
        p=getpen()
        place(p,'M68 700 H194 Q213 700 213 680 V179 Q213 130 244 130 H266 Q281 130 281 114 V24 Q281 3 260 1 Q194 -7 151 1 Q51 20 51 137 V680 Q51 700 68 700 Z')
        adv=320
    save(ch,p,adv)

# Game UI symbols drawn to the same soft-square geometry as the lettering.
forms={
' ' : ('',310),'.':(dot(50,0,136),236),':':(dot(50,0,136)+' '+dot(50,361,136),236),
',':('M56 133 H174 Q184 133 184 119 V34 Q184 -2 159 -30 L108 -91 H48 Q30 -91 39 -75 L84 -9 H56 Q44 -9 44 7 V117 Q44 133 56 133 Z',220),
'-':(rect(40,280,334,100,15),414),'–':(rect(40,280,484,100,15),564),'—':(rect(40,280,670,100,15),750),
'+':('M250 565 H362 Q374 565 374 550 V401 H526 Q544 401 544 385 V277 Q544 261 526 261 H374 V111 Q374 95 358 95 H250 Q234 95 234 111 V261 H81 Q65 261 65 277 V385 Q65 401 81 401 H234 V550 Q234 565 250 565 Z',608),
'=':(rect(66,381,477,111,14)+' '+rect(66,167,477,111,14),608),
'/':('M176 10 H64 Q48 10 54 25 L306 686 Q310 699 327 699 H436 Q450 699 444 683 L193 23 Q189 10 176 10 Z',501),
"'":(rect(52,520,114,180,17),219),'’':('M57 700 H174 Q191 700 191 685 V582 Q191 548 169 524 L123 479 H66 Q48 479 59 494 L98 547 H57 Q43 547 43 563 V685 Q43 700 57 700 Z',227),
'"':(rect(48,520,112,180,16)+' '+rect(202,520,112,180,16),365),
'“':(rect(48,520,112,180,16)+' '+rect(202,520,112,180,16),365),
'”':(rect(48,520,112,180,16)+' '+rect(202,520,112,180,16),365),
'×':('M115 499 L195 578 Q204 587 214 578 L305 486 L395 578 Q405 588 414 578 L494 498 Q504 489 494 479 L404 389 L495 298 Q504 288 495 279 L414 198 Q404 188 395 198 L305 289 L214 198 Q204 188 195 198 L115 278 Q106 288 115 298 L206 389 L115 480 Q106 489 115 499 Z',610),
'%':('M190 2 H106 Q87 2 97 19 L534 686 Q541 699 557 699 H645 Q662 699 652 683 L213 14 Q206 2 190 2 Z M160 710 C239 710 283 655 283 575 C283 494 239 441 160 441 C81 441 36 494 36 575 C36 655 81 710 160 710 Z M160 620 C138 620 127 605 127 575 C127 547 138 532 160 532 C182 532 193 547 193 575 C193 605 182 620 160 620 Z M586 267 C665 267 711 213 711 131 C711 50 665 -4 586 -4 C507 -4 462 50 462 131 C462 213 507 267 586 267 Z M586 177 C564 177 553 163 553 131 C553 102 564 86 586 86 C609 86 620 102 620 131 C620 163 609 177 586 177 Z',750),
'₺':('M122 684 H248 Q267 684 267 665 V481 L479 588 Q500 599 500 579 V485 Q500 469 484 461 L267 351 V293 L478 400 Q500 411 500 391 V296 Q500 280 484 273 L267 161 V135 Q393 142 420 211 Q426 227 444 227 H554 Q573 227 570 211 Q532 0 252 0 H122 Q104 0 104 18 V102 L57 78 Q40 70 40 92 V184 Q40 199 57 208 L104 233 V291 L55 266 Q40 258 40 277 V373 Q40 388 57 398 L104 421 V667 Q104 684 122 684 Z',613),
'(' : ('M233 728 H337 Q354 728 346 710 Q239 510 239 286 Q239 69 346 -120 Q355 -136 337 -136 H233 Q219 -136 212 -126 Q79 42 79 286 Q79 538 212 715 Q219 728 233 728 Z',397),
}
forms['\u00a0']=forms[' ']
for ch,(path,adv) in forms.items():custom(ch,path,adv)
p=getpen()
place(p,forms['('][0],397,0,-1,1);save(')',p,397)
# More common UI punctuation; the source glyphs are from the same original atlas.
def composite(ch,base,marks=()):
    adv=metrics[name(base)][0]; p=getpen();p.addComponent(name(base),(1,0,0,1,0,0))
    for k,x,y in marks:p.addComponent(k,(1,0,0,1,x,y))
    save(ch,p,adv)
p=getpen();place(p,rect(53,0,172,520,20));save('ı',p,278)
for ch,source in [('¿','?'),('¡','!')]:
    ad=metrics[name(source)][0];p=getpen();p.addComponent(name(source),(-1,0,0,-1,ad,513));save(ch,p,ad)

# Reusable accent marks have contour holes only where explicitly authored.
marks={
 '\u0301': 'M-75 0 H32 Q45 0 54 12 L150 104 Q162 122 141 122 H28 Q16 122 10 113 L-83 19 Q-95 0 -75 0 Z',
 '\u0300': 'M74 0 H-32 Q-45 0 -54 12 L-150 104 Q-162 122 -141 122 H-28 Q-16 122 -10 113 L83 19 Q95 0 74 0 Z',
 '\u0308': dot(-145,0,107)+' '+dot(38,0,107),
 '\u0307': dot(-63,0,126),
 '\u0306': 'M-143 105 H-69 Q-57 105 -53 90 C-40 26 40 26 53 90 Q57 105 69 105 H143 Q158 105 154 91 C130 -38 -130 -38 -154 91 Q-158 105 -143 105 Z',
 '\u0302': 'M-161 0 H-81 L0 53 L81 0 H161 Q178 0 166 19 L60 123 H-60 L-166 19 Q-178 0 -161 0 Z',
 '\u0303': 'M-166 16 Q-143 112 -65 112 Q-20 112 23 89 Q78 57 105 93 H167 Q163 4 86 4 Q37 4 -5 25 Q-64 52 -92 15 Z',
 '\u0327': 'M-45 13 H55 L31 -57 Q102 -63 102 -114 Q102 -186 11 -186 Q-29 -186 -68 -172 Q-76 -169 -76 -159 V-123 Q-75 -115 -66 -116 Q-12 -132 2 -121 Q13 -108 -5 -100 H-68 Q-80 -100 -75 -88 Z',
}
for k,d in marks.items():
    p=getpen();place(p,d);save(k,p,0)
extended='ÇĞİÖŞÜçğıöşüÁÀÂÃÄÉÈÊËÍÌÎÏÑÓÒÔÕÚÙÛáàâãäéèêëíìîïñóòôõúùûýÿÝ'
for ch in extended:
    if ord(ch) in cmap:continue
    base,mark=unicodedata.normalize('NFD',ch);
    if base=='i':base='ı'
    ad=metrics[name(base)][0]
    y=0 if mark=='\u0327' else (742 if base.isupper() else 565)
    composite(ch,base,[(name(mark),ad//2,y)])

def copy_currency():
    # Dollar/euro are separately drawn so the game price labels need no other family.
    custom('$','M260 765 H353 V694 C459 677 530 620 541 539 H397 Q378 578 310 578 Q243 578 243 537 Q243 503 353 478 C491 445 560 380 560 270 C560 157 490 83 353 61 V-12 H260 V60 C133 78 51 149 42 254 H196 Q210 200 302 200 Q382 200 382 247 Q382 290 267 317 C128 349 68 408 68 516 C68 619 142 681 260 697 Z',599)
    custom('€','M535 689 L487 555 Q449 579 379 579 Q286 579 258 494 H441 L418 405 H233 V356 H405 L382 266 H248 Q273 168 375 168 Q438 168 485 197 L538 66 Q464 13 364 13 Q151 13 85 266 H35 V356 H72 V405 H35 V494 H87 Q146 735 369 735 Q464 735 535 689 Z',571)
copy_currency()

fb=FontBuilder(1000,isTTF=True)
fb.setupGlyphOrder(list(glyphs));fb.setupCharacterMap(cmap);fb.setupGlyf(glyphs)
# Composite bounding boxes must be known before setting the left sidebearing.
glyf=fb.font['glyf']
for k,g in glyphs.items():
    if g.numberOfContours:g.recalcBounds(glyf)
    metrics[k]=(metrics[k][0],getattr(g,'xMin',0))
fb.setupHorizontalMetrics(metrics)
fb.setupHorizontalHeader(ascent=1000,descent=-223,lineGap=30)
fb.setupNameTable({'familyName':'OnGame Play','styleName':'Black','uniqueFontIdentifier':'onGame-OnGamePlay-Black-v1.2','fullName':'OnGame Play Black','psName':'OnGamePlay-Black','version':'Version 1.200','description':'Original onGame game interface display face. NB3-led drawings with clean OpenType outlines.','manufacturer':'onGame'})
fb.setupOS2(version=4,sTypoAscender=1000,sTypoDescender=-223,sTypoLineGap=30,usWinAscent=1020,usWinDescent=235,usWeightClass=900,sxHeight=522,sCapHeight=700,fsSelection=0x80)
fb.setupPost()
pairs={'AV':-52,'AW':-43,'AY':-47,'VA':-52,'WA':-41,'YA':-51,'AT':-28,'Ta':-44,'To':-48,'Te':-42,'Tu':-33,'Ty':-38,'Yo':-42,'Ye':-35,'Vo':-33,'Ve':-32,'Wo':-26,'LT':-48,'LV':-33,'LY':-40,'PA':-34,'FA':-34,'T.':-40,'V.':-37,'Y.':-40,'Wa':-28,'rv':-15}
fea='languagesystem DFLT dflt; languagesystem latn dflt; languagesystem latn TRK; feature kern {\n'
for pair,value in pairs.items():fea+=f'  pos {name(pair[0])} {name(pair[1])} {value};\n'
addOpenTypeFeaturesFromString(fb.font,fea+'} kern;')
fb.font['head'].created=fb.font['head'].modified=3869827200
fb.save(HERE/'ongame-play-v1.ttf')
print(len(cmap),'characters,',len(pairs),'kerning pairs')
