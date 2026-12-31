// 들어 있는 레코드. c = [몸통 밝은 색, 몸통 어두운 색, 포인트 색], s = 곡 길이(초)
const svg = (bg, body) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="600" height="600"><rect width="300" height="300" fill="${bg}"/>${body}</svg>`);

const ART = {
  // 짐노페디: 느린 춤 셋
  satie: svg('#ff8e68', `<path d="M0 214h300v86H0z" fill="#c93a33"/>
    <path d="M22 214a56 56 0 0 1 112 0z" fill="#ffd9b8"/><path d="M78 214a72 72 0 0 1 144 0z" fill="#8c1f2b"/><path d="M166 214a56 56 0 0 1 112 0z" fill="#ffc08f"/>
    <path d="M166 214a56 56 0 0 1 56-56v56z" fill="#e8694c"/><circle cx="150" cy="98" r="20" fill="#fff1df"/>`),
  // 대위법: 서로 엮이는 선율
  bach: svg('#f1efe9', [0,1,2,3,4,5,6].map(i =>
    `<path d="M-20 ${62+i*29}C60 ${20+i*29} 90 ${134+i*20} 150 ${106+i*15}S250 ${20+i*33} 320 ${84+i*24}" fill="none" stroke="${i===3?'#ff4f2e':'#17171a'}" stroke-width="${i===3?13:8}"/>`).join('')),
  // 달빛: 물 위에 부서지는 달
  moon: svg('#1d3fb0', `<path d="M0 176h300v124H0z" fill="#132a80"/><circle cx="150" cy="112" r="66" fill="#eaf1ff"/><path d="M150 46a66 66 0 0 1 0 132 88 88 0 0 0 0-132z" fill="#b9cdff"/>
    ${[[92,190],[74,206],[84,222],[50,238],[60,254],[30,270]].map(([w,y],i)=>`<rect x="${150-w+(i%2?14:-6)}" y="${y}" width="${w*2}" height="7" rx="3.5" fill="#dbe6ff" opacity="${1-i*.12}"/>`).join('')}`),
  // 어린이 정경: 무지개 언덕과 종이배
  child: svg('#b58cff', `<g fill="none" stroke-width="22"><circle cx="150" cy="232" r="142" stroke="#ffd2ec"/><circle cx="150" cy="232" r="118" stroke="#ff9fce"/><circle cx="150" cy="232" r="94" stroke="#7a4be0"/><circle cx="150" cy="232" r="70" stroke="#5a2fc0"/></g>
    <path d="M0 226h300v74H0z" fill="#3b1c8f"/><path d="M88 214h124l-26 38h-72z" fill="#fff6fb"/><path d="M150 154v60h-46z" fill="#fff6fb"/><path d="M150 154v60h38z" fill="#e6d3ff"/>`),
  // 밤의 책장: 꽂힌 책과 스탠드 불빛
  shelf: svg('#ffd76b', `<path d="M196 60h70l26 62H170z" fill="#fff6d6"/><path d="M227 122h8v96h-8z" fill="#7a3d12"/><path d="M0 228h300v72H0z" fill="#b8641c"/><path d="M0 228h300v12H0z" fill="#8f4712"/>
    <path d="M26 96h28v132H26z" fill="#e2542f"/><path d="M58 76h22v152H58z" fill="#7a3d12"/><path d="M84 110h32v118H84z" fill="#f29a2e"/><path d="M84 128h32v10H84zM84 200h32v10H84z" fill="#fff6d6"/><path d="M128 98l26-7 34 130-26 7z" fill="#c23b2a"/><path d="M206 218h50v10h-50z" fill="#7a3d12"/>`),
};

const PIANO = '이 화면을 위해 새로 만든 곡. 피아노 소리는 Salamander Grand Piano (Alexander Holm, CC BY 3.0)';
const RECORDS = [
  { id:'satie', title:'짐노페디', by:'에릭 사티', art:ART.satie, c:['#ff9a76','#e4533f','#ff7a58'], tracks:[
    { id:'gym1', t:'짐노페디 1번', f:'music/gym1.mp3', s:183.6, src:'연주 Robin Alciatore. Musopen, Wikimedia Commons, 퍼블릭 도메인' } ] },
  { id:'shelf', title:'밤의 책장', by:'새로 만든 피아노 곡', art:ART.shelf, c:['#ffe08c','#f0ab35','#ffd45e'], tracks:[
    { id:'bookmark', t:'책갈피', f:'music/bookmark.mp3', s:175.1, src:PIANO },
    { id:'window', t:'늦은 창가', f:'music/window.mp3', s:164.3, src:PIANO },
    { id:'halfread', t:'반쯤 읽은 밤', f:'music/halfread.mp3', s:183.5, src:PIANO } ] },
  { id:'moon', title:'물 위의 달', by:'새로 만든 피아노 곡', art:ART.moon, c:['#7ba4ff','#2d53cf','#7fa8ff'], tracks:[
    { id:'watermoon', t:'물 위의 달', f:'music/watermoon.mp3', s:160.6, src:PIANO },
    { id:'lastpage', t:'마지막 장', f:'music/lastpage.mp3', s:172.5, src:PIANO } ] },
  { id:'bach', title:'평균율 전주곡', by:'요한 제바스티안 바흐', art:ART.bach, c:['#f4f2ed','#c9c5bb','#ff5a36'], tracks:[
    { id:'wtc1', t:'평균율 1권 전주곡 1번', f:'music/wtc1.mp3', s:135.4, src:'악보대로 컴퓨터가 연주. 피아노 소리는 Salamander Grand Piano (Alexander Holm, CC BY 3.0)' } ] },
  { id:'child', title:'어린이 정경', by:'로베르트 슈만', art:ART.child, c:['#c9abff','#7c55dc','#bd9bff'], tracks:[
    { id:'kind1', t:'미지의 나라들', f:'music/kind1.mp3', s:111.9, src:'Musopen, Wikimedia Commons, 퍼블릭 도메인' } ] },
];
