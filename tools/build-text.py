"""ממיר את ספר תהילים מ-Open Scriptures Hebrew Bible (WLC) לקובץ JSON לקריאה.

- משאיר ניקוד, מסיר טעמי מקרא, מתג וסימני עזר.
- קרי וכתיב: הקרי מוצג בטקסט, הכתיב נשמר בסוגריים מסומנים \u0001...\u0002.
- שימוש: python3 -I build-text.py <Ps.xml> <out.json>
"""
import json, re, sys
import xml.etree.ElementTree as ET

NS = '{http://www.bibletechnologies.net/2003/OSIS/namespace}'
STRIP = re.compile('[֑-ֽֿ֯׀׃-׆/]')

def clean(s):
    return STRIP.sub('', s).strip()

def verse_text(v):
    out = []  # tokens; '־' glue
    def add_word(w):
        if out and out[-1].endswith('־'):
            out[-1] += w
        else:
            out.append(w)
    for el in v:
        tag = el.tag.replace(NS, '')
        if tag == 'w':
            add_word(clean(''.join(el.itertext())))
        elif tag == 'seg':
            t = el.get('type')
            if t == 'x-maqqef':
                out[-1] += '־'
            elif t == 'x-sof-pasuq':
                out[-1] += '׃'
        elif tag == 'note' and el.get('type') == 'variant':
            rdg = el.find(NS + 'rdg')
            if rdg is None or rdg.get('type') != 'x-qere':
                continue
            cw = el.find(NS + 'catchWord')
            ketiv_n = len(clean(cw.text or '').split()) if cw is not None and cw.text else 0
            ketiv = [out.pop() for _ in range(ketiv_n)][::-1]
            glue = ''
            if ketiv and ketiv[-1].endswith('־'):
                glue = '־'; ketiv[-1] = ketiv[-1][:-1]
            qere = ' '.join(clean(''.join(w.itertext())) for w in rdg.findall(NS + 'w'))
            mark = '\u0001' + ' '.join(ketiv) + '\u0002' if ketiv else ''
            add_word(qere + mark + glue)
    return ' '.join(out)

root = ET.parse(sys.argv[1]).getroot()
chapters = []
for ch in root.iter(NS + 'chapter'):
    chapters.append([verse_text(v) for v in ch.iter(NS + 'verse')])
assert len(chapters) == 150, len(chapters)
json.dump(chapters, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
