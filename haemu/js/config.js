// 해무 — 무기, 요원, 경제, 라운드 규칙
// 클로드 링크 안에서 열렸는가: 그 안에서는 기기끼리 잇는 길이 막혀 있고 .bin 파일이 손님에게 가지 않는다
export const CLOSED = typeof window !== 'undefined' && typeof location !== 'undefined' && (!!window.claude || /claude/.test(location.hostname + ' ' + Array.from(location.ancestorOrigins || []).join(' ')));
export const TEAM = [
  { id: 0, name: '밀물', role: '공격', color: '#ff8a5c', hex: 0xff8a5c },
  { id: 1, name: '방파제', role: '수비', color: '#58c7c0', hex: 0x58c7c0 },
];

// rate 초당 발사, spread 정지 조준 오차(라디안), run 이동 중 오차, kick 반동(도), falloff [거리, 배율]
export const WEAPONS = {
  hook:   { name: '칼', kind: 'melee', slot: 3, price: 0, dmg: 55, head: 1, rate: 1.9, auto: 1, range: 2.5, speed: 1.12, desc: '등 뒤에서 크게 벱니다' },
  pebble: { name: '몽돌', kind: 'pistol', slot: 2, price: 0, dmg: 27, head: 3, leg: .85, mag: 12, res: 36, rate: 6.4, auto: 0, reload: 1.6, spread: .005, run: .03, kick: 1.0, climb: 1.6, speed: 1.04, loud: 34, falloff: [[22, .82], [40, .68]], desc: '기본 권총' },
  bolt:   { name: '벼락', kind: 'pistol', slot: 2, price: 800, dmg: 54, head: 2.8, leg: .85, mag: 6, res: 24, rate: 3.4, auto: 0, reload: 2.1, spread: .0035, run: .04, kick: 2.8, climb: 3, speed: 1.02, loud: 46, pen: 1, falloff: [[28, .86]], desc: '한 발이 묵직한 권총' },
  ripple: { name: '파랑', kind: 'smg', slot: 1, price: 1600, dmg: 25, head: 2.6, leg: .85, mag: 30, res: 90, rate: 13.2, auto: 1, reload: 2.0, spread: .009, run: .021, kick: .5, climb: 5, speed: 1.02, loud: 36, falloff: [[16, .84], [32, .7]], desc: '움직이며 빠르게' },
  gravel: { name: '자갈', kind: 'shotgun', slot: 1, price: 1500, dmg: 13, head: 1.7, leg: .85, pellets: 11, mag: 6, res: 24, rate: 1.7, auto: 0, reload: 2.6, spread: .052, run: .02, kick: 3.4, climb: 3, speed: 1, loud: 44, falloff: [[8, .72], [14, .42]], desc: '근접 산탄총' },
  rapids: { name: '여울', kind: 'burst', slot: 1, price: 2100, dmg: 34, head: 2.9, leg: .85, mag: 24, res: 72, rate: 2.6, burst: 3, burstRate: 15, auto: 1, reload: 2.2, spread: .004, run: .042, kick: .8, climb: 3, speed: .98, loud: 44, falloff: [[34, .88]], desc: '3점사 소총' },
  swell:  { name: '너울', kind: 'rifle', slot: 1, price: 2900, dmg: 39, head: 4, leg: .85, mag: 25, res: 75, rate: 9.6, auto: 1, reload: 2.4, spread: .0036, run: .05, kick: .78, climb: 8, speed: .97, loud: 50, pen: 1, desc: '멀리서도 묵직하게' },
  dawn:   { name: '새벽', kind: 'rifle', slot: 1, price: 2900, dmg: 35, head: 125 / 35, leg: .85, mag: 30, res: 90, rate: 11, auto: 1, reload: 2.4, spread: .0032, run: .048, kick: .6, climb: 6.6, speed: .97, loud: 24, quiet: 1, pen: 1, falloff: [[24, .87, 3.9], [42, .78, 3.9]], desc: '소리가 작은 소총' },
  beacon: { name: '등대', kind: 'sniper', slot: 1, price: 4600, dmg: 145, head: 1.75, leg: .8, mag: 5, res: 15, rate: .78, auto: 0, reload: 3.3, spread: .04, ads: .0002, run: .12, kick: 5, climb: 5, speed: .88, zoom: 4, loud: 70, pen: 1, desc: '조준경 저격총' },
};
// 배낭 속 스킨: 생김새와 소리만 다르고 성능은 같다. { 총: { 스킨: { 이름, 설명, 마지막 모션 } } }
export const SKINS = {
  pebble: { moon: { name: '달항아리', desc: '눈처럼 흰 백자에 푸른 매화. 가야금과 종이 울립니다', fin: '달맞이', tell: '두 사발이 맞붙어 항아리가 되고, 보름달로 떠올라 구름에 듭니다' },
    mask: { name: '하회탈', desc: '웃는 탈과 오색 천. 태평소와 장구가 어깨춤을 부릅니다', fin: '탈춤 한마당', tell: '춤꾼이 박자마다 탈을 바꿔 쓰고, 절한 뒤 걸어 나갑니다' } },
  bolt: { tiger: { name: '까치호랑이', desc: '민화 속 호랑이와 까치. 태평소와 꽹과리가 울립니다', fin: '호랑이의 포효', tell: '호랑이가 크게 포효한 뒤 족자에 담기고, 까치가 물고 갑니다' },
    fire: { name: '쥐불놀이', desc: '불씨가 새는 깡통과 정월 밤하늘. 징과 불길 소리가 납니다', fin: '달집 태우기', tell: '불깡통이 점점 빨리 돌다 달집에 옮겨붙고, 불씨로 사그라듭니다' } },
  ripple: { turtle: { name: '거북선', desc: '용머리와 거북 등딱지. 나각과 북, 포가 울립니다', fin: '거북선 출정', tell: '거북선이 파도를 타고 들어와 포를 쏘고, 안개 속으로 떠납니다' },
    dancheong: { name: '단청', desc: '궁궐 처마의 오색 연꽃. 편종과 박이 울립니다', fin: '연꽃 만다라', tell: '목탁에 맞춰 연꽃이 겹겹이 피고, 물방울 하나로 끝납니다' } },
  gravel: { goblin: { name: '도깨비방망이', desc: '울퉁불퉁한 방망이와 도깨비불. 뚝딱 소리에 엽전이 쏟아집니다', fin: '금 나와라 뚝딱', tell: '도깨비가 뚝딱 엽전을 쏟아 놓고, 감투를 쓰고 사라집니다' },
    jangseung: { name: '장승', desc: '마을을 지키는 두 장승과 솟대. 묵직한 북이 울립니다', fin: '장승의 호령', tell: '두 장승이 땅을 뚫고 나와 호통치고, 다시 땅속으로 들어갑니다' } },
  rapids: { fan: { name: '꽃부채', desc: '모란을 수놓은 부채춤. 장구와 해금이 울립니다', fin: '꽃부채 만개', tell: '부채가 차례로 펴져 꽃이 되었다가, 탁 소리와 함께 접힙니다' },
    jogak: { name: '조각보', desc: '자투리 비단을 이은 보자기와 복주머니. 가야금이 튕깁니다', fin: '복주머니', tell: '조각이 한 장씩 이어져 복주머니가 되고, 복을 쏟고 사라집니다' } },
  swell: { celadon: { name: '고려청자', desc: '비취빛 유약에 새긴 구름과 학. 편경과 대금이 울립니다', fin: '운학 비상', tell: '물레 위에서 청자가 빚어지고, 맑게 울리면 학들이 날아갑니다' },
    najeon: { name: '나전봉황', desc: '먹빛 옻칠에 새긴 자개 봉황. 생황과 방울이 울립니다', fin: '봉황 강림', tell: '자개가 하나씩 맞춰져 봉황이 되고, 날갯짓 뒤에 함이 닫힙니다' } },
  dawn: { champ: { name: '천하제일', desc: '우승을 기념하는 옻칠과 금장식. 북과 관악이 울립니다', fin: '청룡 승천', tell: '청룡이 여의주를 물고 하늘로 오르고, 금비늘 한 장이 남습니다' },
    ilwol: { name: '일월오봉도', desc: '임금 뒤에 치던 병풍. 대취타가 울립니다', fin: '해와 달이 뜨는 자리', tell: '병풍이 펴지며 해와 달이 뜨고, 박 소리에 다시 접힙니다' } },
  beacon: { hunt: { name: '고구려 수렵도', desc: '무덤 벽화 속 사냥꾼과 산. 뿔나팔과 말발굽이 울립니다', fin: '주마등 수렵도', tell: '벽화 속 사냥꾼이 해를 쏘아 맞히고, 멀리 달려 사라집니다' },
    star: { name: '천문도', desc: '밤하늘 별자리를 새긴 남빛. 별이 우는 소리가 납니다', fin: '별이 지는 밤', tell: '별마다 한 음씩 울리며 이어지고, 별똥별 뒤에 하나씩 꺼집니다' } },
  hook: { jade: { name: '은장도', desc: '은빛 날과 옥 자루, 삼작노리개. 맑은 옥 소리가 납니다', fin: '매듭 풀이', tell: '세 번 스치고 고요해진 뒤, 매듭이 풀리며 칼집에 찰칵 듭니다' },
    blaze: { name: '도깨비불', desc: '밤빛 날에 타오르는 푸른 불. 낮은 휘파람이 맴돕니다', fin: '도깨비불 행렬', tell: '푸른 불이 걸어와 크게 한 번 웃고, 후 불면 하나씩 꺼집니다' },
    frost: { name: '서리꽃', desc: '속이 비치는 얼음 날과 눈꽃. 얼음이 우는 소리가 납니다', fin: '눈꽃', tell: '성에가 번져 눈꽃이 피고, 와장창 깨진 뒤 눈만 내립니다' } },
};
// 낀 스킨들의 이름표('총_스킨')
export const skinKeys = s => Object.keys(s || {}).map(w => w + '_' + s[w]);
export const cleanSkin = o => { const r = {}; if (o && typeof o === 'object') for (const w of Object.keys(SKINS)) if (typeof o[w] === 'string' && Object.hasOwn(SKINS[w], o[w])) r[w] = o[w]; return r; };
export const gunKey = (w, s) => s && s[w] ? w + '_' + s[w] : w;
export const BAG = ['hook', 'pebble', 'bolt', 'ripple', 'gravel', 'rapids', 'swell', 'dawn', 'beacon']; // 배낭에 보이는 차례
export const SHOP = ['pebble', 'bolt', 'ripple', 'gravel', 'rapids', 'swell', 'dawn', 'beacon'];
export const ARMOR = { light: { name: '가벼운 갑옷', price: 400, v: 25 }, heavy: { name: '무거운 갑옷', price: 1000, v: 50 } };

// 요원 여덟 명. t는 늘 켜져 있는 특성, q와 e는 라운드마다 구매, x는 궁극기(점수 필요). tag는 구매창에 붙는 핵심 숫자로, 아래 SKILL과 sim.js의 값과 같아야 한다
// cd: 1번 스킬을 다 쓴 뒤 하나가 다시 채워지기까지 걸리는 시간(초). 판을 크게 바꾸는 스킬일수록 길다 (30~50)
export const OPS = {
  haena: { name: '해나', title: '안개지기', color: '#7fd4d9', hex: 0x7fd4d9, line: '안개로 길을 가리고 전장을 나눈다',
    t: { id: 'mist', s: '안개에서 8% 빠름', name: '안개 걸음', desc: '안개 속에 있는 동안과 나온 뒤 2초 동안 8% 빨라지고 발소리가 나지 않는다' },
    q: { id: 'fog', name: '안개등', price: 150, max: 2, free: 1, cd: 40, desc: '던진 자리에 둥근 안개를 피워 앞을 가린다. 바닥의 불도 끈다', tag: ['15초', '지름 8m'] },
    e: { id: 'veil', name: '물비늘 장막', price: 300, max: 1, desc: '앞으로 길게 뻗는 안개벽을 세운다. 뚫고 지나온 적은 잠깐 드러난다', tag: ['12초', '길이 22m', '1초 드러남'] },
    x: { id: 'tide', name: '만조', pts: 7, desc: '넓은 해무를 불러온다. 우리 편은 안에서 적의 윤곽을 본다', tag: ['12초', '지름 19m'] } },
  doyun: { name: '도윤', title: '불씨지기', color: '#ff9a4d', hex: 0xff9a4d, line: '눈을 멀게 하고 가장 먼저 들어간다',
    t: { id: 'kiln', s: '불과 눈부심 절반', name: '불에 익은 몸', desc: '불에 절반만 다치고, 눈부심도 절반 만에 풀린다' },
    q: { id: 'wisp', name: '도깨비불', price: 250, max: 2, free: 1, cd: 50, desc: '휘어 날아가 터지는 빛. 본 적의 눈을 멀게 한다. 우리 편은 짧게 부시다', tag: ['최대 2.2초', '30m 안'] },
    e: { id: 'ember', name: '잉걸', price: 250, max: 1, desc: '던진 바닥에 불을 깔아 자리를 비우게 한다. 서리도 녹인다', tag: ['6.5초', '1초에 30 피해'] },
    x: { id: 'comet', name: '불꽃놀이', pts: 7, desc: '불꽃 세 발을 앞쪽에 차례로 떨어뜨린다', tag: ['한 발 135 피해', '42m까지'] } },
  sea: { name: '세아', title: '북재비', color: '#c9a2ff', hex: 0xc9a2ff, line: '울림으로 벽 너머를 읽는다',
    t: { id: 'ears', s: '달리는 적이 귀로 보임', name: '밝은 귀', desc: '14m 안에서 달리는 적의 발소리가 벽 너머로 물결처럼 보인다' },
    q: { id: 'drum', name: '울림북', price: 250, max: 2, free: 1, cd: 45, desc: '던진 북이 두 번 울려, 북에서 보이는 적의 위치를 알린다', tag: ['19m 안', '1초씩'] },
    e: { id: 'bell', name: '방울줄', price: 200, max: 2, desc: '바닥에 방울을 숨긴다. 밟은 적은 느려지고 드러난다', tag: ['3초', '15 피해'] },
    x: { id: 'bigdrum', name: '큰북', pts: 7, desc: '세 번의 큰 울림으로 모든 적의 위치를 드러낸다', tag: ['맵 전체', '2초마다'] } },
  mujin: { name: '무진', title: '바람꾼', color: '#9ddc7a', hex: 0x9ddc7a, line: '바람을 타고 빈틈을 찌르고 동료를 돌본다',
    t: { id: 'feet', s: '늘 4% 빠름', name: '바람발', desc: '늘 4% 빠르고, 느려지는 정도도 절반만 받는다' },
    q: { id: 'gale', name: '바람길', price: 200, max: 2, free: 1, cd: 35, desc: '움직이던 쪽으로 짧고 빠르게 내달린다', tag: ['4m', '바로 발동'] },
    e: { id: 'herb', name: '약초향', price: 300, max: 1, desc: '둘레의 우리 편과 나를 천천히 회복시킨다', tag: ['7초', '1초에 11', '반지름 5m'] },
    x: { id: 'gust', name: '돌개바람', pts: 7, desc: '앞쪽으로 큰바람을 일으켜 안개를 걷고 적을 밀쳐 낸다', tag: ['17m 안', '2.2초 느려짐'] } },
  sanha: { name: '산하', title: '매잡이', color: '#ffd35c', hex: 0xffd35c, line: '매를 날려 먼저 보고, 덫으로 길목을 지킨다',
    t: { id: 'track', s: '맞힌 적이 드러남', name: '사냥꾼의 눈', desc: '총으로 맞힌 적은 1초 동안 우리 편 모두에게 드러난다' },
    q: { id: 'hawk', name: '보라매', price: 250, max: 2, free: 1, cd: 50, desc: '매를 날린다. 내가 보는 쪽으로 방향을 틀며 날고, 매가 본 적을 알려 준다', tag: ['3초', '둘레 14m'] },
    e: { id: 'snare', name: '올무', price: 200, max: 2, desc: '던져 놓는 올가미. 걸린 적은 그 자리에 묶이고 드러난다', tag: ['1.5초 묶임', '2.5초 드러남'] },
    x: { id: 'hunt', name: '몰이사냥', pts: 7, desc: '매 세 마리가 가까운 적에게 내리꽂힌다. 지붕 아래의 적은 드러내기만 한다', tag: ['한 마리 70 피해'] } },
  taegeon: { name: '태건', title: '대장장이', color: '#ff7d6b', hex: 0xff7d6b, line: '쇠로 벽을 세우고 동료의 갑옷을 두드린다',
    t: { id: 'iron', s: '갑옷 20 덤', name: '무쇠 몸', desc: '라운드마다 갑옷 20을 두르고 시작하고, 바람에 밀리지 않는다' },
    q: { id: 'plate', name: '철벽', price: 250, max: 2, free: 1, cd: 45, desc: '총알과 길을 막는 쇠벽을 세운다. 총으로 부술 수 있다', tag: ['14초', '너비 3.4m', '튼튼함 350'] },
    e: { id: 'temper', name: '담금질', price: 300, max: 1, desc: '모루를 내려쳐 둘레 동료와 나의 갑옷을 고친다', tag: ['갑옷 +25', '8m 안'] },
    x: { id: 'fort', name: '철옹성', pts: 7, desc: '둘레에 쇠벽 여섯 장을 세운다. 안에서는 우리 편 갑옷이 차오른다', tag: ['14초', '1초에 8'] } },
  raon: { name: '라온', title: '줄광대', color: '#ff8fc4', hex: 0xff8fc4, line: '허깨비로 속이고 높은 곳에서 뛰어내린다',
    t: { id: 'light', s: '발소리 절반', name: '가벼운 발', desc: '발소리가 절반 거리까지만 들리고, 공중에서 쏴도 총알이 덜 흩어진다' },
    q: { id: 'decoy', name: '허깨비', price: 200, max: 2, free: 1, cd: 30, desc: '나와 똑같은 허깨비를 달려 보낸다. 허깨비를 쏜 적은 드러난다', tag: ['7초', '2초 드러남'] },
    e: { id: 'leap', name: '줄타기', price: 200, max: 2, desc: '바라보는 쪽으로 높이 뛰어오른다', tag: ['높이 3m', '바로 발동'] },
    x: { id: 'masks', name: '탈놀음', pts: 7, desc: '허깨비 넷을 풀고 모습을 감춘다. 쏘거나 스킬을 쓰면 드러난다', tag: ['5초', '15% 빠름'] } },
  eunseol: { name: '은설', title: '눈꽃지기', color: '#8fb8ff', hex: 0x8fb8ff, line: '서리로 발을 묶고 얼음 속에서 버틴다',
    t: { id: 'chill', s: '묶인 적에게 피해 12% 더', name: '찬 손끝', desc: '느려지거나 묶인 적에게 총 피해를 12% 더 준다' },
    q: { id: 'frost', name: '서리밭', price: 200, max: 2, free: 1, cd: 35, desc: '던진 바닥을 얼린다. 밟은 적은 느려진다. 바닥의 불도 끈다', tag: ['8초', '지름 8m'] },
    e: { id: 'cocoon', name: '얼음 고치', price: 300, max: 1, desc: '얼음 속에 숨어 다치지 않고 체력을 되찾는다. 그동안 움직일 수 없다', tag: ['2.4초', '체력 +45'] },
    x: { id: 'storm', name: '눈보라', pts: 7, desc: '앞으로 나아가는 눈보라. 안의 적은 느려지고 다치며, 오래 있으면 얼어붙는다', tag: ['9초', '지름 13m'] } },
};
// 스킬 숫자: 규칙(sim.js), 미리 보기(game.js), 봇(bots.js)이 함께 쓴다. toss [빠르기, 위로, 중력, 터지는 때]
export const TOSS = { fog: [17, 2.6, 13, 1.6], ember: [15, 2.6, 13, 2.5], drum: [16, 2.4, 13, 3], wisp: [17, 0, 0, .8], snare: [12, 2.4, 13, 3], frost: [15, 2.6, 13, 2.5] };
export const PLATE = { w: 3.4, h: 2.25, th: .26, far: 5.5, t: 14, hp: 350 }, FORT = { r: 4.5, n: 6, t: 14, hp: 500, heal: 8 }, HAWK = { v: 13.5, t: 3, turn: 2.7, see: 14 }, FROST = { r: 4, t: 8 }, ICE = { t: 2.4, hp: 45 }, STORM = { r: 6.5, v: 3, t: 9, hurt: 4, chill: 2.6, root: 1.3 }, DECOY = { t: 7, show: 2 }, HIDE = { t: 5, mul: 1.15 }, LEAP = { up: 9.7, fwd: 7.2 }, HUNT = { n: 3, dmg: 70, r: 2.2, lock: .9 };
// 특성과 상태에 따른 발걸음 배율. sl 느려짐, mist 안개 걸음, hide 숨음
export const gait = (op, sl, mist, hide) => (op === 'mujin' ? 1.04 : 1) * (sl ? op === 'mujin' ? .75 : .5 : 1) * (mist ? 1.08 : 1) * (hide ? HIDE.mul : 1);
export const OP_IDS = Object.keys(OPS);

export const RULES = {
  buyFirst: 24, buy: 18, round: 100, end: 6, fuse: 42, plant: 3.6, defuse: 7,
  start: 900, max: 9000, win: 3000, loss: [1900, 2400, 2900], kill: 200, plantPay: 300,
  coreRadius: 24,
};
// 총싸움(난투): 스킬·돈·울림쇠 없이 총만. 라운드마다 총을 마음대로 고르고, 한쪽이 모두 쓰러지면 끝난다
export const GUN = { ready: 12, readyNext: 5, round: 75, end: 4, armor: 50, prim: 'swell', sec: 'pebble', aim: 40 };
// 미끄러지기: 처음 빠르기 v에서 t초 동안 out까지 느려진다. min보다 빨리 달릴 때만, 끝나고 cd초 뒤에 다시. 도중에 뛰면 air까지의 빠르기가 이어진다
export const SLIDE = { v: 8.6, out: 3.6, t: .78, min: 3.8, cd: .5, air: 7.8, cr: 1.35, turn: 1.9 };
// 땅에서는 누르면 accel, 떼면 stop만큼 (초마다 m/s) 빠르기가 바뀐다. 반대로 누르면 둘을 더한다
export const MOVE = { run: 5.35, walk: 2.9, crouch: 2.5, accel: 95, stop: 120, airAccel: 11, jump: 5.1, g: 15.2, r: .34, h: 1.8, hc: 1.36, eye: 1.62, eyeC: 1.19, step: .5 };
// 사람이 쏠 때의 반동: up 위로 오름, side 옆 흔들림 (무기의 climb에 곱한다), punch 한 발마다 화면 튐, bloom·cap 연사로 퍼지는 양과 한도, gun 손에 든 총의 튐. 봇은 제 반동을 그대로 쓴다
export const KICK = { up: .6, side: .5, punch: .002, bloom: .0007, cap: .012, gun: .75 };
// 사용자 설정 방의 규칙. hop 버니합(휴대폰은 이어 미끄러지기), still 반동 없음, sure 움직이며 쏴도 정확히. 사람에게만 걸리고 봇은 보통 규칙 그대로다
export const ruleOf = o => { const c = !!(o && o.cus); return { hop: c && !!o.hop, still: c && !!o.still, sure: c && !!o.sure }; };
// 버니합(PC): 땅에 닿는 순간마다 앉기와 점프를 새로 눌러야 이어진다. 누르고만 있거나 하나만 누르면 끊긴다
// 달리다 둘을 함께 누르면 SLIDE.air로 튀어 나가고, 이어 뛸 때마다 박자가 맞은 만큼 add까지 빨라져 top까지. 빠를수록 drag만큼 덜 붙는다. air 공중에서 꺾이는 정도
// c·j 앉기·점프를 착지보다 [일찍, 늦게] 눌러도 되는 시간(초), cs·js 그 안에서 딱 맞은 것으로 치는 시간. wait 점프 뒤에 앉기를 기다리는 시간이자, 착지 뒤 미끄러지면 빠르기가 그대로이고 아니면 slip만큼만 느려지는 시간
export const HOP = { add: .95, drag: .28, top: 10.4, air: 30, c: [.32, .28], cs: [.13, .06], j: [.12, .28], js: [.05, .06], wait: .1, slip: 10 };
// 휴대폰은 버니합 대신 앉기 단추를 누르고 있는 동안 느려지지 않고 미끄러진다: 초마다 gain씩 빨라져 max까지, turn만큼 꺾인다
export const GLIDE = { gain: .5, max: 9.2, turn: 3.4 };
export const BOT_LEVEL = {
  easy:   { name: '쉬움', react: [.55, .9], turn: 5.5, err: .085, settle: 1.5, burst: [2, 4], hear: 12, head: .1 },
  normal: { name: '보통', react: [.32, .55], turn: 8.5, err: .05, settle: 2.6, burst: [3, 6], hear: 18, head: .28 },
  hard:   { name: '어려움', react: [.2, .34], turn: 12, err: .028, settle: 4, burst: [3, 7], hear: 24, head: .5 },
};
export const BOT_NAMES = ['갈매기', '고등어', '소금꽃', '닻별', '뱃고동', '물수제비', '모래톱', '해당화', '돌김', '너럭바위', '샛바람', '갯벌'];
