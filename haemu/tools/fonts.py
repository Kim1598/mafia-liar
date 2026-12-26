#!/usr/bin/env python3
# 화면 글자에 쓰인 글자만 남겨 글꼴을 작게 만든다: fonts.py <글꼴 폴더>
import sys, glob, os, re
from fontTools import subset
from fontTools.ttLib import TTFont
F = sys.argv[1]; H = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = H + '/assets/f'; os.makedirs(O, exist_ok=True)
t = ''.join(open(p, encoding='utf8').read() for p in glob.glob(H + '/js/*.js') + [H + '/index.html']); used = set(re.findall('[가-힣ㄱ-ㅎㅏ-ㅣ]', t))
# 이름에 자주 쓰는 글자도 넣어 둔다
names = '김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진지현준서연수영호경은희미선재훈상철동규혜정아나라마바사자카타파하별달꽃비눈봄여름가을겨울곰돌이토끼고양강아지왕짱님친구형누나언니오빠엄마아빠대장용사전설신준우도윤시우하준주원예준지호지후서준건우우진선우민재현우유준정우승우승현시윤준혁은우지환승민지우유찬윤우민준이준은찬예성시현지훈서진하율서윤서연지유하은하윤민서지민윤서채원수아지아지윤다은은서예은수빈소율예린지원소윤지안채은하린유진'
base = ''.join(map(chr, range(32, 127))) + '·…–‘’“”×→←↑↓%'
def mk(src, dst, txt):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'tnum', 'palt'] if 'title' not in dst else []; o.hinting = False; o.desubroutinize = True; o.name_IDs = [1, 2, 13, 14]
    f = TTFont(f'{F}/{src}'); s = subset.Subsetter(o); s.populate(text=txt); s.subset(f); f.flavor = 'woff2'; f.save(f'{O}/{dst}'); print(dst, os.path.getsize(f'{O}/{dst}') // 1024, 'KB', len(set(txt)))
mk('SongMyung-Regular.ttf', 'title.woff2', '해무승리패배시작공수교대무승부 ')
al = base + ''.join(sorted(used | set(names))); mk('GothicA1-Medium.ttf', 'm.woff2', al); mk('GothicA1-Black.ttf', 'b.woff2', al)
