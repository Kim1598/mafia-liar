// Workshop knowledge: tools, parts, the disassembly order and what must come off first.
import { METALS, DIAL_INFO, STRAPS } from './materials.js';

export const TOOLS = [
  { id: 'doigtier', key: '1', fr: 'Doigtiers', ko: '핑거 코트', note: '라텍스 손가락 덮개. 지문과 유분이 부품에 닿지 않게 한다.' },
  { id: 'brucelles', key: '2', fr: 'Brucelles', ko: '핀셋', note: '황동 핀셋. 자성이 없어 헤어스프링 곁에서도 안전하다.' },
  { id: 'tournevis', key: '3', fr: 'Tournevis', ko: '드라이버', note: '날 폭 0.8 – 1.4 mm. 날은 언제나 슬롯 폭에 맞춘다.' },
  { id: 'cle', key: '4', fr: 'Clé de fond', ko: '케이스 오프너', note: '세 개의 핀으로 나사식 케이스백을 연다.' },
  { id: 'leviers', key: '5', fr: 'Leviers', ko: '핸즈 리무버', note: '두 날을 바늘 아래에 넣고 수직으로 들어 올린다.' },
  { id: 'barrette', key: '6', fr: 'Outil à barrettes', ko: '스프링 바 툴', note: '포크 끝으로 스프링 바를 눌러 스트랩을 푼다.' },
];
export const TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t]));

// Disassembly sequence (reassembly runs backwards).
export const ORDER = [
  'strap12', 'strap6', 'fond', 'tige', 'emb:vis', 'boite',
  'aiguilles', 'cadran', 'minuterie', 'remontoir:vis', 'remontoir',
  'ressort', 'ptb:vis', 'ptb', 'fixe:vis', 'fixe', 'pcage:vis', 'pcage', 'balancier', 'ancre', 'echap', 'cage',
  'cliquet:vis', 'cliquet', 'couronne:vis', 'couronne', 'rochet:vis', 'rochet', 'pbar:vis', 'pbar', 'barillet',
  'prou:vis', 'prou', 'moyenne', 'centre',
];

// X: parts that must already be off before X can come off.
const B = {
  strap12: [], strap6: [], fond: [], tige: [],
  'emb:vis': ['fond'],
  boite: ['strap12', 'strap6', 'fond', 'tige', 'emb:vis'],
  aiguilles: ['boite'], cadran: ['aiguilles'], minuterie: ['cadran'],
  remontoir: ['cadran', 'remontoir:vis', 'tige'],
  ressort: ['fond'],
  ptb: ['boite', 'ressort', 'ptb:vis'], fixe: ['ptb', 'fixe:vis'], pcage: ['fixe', 'pcage:vis'],
  balancier: ['pcage'], ancre: ['balancier'], echap: ['ancre'], cage: ['pcage', 'balancier', 'ancre', 'echap'],
  cliquet: ['boite', 'ressort', 'cliquet:vis'], couronne: ['boite', 'couronne:vis'],
  rochet: ['cliquet', 'rochet:vis'], pbar: ['rochet', 'couronne', 'pbar:vis'], barillet: ['pbar'],
  prou: ['boite', 'ressort', 'prou:vis'], moyenne: ['prou'], centre: ['prou', 'barillet', 'minuterie'],
};
// a screw set is held by whatever holds its bridge
for (const id of ORDER) if (id.endsWith(':vis') && !B[id]) { const host = id.slice(0, -4); B[id] = B[host].filter((x) => x !== id); }
export const BLOCK = B;
export const SUPPORT = Object.fromEntries(ORDER.map((id) => [id, ORDER.filter((z) => B[z].includes(id))]));

export const ESSENTIAL = ['barillet', 'centre', 'moyenne', 'prou', 'cage', 'echap', 'ancre', 'balancier', 'pcage', 'fixe', 'ptb', 'pbar', 'rochet', 'cliquet', 'couronne'];

const SCREW_V = '드라이버 날을 슬롯에 똑바로 세우고, 지그시 누르면서 돌린다. 나사는 하나씩, 접시 위로.';
const SCREW_VI = '나사를 구멍에 올리고 드라이버로 조인다. 끝에서 아주 조금만 더. 그 이상은 나사산을 망친다.';
const screw = (fr, ko, side, o = {}) => ({ fr, ko, tool: 'tournevis', side, act: ['풀기', '조이기'], place: 'dish', desc: o.desc || '블루 스틸 나사. 불꽃으로 달궈 얻은 푸른빛이 표면을 감싼다.', spec: o.spec || ['블루 스틸', '머리 슬롯 연마'], v: o.v || SCREW_V, vi: o.vi || SCREW_VI });

export const PARTS = {
  strap12: {
    fr: 'Bracelet, côté 12 h', ko: '스트랩 (12시 쪽)', tool: 'barrette', side: 'any', act: ['분리', '장착'], place: 'mat',
    desc: '손바느질로 마감한 앨리게이터 가죽 스트랩. 핀 버클이 달린 짧은 쪽이다. 스프링 바 하나로 러그 사이에 걸려 있다.',
    spec: (c) => [STRAPS[c.strap].ko, '폭 20 → 18 mm', `핀 버클 · ${METALS[c.metal].ko}`],
    v: '스프링 바 툴의 포크를 바 끝의 어깨에 건다. 살짝 누르면 바가 러그 구멍에서 빠져나온다. 가죽에 자국이 남지 않게, 천천히.',
    vi: '바의 한쪽 끝을 러그 구멍에 먼저 넣고, 반대쪽을 눌러 밀어 넣는다. 딸깍. 손끝으로 당겨 확실히 걸렸는지 확인한다.',
  },
  strap6: {
    fr: 'Bracelet, côté 6 h', ko: '스트랩 (6시 쪽)', tool: 'barrette', side: 'any', act: ['분리', '장착'], place: 'mat',
    desc: '조절 구멍이 다섯 개 뚫린 긴 쪽 스트랩. 러그 가까이는 도톰하게, 끝으로 갈수록 가늘게 다듬었다.',
    spec: (c) => [STRAPS[c.strap].ko, '폭 20 → 16 mm', '조절 구멍 5개'],
    v: '반대쪽도 같은 방법으로. 떼어 낸 스트랩은 매트 위, 시계와 멀리 떨어진 곳에 눕혀 둔다.',
    vi: '바를 러그 사이에 맞추고 눌러 넣는다. 스트랩이 자연스럽게 아래로 떨어지면 제자리다.',
  },
  fond: {
    fr: 'Fond saphir vissé', ko: '사파이어 케이스백', tool: 'cle', side: 'back', act: ['열기', '닫기'], place: 'cushion',
    desc: '여섯 개의 노치가 있는 나사식 케이스백. 사파이어 창 너머로 투르비용 브리지와 무브먼트의 마감이 보인다. 가장자리에 메종의 이름이 새겨져 있다.',
    spec: (c) => [METALS[c.metal].ko, '사파이어 크리스털 창', '방수 30 m'],
    v: '케이스 오프너의 핀 세 개를 노치에 맞춘다. 반시계 방향으로, 단번에, 부드럽게. 나사산이 풀리는 감각이 손목으로 전해진다.',
    vi: '먼저 손으로 나사산을 맞춰 몇 바퀴 돌린다. 걸림이 없으면 오프너로 마지막 한 번 단단히 조인다.',
  },
  tige: {
    fr: 'Couronne et tige', ko: '크라운과 와인딩 스템', tool: 'tournevis', side: 'any', act: ['빼기', '끼우기'], place: 'cushion',
    desc: '태엽을 감고 시간을 맞추는 크라운. 끝면에 메종의 엠블럼이 새겨져 있다. 스템은 무브먼트 안쪽의 세팅 레버에 물려 있다.',
    spec: (c) => [`${METALS[c.metal].ko} · Ø 4.8 mm`, '스템 Ø 0.9 mm', '핑거 코트로 누르면 태엽 감기'],
    v: '세팅 레버 나사를 드라이버 끝으로 반 바퀴 늦추고, 크라운을 바깥으로 곧게 뽑는다.',
    vi: '스템을 구멍에 맞춰 곧게 밀어 넣는다. 세팅 레버에 걸리는 작은 딸깍임이 손끝에 닿는다.',
  },
  'emb:vis': screw('Brides d’emboîtage', '케이싱 클램프', 'back', {
    desc: '무브먼트를 케이스 안에 붙잡아 두는 두 개의 클램프. 블루 스틸 나사로 고정한다.',
    spec: ['클램프 2개', '블루 스틸 나사 2개'],
    v: '나사를 반 바퀴씩 번갈아 푼다. 클램프는 나사와 함께 들어 올린다.',
    vi: '클램프의 혀가 무브먼트 가장자리를 덮도록 돌려 놓고, 나사를 조인다.',
  }),
  boite: {
    fr: 'Boîte', ko: '케이스', tool: 'doigtier', side: 'back', act: ['꺼내기', '넣기'], place: 'cushion',
    titleV: '무브먼트를 케이스에서 꺼내기', titleVi: '무브먼트를 케이스에 넣기',
    desc: '미들 케이스, 베젤, 돔형 사파이어 크리스털이 한 몸을 이룬 케이스. 러그의 곡선은 손으로 폴리싱했다.',
    spec: (c) => [METALS[c.metal].ko, 'Ø 39 mm · 두께 9.4 mm', '돔형 사파이어 크리스털'],
    v: '핑거 코트를 낀 손가락으로 무브먼트를 받쳐 케이스 뒤쪽으로 들어 올린다. 다이얼 가장자리가 케이스 벽에 닿지 않도록.',
    vi: '무브먼트를 수평으로 케이스에 내려놓는다. 스템 구멍이 크라운 튜브와 일직선이 되도록 각도를 맞춘다.',
  },
  aiguilles: {
    fr: 'Aiguilles Dauphine', ko: '시침과 분침', tool: 'leviers', side: 'dial', act: ['뽑기', '끼우기'], place: 'tray',
    desc: '두 면으로 깎아 낸 도핀 핸즈. 빛을 받는 면과 그늘진 면이 번갈아 반짝인다.',
    spec: (c) => [METALS[c.metal].ko, '시침 9.4 mm · 분침 14.9 mm'],
    v: '다이얼 위에 얇은 보호 필름을 깐다. 핸즈 리무버의 두 날을 시침 아래로 밀어 넣고, 수직으로 한 번에 들어 올린다.',
    vi: '두 바늘을 12시에 겹쳐 세우고, 파이프 위에서 수직으로 지그시 누른다. 바늘 끝이 다이얼에 닿지 않는지 옆에서 확인한다.',
  },
  cadran: {
    fr: 'Cadran', ko: '다이얼', tool: 'doigtier', side: 'dial', act: ['들어내기', '올리기'], place: 'cushion',
    desc: '6시 방향의 둥근 창으로 투르비용 케이지가 보인다. 레일웨이 미닛 트랙과 창 둘레의 초 눈금은 전사 인쇄, 인덱스는 하나씩 손으로 붙였다.',
    spec: (c) => [DIAL_INFO[c.dial].ko, 'Ø 33.2 mm', '아플리케 인덱스 11개'],
    v: '다이얼 발의 고정 나사는 이미 풀어 두었다. 가장자리만 잡고, 지문 하나 남기지 않게 들어 올린다.',
    vi: '다이얼 발을 구멍에 맞춰 내려놓는다. 창 한가운데에 케이지가 오는지 확인한다.',
  },
  minuterie: {
    fr: 'Minuterie', ko: '모션 워크', tool: 'brucelles', side: 'dial', act: ['분리', '조립'], place: 'tray',
    desc: '캐논 피니언, 미닛 휠, 아워 휠. 분침의 회전을 12분의 1로 줄여 시침에 건넨다.',
    spec: ['감속비 12 : 1', '휠 3개'],
    v: '아워 휠을 먼저, 그다음 미닛 휠. 핀셋 끝이 톱니에 닿지 않도록 허브를 잡는다.',
    vi: '미닛 휠의 피니언이 아워 휠과 맞물리도록 살짝 돌려 가며 내려놓는다.',
  },
  'remontoir:vis': screw('Vis de la couverture', '키리스 커버 나사', 'dial'),
  remontoir: {
    fr: 'Mécanisme de remontoir', ko: '키리스 워크', tool: 'brucelles', side: 'dial', act: ['분리', '조립'], place: 'tray',
    desc: '크라운의 회전을 태엽 쪽으로, 혹은 바늘 쪽으로 보내는 전환 장치. 세팅 레버와 새틴 마감 커버로 이루어진다.',
    spec: ['세팅 레버', '키리스 커버 · 새틴 마감'],
    v: '커버를 들어내자 세팅 레버의 날렵한 윤곽이 드러난다.',
    vi: '세팅 레버를 핀에 끼우고, 커버로 덮는다.',
  },
  ressort: {
    fr: 'Ressort de barillet', ko: '메인스프링', tool: 'tournevis', side: 'back', act: ['풀기', '감기'], place: 'none',
    titleV: '태엽 풀기', titleVi: '태엽 감기',
    desc: '배럴 안에 감긴 강철 태엽. 72시간 동안 무브먼트에 힘을 보낸다. 이스케이프먼트에 손대기 전에는 반드시 힘을 빼 두어야 한다.',
    spec: ['파워 리저브 72시간', '배럴 1회전 = 6시간', '래칫 휠 나사를 클릭'],
    v: '드라이버로 래칫 휠 나사를 단단히 붙잡고, 핀셋으로 클릭을 살짝 젖힌다. 드라이버를 천천히 되돌리면 태엽이 한 칸씩 풀린다. 손을 놓으면 안 된다.',
    vi: '드라이버로 래칫 휠 나사를 시계 방향으로 돌린다. 딸깍, 딸깍. 밸런스가 숨을 쉬기 시작한다.',
  },
  'ptb:vis': screw('Vis du pont de tourbillon', '투르비용 브리지 나사', 'back'),
  ptb: {
    fr: 'Pont de tourbillon', ko: '투르비용 브리지', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '블랙 폴리싱(검은 거울 마감)으로 다듬은 스틸 브리지. 빛의 각도에 따라 칠흑처럼 검게, 혹은 거울처럼 하얗게 보인다. 이 마감 하나에 장인의 하루가 든다.',
    spec: ['스틸 · 블랙 폴리싱', '골드 샤톤에 박힌 루비 1개'],
    v: '블랙 폴리싱 면은 숨결 하나에도 흐려진다. 측면만 잡고 곧게 들어 올린다.',
    vi: '브리지 발을 기둥에 맞춰 내려놓는다. 케이지 축이 루비 구멍으로 들어가는 것을 루페로 확인한다.',
  },
  'fixe:vis': screw('Vis de la roue fixe', '고정 휠 나사', 'back'),
  fixe: {
    fr: 'Roue fixe', ko: '고정 휠', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '절대 돌지 않는 톱니바퀴. 케이지가 돌면 이스케이프 피니언이 이 바퀴의 둘레를 굴러가며 회전한다. 투르비용의 비밀은 여기에 있다.',
    spec: ['톱니 96개', '스파이더 암 2개'],
    v: '돌지 않는 바퀴. 그런데도 투르비용은 이 바퀴 덕분에 돈다.',
    vi: '스파이더 암의 구멍을 기둥에 맞춘다. 이스케이프 피니언과 톱니가 맞물리는지 확인한다.',
  },
  'pcage:vis': screw('Vis de cage', '케이지 나사', 'back', {
    v: '케이지 나사는 머리 지름이 0.8 mm. 가장 가는 드라이버로 바꿔 쥐고, 숨을 고른다.',
  }),
  pcage: {
    fr: 'Pont supérieur de cage', ko: '케이지 상부 브리지', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '세 기둥 위에 얹힌 케이지의 지붕. 밸런스와 이스케이프 휠의 윗 축을 받친다.',
    spec: ['스틸 · 손 앵글라주', '골드 샤톤 루비 1개'],
    v: '기둥 세 개에서 동시에 떨어지도록, 수평을 유지하며 들어 올린다.',
    vi: '세 기둥과 두 축이 동시에 자리를 찾아야 한다. 서두르면 축이 부러진다.',
  },
  balancier: {
    fr: 'Balancier-spiral', ko: '밸런스 휠과 헤어스프링', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '시계의 심장. 1초에 여섯 번 진동하며 시간을 잘게 나눈다. 테두리의 골드 웨이트로 관성을 조율한다.',
    spec: ['3 Hz · 21,600 vph', '진폭 285°', '헤어스프링 11회전'],
    v: '가장 조심스러운 순간. 헤어스프링은 머리카락보다 가늘다. 숨을 멈추고 들어 올린다.',
    vi: '임펄스 핀이 팔레트 포크 사이로 들어가야 한다. 숨을 멈추고, 천천히.',
  },
  ancre: {
    fr: 'Ancre', ko: '팔레트 포크', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '루비 팔레트 두 개가 이스케이프 휠을 번갈아 붙잡고 놓아준다. 째깍 소리는 바로 여기서 난다.',
    spec: ['스위스 레버 이스케이프먼트', '루비 팔레트 스톤 2개'],
    v: '팔레트 스톤의 각도가 흐트러지지 않도록, 축 가까이를 잡는다.',
    vi: '포크의 뿔이 밸런스 롤러를 감싸도록 각도를 맞춰 내려놓는다.',
  },
  echap: {
    fr: 'Roue d’échappement', ko: '이스케이프 휠', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '열다섯 개의 클럽 톱니. 한 번 진동할 때마다 반 톱니씩 전진하며 밸런스에 힘을 건넨다.',
    spec: ['톱니 15개', '피니언 8잎'],
    v: '톱니 끝은 바늘처럼 날카롭다. 피니언 쪽을 잡는다.',
    vi: '피니언이 고정 휠과 맞물리도록, 축을 루비 구멍에 곧게 세운다.',
  },
  cage: {
    fr: 'Cage de tourbillon', ko: '투르비용 케이지', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '1분에 한 바퀴. 이스케이프먼트를 통째로 품고 돌며, 중력이 만드는 오차를 평균으로 지운다. 1801년 브레게가 특허를 낸 발명이다.',
    spec: ['1분에 1회전', '기둥 3개', '블루 스틸 초 포인터'],
    v: '비어 있는 케이지는 놀랄 만큼 가볍다. 0.3 그램.',
    vi: '케이지를 무브먼트의 창 위에 세운다. 이 작은 새장이 다시 돌기 시작할 것이다.',
  },
  'cliquet:vis': screw('Vis du cliquet', '클릭 나사', 'back'),
  cliquet: {
    fr: 'Cliquet', ko: '클릭', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '래칫 휠이 거꾸로 돌지 못하게 막는 작은 멈춤쇠. 태엽을 감을 때 들리는 딸깍 소리의 주인이다.',
    spec: ['스틸 · 손 앵글라주'],
    v: '클릭이 튀어 나가지 않도록 손가락으로 덮고 들어낸다.',
    vi: '클릭의 끝이 래칫 톱니 사이에 걸리도록 내려놓는다.',
  },
  'couronne:vis': screw('Vis de roue de couronne', '크라운 휠 나사 (왼나사)', 'back', {
    spec: ['왼나사', '블루 스틸'],
    v: '이 나사는 왼나사다. 반시계가 아니라 시계 방향으로 풀어야 한다.',
    vi: '왼나사. 반시계 방향으로 조인다.',
  }),
  couronne: {
    fr: 'Roue de couronne', ko: '크라운 휠', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '와인딩 피니언의 회전을 래칫 휠로 넘겨준다. 표면에는 달팽이 무늬(콜리마소나주)를 새겼다.',
    spec: ['톱니 36개', '콜리마소나주'],
    v: '나사가 빠지면 휠은 그냥 들린다. 무늬에 손자국이 남지 않게.',
    vi: '래칫과 톱니가 맞물리도록 살짝 돌려 가며 내려놓는다.',
  },
  'rochet:vis': screw('Vis de rochet', '래칫 휠 나사', 'back'),
  rochet: {
    fr: 'Rochet', ko: '래칫 휠', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '배럴 축에 물려 태엽을 감는 바퀴. 비스듬한 톱니가 한 방향으로만 돌게 한다.',
    spec: ['톱니 60개', '콜리마소나주'],
    v: '래칫을 들어내면 배럴 브리지의 줄무늬가 온전히 드러난다.',
    vi: '사각 구멍을 배럴 축에 맞춘다. 헐거움 없이 딱 맞아야 한다.',
  },
  'pbar:vis': screw('Vis du pont de barillet', '배럴 브리지 나사', 'back'),
  pbar: {
    fr: 'Pont de barillet', ko: '배럴 브리지', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '코트 드 제네바 줄무늬로 장식한 가장 큰 브리지. 메종의 이름과 칼리버 번호를 금으로 새겼다.',
    spec: ['코트 드 제네바', '금 상감 각인', '나사 3개'],
    v: '세 나사를 모두 풀었는지 다시 확인한다. 브리지를 수평으로 들어 올린다.',
    vi: '브리지 발의 핀을 구멍에 맞추고, 손끝으로 지그시 눌러 앉힌다.',
  },
  barillet: {
    fr: 'Barillet', ko: '배럴', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '태엽을 품은 북 모양의 상자. 바깥 톱니로 센터 휠의 피니언을 돌린다.',
    spec: ['톱니 84개', '태엽 내장 · 72시간'],
    v: '힘을 빼 둔 태엽은 조용하다. 배럴을 축째로 들어 올린다.',
    vi: '배럴의 톱니가 센터 피니언과 맞물리도록 내려놓는다.',
  },
  'prou:vis': screw('Vis du pont de rouage', '트레인 브리지 나사', 'back'),
  prou: {
    fr: 'Pont de rouage', ko: '트레인 브리지', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '센터 휠과 서드 휠의 축을 받치는 브리지. 루비는 골드 샤톤에 박혀 있다.',
    spec: ['코트 드 제네바', '골드 샤톤 2개'],
    v: '두 개의 축이 함께 풀려나도록 곧게 들어 올린다.',
    vi: '두 축이 루비 구멍을 동시에 찾을 때까지, 브리지를 살살 흔들어 앉힌다.',
  },
  moyenne: {
    fr: 'Roue de moyenne', ko: '서드 휠', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '센터 휠의 힘을 받아 속도를 높여 투르비용 쪽으로 건넨다.',
    spec: ['톱니 60개', '피니언 8잎'],
    v: '서드 휠은 센터 휠 아래에 숨어 있다. 비스듬히 빼낸다.',
    vi: '피니언이 센터 휠과 맞물리도록 비스듬히 넣는다.',
  },
  centre: {
    fr: 'Roue de centre', ko: '센터 휠', tool: 'brucelles', side: 'back', act: ['분리', '조립'], place: 'tray',
    desc: '정확히 한 시간에 한 바퀴. 축 끝에 캐논 피니언이 얹혀 분침을 돌린다.',
    spec: ['톱니 64개', '1시간에 1회전'],
    v: '마지막 부품. 메인 플레이트가 텅 비었다. 이 위에 다시 시간을 쌓아 올릴 차례다.',
    vi: '처음부터 다시. 센터 휠의 축을 플레이트 한가운데 구멍에 세운다.',
  },
  platine: {
    fr: 'Platine', ko: '메인 플레이트', tool: null, side: 'any', act: null, place: 'none',
    desc: '모든 부품이 자리 잡는 바닥판. 표면 전체를 페를라주(겹쳐 찍은 원형 그레이닝)로 덮었다. 홀더가 이 판을 붙잡고 있다.',
    spec: ['페를라주 마감', 'Ø 28 mm', '케이싱 링'],
  },
};

export const TRAY = ORDER.filter((id) => PARTS[id].place === 'tray');
export const DISH = ORDER.filter((id) => PARTS[id].place === 'dish');

export function partTitle(id, intent) {
  const p = PARTS[id];
  if (intent === 'remove' && p.titleV) return p.titleV;
  if (intent === 'install' && p.titleVi) return p.titleVi;
  return `${p.ko} ${p.act[intent === 'remove' ? 0 : 1]}`;
}
export const specOf = (id, cfg) => { const s = PARTS[id].spec; return typeof s === 'function' ? s(cfg) : s || []; };

// Korean object particle (을/를, 이/가) chosen from the last Hangul syllable.
export function josa(word, a, b) {
  const s = word.replace(/[^가-힣]/g, ''); if (!s) return word + b;
  return word + ((s.charCodeAt(s.length - 1) - 0xac00) % 28 ? a : b);
}
