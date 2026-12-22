/* 민화투 · 3D 방: 패 놓을 자리, 움직임, 로봇, 카메라 */
(function(){
const {CARDS,ART}=HT;
const $=id=>document.getElementById(id);
const view=$('view'),cam=$('cam'),world=$('world'),wall=$('wall');
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---------- 패 48장 ---------- */
const els=[],pos=[];
for(const c of CARDS){
  const d=document.createElement('div');d.className='cd';d.dataset.id=c.id;
  d.innerHTML=`<img class="f" src="${ART[c.id]}" alt="" draggable="false"><i class="b"></i>`;
  world.appendChild(d);els.push(d);pos.push(null);
}
const r1=v=>Math.round(v*10)/10;
const tf=p=>`translate3d(${r1(p.x)}px,${r1(p.y)}px,${r1(p.z)}px) rotateZ(${r1(p.rz)}deg) rotateY(${p.ry}deg)`;
/* 패 한 장을 p로 옮긴다. 움직임이 있으면 끝날 때 풀리는 Promise */
function put(id,p,o={}){
  const a=pos[id];
  if(a){while(p.rz-a.rz>180)p.rz-=360;while(p.rz-a.rz<-180)p.rz+=360}
  pos[id]=p;els[id].style.transform=tf(p);
  if(!a||o.dur===0||RM.matches)return null;
  if(Math.abs(a.x-p.x)+Math.abs(a.y-p.y)+Math.abs(a.z-p.z)+Math.abs(a.rz-p.rz)+Math.abs(a.ry-p.ry)<.5)return null;
  const lift=o.lift??Math.min(110,24+Math.hypot(a.x-p.x,a.y-p.y)*.16);
  const mid={x:(a.x+p.x)/2,y:(a.y+p.y)/2,z:Math.max(a.z,p.z)+lift,rz:(a.rz+p.rz)/2,ry:(a.ry+p.ry)/2};
  return els[id].animate([{transform:tf(a)},{transform:tf(mid)},{transform:tf(p)}],
    {duration:o.dur||460,delay:o.delay||0,easing:'cubic-bezier(.35,.6,.3,1)',fill:'backwards'}).finished.catch(()=>{});
}

/* ---------- 자리 ---------- */
const SEATS={2:[90,-90],3:[90,-60,-120],4:[90,-55,-90,-125]};
let N=2;
const fr=k=>{const d=SEATS[N][k],a=d*Math.PI/180;return {dx:Math.cos(a),dy:Math.sin(a),px:Math.sin(a),py:-Math.cos(a),rot:d-90}};
const at=(f,v,u)=>[f.dx*v+f.px*u,f.dy*v+f.py*u];
/* 바닥: 가운데 더미를 두고 5칸 × 3줄 */
const SLOTS=[[-72,0],[72,0],[-144,0],[144,0],[0,-110],[-72,-110],[72,-110],[-144,-110],[144,-110],[0,110],[-72,110],[72,110],[-144,110],[144,110]];
const SLOT_ORDER=SLOTS.map((_,i)=>i);
const jit=(id,k,s)=>((id*k)%7-3)*s;
function assignSlots(S){
  const ms=new Set(S.floor.map(id=>CARDS[id].m));
  for(const m of Object.keys(S.slot))if(!ms.has(+m))delete S.slot[m];
  const used=new Set(Object.values(S.slot));
  for(const id of S.floor){const m=CARDS[id].m;if(S.slot[m]==null){const s=SLOT_ORDER.find(i=>!used.has(i));S.slot[m]=s;used.add(s)}}
}
function layout(S){
  const out=[],n=S.deck.length,[dx,dy,dr]=S.deckAt;
  S.deck.forEach((id,i)=>{out[id]={x:dx+jit(id,37,.5),y:dy+jit(id,53,.5),z:3+(n-1-i)*.7,rz:dr+jit(id,29,.6),ry:180}});
  S.hands.forEach((ids,k)=>{
    const f=fr(k),me=k===0,v=me?560:370,step=me?44:N>3?13:16,c=(ids.length-1)/2;
    ids.forEach((id,i)=>{const u=(i-c)*step,[x,y]=at(f,v+Math.abs(i-c)*(me?0:2),u);out[id]={x,y,z:3+i*.6,rz:f.rot+(me?0:(i-c)*3),ry:180}});
  });
  for(const [m,si] of Object.entries(S.slot)){
    const [sx,sy]=SLOTS[si];
    S.floor.filter(id=>CARDS[id].m===+m).forEach((id,i)=>{out[id]={x:sx+i*14,y:sy+i*10,z:3+i*.8+(S.nw.includes(id)?10:0),rz:jit(id,31,.8),ry:0}});
  }
  /* 먹은 패: 나는 한 줄, 로봇은 두 줄(광·열끗 / 띠·피) */
  S.caps.forEach((ids,k)=>{
    const f=fr(k),me=k===0,gap=me?104:N>3?66:N>2?78:92;
    ['g','y','t','p'].forEach((kd,gi)=>{
      const g=ids.filter(id=>CARDS[id].k===kd),step=me?12:Math.min(8,60/Math.max(1,g.length-1)),w=(g.length-1)*step;
      const v=me?218:236+(gi>1?62:0),u0=me?(gi-1.5)*gap:(gi%2-.5)*gap;
      g.forEach((id,i)=>{const [x,y]=at(f,v,u0-w/2+i*step);out[id]={x,y,z:3+i*.6,rz:f.rot,ry:0}});
    });
  });
  return out;
}
/* 상태 S에 맞춰 모든 패를 옮긴다 */
function sync(S,o={}){
  assignSlots(S);
  const out=layout(S),ps=[];
  out.forEach((p,id)=>{if(!p)return;const r=put(id,p,{dur:o.dur,delay:o.delay?.[id]||0,lift:o.lift});if(r)ps.push(r)});
  marks(S);
  /* 내 손에 든 패는 아래 화면에 크게 보이니, 방 안에서는 도착한 뒤 감춘다 */
  const mine=new Set(S.hands[0]);
  els.forEach((el,id)=>{if(!mine.has(id))el.classList.remove('mine')});
  return Promise.all(ps).then(()=>{for(const id of S.hands[0])els[id].classList.add('mine')});
}
function marks(S){
  const pk=S.phase==='pickPlay'||S.phase==='pickFlip';
  els.forEach((el,id)=>{const h=S.hl.includes(id);el.classList.toggle('pick',pk&&h);el.classList.toggle('hl',!pk&&h)});
}

/* ---------- 로봇 ---------- */
const BOTS=[
  {nm:'깡통이',body:'#aeb9c3',dark:'#66737f',eye:'#8ff3ff',pants:'#39477f',acc:'towel'},
  {nm:'삐삐',body:'#f2c14e',dark:'#b58718',eye:'#a5ff8f',pants:'#7c3d98',acc:'bow'},
  {nm:'뚝딱이',body:'#86cdb6',dark:'#3e8b74',eye:'#ffd27a',pants:'#6b4a33',acc:'hat'}
];
function robotSVG(b){
  const acc={
    towel:'<path d="M44 52q66-34 132 0v16q-66-32-132 0z" fill="#f4f1e8"/><path d="M44 58q66-34 132 0" stroke="#d6281e" stroke-width="3" fill="none"/><path d="M172 60l18-6-6 18z" fill="#f4f1e8"/>',
    bow:'<path d="M150 34l26-16v32zM150 34l-24-16v32z" fill="#ff7aa8"/><circle cx="150" cy="34" r="7" fill="#e0457e"/>',
    hat:'<ellipse cx="110" cy="36" rx="74" ry="11" fill="#4a2f1f"/><path d="M62 36q4-30 48-30t48 30z" fill="#5d3c27"/><path d="M64 30h92" stroke="#2c1a10" stroke-width="5"/>'
  }[b.acc];
  const pants=b.pants==='#7c3d98'?`${b.pants}"/>${[40,72,104,136,168].map((x,i)=>`<circle cx="${x}" cy="${214+i%2*14}" r="7" fill="#f6b8d4"/><circle cx="${x}" cy="${214+i%2*14}" r="3" fill="#fff1a8"/>`).join('')}<rect x="0" y="0" width="0" height="0" fill="none`:b.pants;
  return `<svg viewBox="0 0 220 260"><ellipse cx="110" cy="250" rx="96" ry="11" fill="rgba(0,0,0,.28)"/>
<rect x="18" y="200" width="184" height="48" rx="24" fill="${pants}"/>
<rect x="52" y="118" width="116" height="96" rx="24" fill="${b.body}"/><rect x="80" y="142" width="60" height="34" rx="9" fill="${b.dark}"/>
<circle cx="94" cy="159" r="5" fill="${b.eye}"/><circle cx="110" cy="159" r="5" fill="#ff6b5b"/><circle cx="126" cy="159" r="5" fill="${b.eye}"/>
<rect x="24" y="128" width="32" height="72" rx="16" fill="${b.body}"/><rect x="164" y="128" width="32" height="72" rx="16" fill="${b.body}"/>
${[-24,-12,0,12,24].map(a=>`<rect x="98" y="170" width="24" height="38" rx="3" fill="#c3241b" stroke="#7d140f" stroke-width="2" transform="rotate(${a} 110 214)"/>`).join('')}
<circle cx="70" cy="204" r="13" fill="${b.dark}"/><circle cx="150" cy="204" r="13" fill="${b.dark}"/>
<rect x="96" y="106" width="28" height="16" fill="${b.dark}"/>
${b.acc==='hat'?'':`<path d="M110 36V14" stroke="${b.dark}" stroke-width="5"/><circle cx="110" cy="11" r="8" fill="#ff5a4f"/>`}
<rect x="36" y="60" width="14" height="32" rx="6" fill="${b.dark}"/><rect x="170" y="60" width="14" height="32" rx="6" fill="${b.dark}"/>
<rect x="46" y="34" width="128" height="80" rx="28" fill="${b.body}"/><rect x="60" y="48" width="100" height="54" rx="18" fill="#1d2731"/>
<circle cx="90" cy="74" r="10" fill="${b.eye}"/><circle cx="130" cy="74" r="10" fill="${b.eye}"/><circle cx="93" cy="71" r="3" fill="#fff"/><circle cx="133" cy="71" r="3" fill="#fff"/>
<path d="M98 90q12 9 24 0" stroke="${b.eye}" stroke-width="4" fill="none" stroke-linecap="round"/>
${b.acc==='hat'?`<circle cx="90" cy="74" r="15" fill="none" stroke="#2a1d14" stroke-width="4"/><circle cx="130" cy="74" r="15" fill="none" stroke="#2a1d14" stroke-width="4"/><path d="M105 74h10" stroke="#2a1d14" stroke-width="4"/>`:''}${acc}</svg>`;
}
const botEls=[];
function makeBots(){
  botEls.splice(0).forEach(b=>b.remove());
  for(let k=1;k<N;k++){
    const b=BOTS[k-1],d=document.createElement('div');d.className='bot';
    d.innerHTML=`${robotSVG(b)}<span class="nm">${b.nm}</span><span class="say"></span>`;
    world.appendChild(d);botEls.push(d);
  }
  placeBots();
}
function placeBots(){
  botEls.forEach((d,i)=>{const [x,y]=at(fr(i+1),470,0);d.style.transform=`translate3d(${x}px,${y}px,0) rotateZ(${-camS.yaw}deg) rotateX(${-camS.tilt}deg) scale(.85)`});
}
const sayT=[];
function say(k,text,ms=1500){
  const d=botEls[k-1];if(!d)return;const s=d.querySelector('.say');
  s.textContent=text;s.classList.add('show');clearTimeout(sayT[k]);sayT[k]=setTimeout(()=>s.classList.remove('show'),ms);
}
const setOn=k=>botEls.forEach((d,i)=>d.classList.toggle('on',i+1===k));

/* ---------- 시골집 벽 ---------- */
const PW=2400,PH=720;
const lattice=(x,y,w,h)=>{let s=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f5eedb" stroke="#7a5230" stroke-width="12"/>`;for(let i=1;i<6;i++)s+=`<path d="M${x+w*i/6} ${y}v${h}" stroke="#8a6038" stroke-width="4"/>`;for(let j=1;j<10;j++)s+=`<path d="M${x} ${y+h*j/10}h${w}" stroke="#8a6038" stroke-width="4"/>`;return s};
const PANO=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" width="${PW}" height="${PH}">
<defs><pattern id="wp" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#e8d9b9"/><path d="M30 14l8 16-8 16-8-16z" fill="#dccaa3"/></pattern></defs>
<rect width="${PW}" height="${PH}" fill="url(#wp)"/><rect width="${PW}" height="70" fill="#5b3a22"/><path d="M0 70h${PW}" stroke="#3e2615" stroke-width="10"/>
${[0,600,1200,1800].map(x=>`<rect x="${x}" y="70" width="34" height="${PH-70}" fill="#7a5230"/>`).join('')}
${lattice(110,170,190,520)}${lattice(300,170,190,520)}
<rect x="660" y="190" width="480" height="500" rx="10" fill="#1e1613"/><rect x="680" y="210" width="214" height="440" fill="#2a1f1b"/><rect x="906" y="210" width="214" height="440" fill="#2a1f1b"/>
${[[787,320],[1013,320],[787,520],[1013,520]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="64" ry="34" fill="none" stroke="#bfe6df" stroke-width="5" opacity=".8"/><path d="M${x-40} ${y}q40-50 80 0" stroke="#f3cfe9" stroke-width="5" fill="none" opacity=".8"/>`).join('')}
<circle cx="890" cy="430" r="7" fill="#d9b56a"/><circle cx="910" cy="430" r="7" fill="#d9b56a"/>
<rect x="1290" y="130" width="300" height="110" fill="#f8f1df" stroke="#6b4426" stroke-width="10"/><text x="1440" y="205" font-size="54" text-anchor="middle" fill="#2a1d14" font-family="serif" font-weight="700">家和萬事成</text>
<circle cx="1360" cy="380" r="62" fill="#6b4426"/><circle cx="1360" cy="380" r="50" fill="#fffbef"/><path d="M1360 380v-34M1360 380l22 12" stroke="#2a1d14" stroke-width="6" stroke-linecap="round"/>
<rect x="1500" y="300" width="160" height="220" fill="#fffdf6" stroke="#cfc4ad" stroke-width="3"/><rect x="1500" y="300" width="160" height="44" fill="#c3241b"/><text x="1580" y="440" font-size="96" text-anchor="middle" fill="#c3241b" font-family="sans-serif" font-weight="800">12</text>
<rect x="1880" y="520" width="380" height="170" fill="#5b3a22"/><rect x="1930" y="330" width="280" height="200" rx="18" fill="#7b7f86"/><rect x="1952" y="350" width="200" height="160" rx="22" fill="#2b3a3f"/><circle cx="2180" cy="390" r="10" fill="#c9c9c9"/><circle cx="2180" cy="430" r="10" fill="#c9c9c9"/>
<path d="M2330 690v-200" stroke="#4d6fa8" stroke-width="12"/><circle cx="2330" cy="450" r="70" fill="#8fb3e8" opacity=".85"/><circle cx="2330" cy="450" r="18" fill="#4d6fa8"/><ellipse cx="2330" cy="690" rx="60" ry="12" fill="#4d6fa8"/>
<rect y="${PH-34}" width="${PW}" height="34" fill="#6b4426"/></svg>`;
wall.style.backgroundImage=`url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(PANO)}")`;

/* ---------- 카메라 ---------- */
const VIEWS=[{n:'내 자리',yaw:0,tilt:50,zoom:0},{n:'가까이',yaw:0,tilt:36,zoom:230},{n:'위에서',yaw:0,tilt:0,zoom:0,all:true}];
const camS={yaw:0,tilt:50,zoom:0,v:0};
let base=1,ws=1,PP=1000,VW=400,SH=400;
function fit(){
  const w=view.clientWidth,h=view.clientHeight,top=(document.querySelector('.top')?.offsetHeight||60)+34,bot=$('hud').offsetHeight;
  const sh=Math.max(220,h-top-bot);
  base=Math.min(w/500,sh/560);ws=Math.max(.35,base*.8);
  const cy=top+sh*.6;
  cam.style.top=cy+'px';
  PP=Math.round(Math.max(w,sh)*1.5+300*base);VW=w;SH=sh;
  view.style.perspective=PP+'px';
  view.style.perspectiveOrigin=`50% ${cy}px`;
  wall.style.backgroundSize=`${PW*ws}px ${PH*ws}px`;
  applyCam();
}
let hzT=0;
function horizon(){const r=$('floor').getBoundingClientRect();wall.style.height=Math.max(0,r.top+24)+'px'}
function applyCam(ease){
  cam.classList.toggle('ease',!!ease&&!RM.matches);
  cam.style.transform=`scale3d(${base},${base},${base}) translateZ(${camS.zoom}px) rotateX(${camS.tilt}deg) rotateZ(${camS.yaw}deg) translate3d(0,40px,0)`;
  placeBots();
  wall.style.backgroundPositionX=`${-camS.yaw/360*PW*ws}px`;
  horizon();clearTimeout(hzT);if(ease)hzT=setTimeout(horizon,750);
}
function setView(i){
  const v=VIEWS[i],k=Math.min(1,.6*SH/(560*base),VW/(1000*base));
  camS.v=i;Object.assign(camS,{yaw:v.yaw,tilt:v.tilt,zoom:v.all?PP*(1-1/k)/base:v.zoom});applyCam(true);return v.n;
}
const nextView=()=>setView((camS.v+1)%VIEWS.length);

/* 끌어서 돌리기, 두 손가락·휠로 당기기 */
const ptrs=new Map();let drag=null,pinch=null,dragged=false;
view.addEventListener('pointerdown',e=>{
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===1)drag={x:e.clientX,y:e.clientY,yaw:camS.yaw,tilt:camS.tilt,moved:false};
  else if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:camS.zoom};drag=null}
});
view.addEventListener('pointermove',e=>{
  if(!ptrs.has(e.pointerId))return;
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&ptrs.size===2){const [a,b]=[...ptrs.values()];camS.zoom=clamp(pinch.z+(Math.hypot(a.x-b.x,a.y-b.y)-pinch.d)*2/base,-1400,340);applyCam();return}
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved){if(Math.hypot(dx,dy)<7)return;drag.moved=true;view.classList.add('drag');try{view.setPointerCapture(e.pointerId)}catch(_){}}
  camS.yaw=drag.yaw+dx*.3;camS.tilt=clamp(drag.tilt-dy*.22,0,64);applyCam();
});
const up=e=>{ptrs.delete(e.pointerId);if(drag?.moved){dragged=true;setTimeout(()=>dragged=false,0)}if(!ptrs.size){drag=null;pinch=null;view.classList.remove('drag')}};
view.addEventListener('pointerup',up);view.addEventListener('pointercancel',up);
view.addEventListener('wheel',e=>{e.preventDefault();camS.zoom=clamp(camS.zoom-e.deltaY*.6,-1400,340);applyCam()},{passive:false});
let onPick=null;
view.addEventListener('click',e=>{if(dragged)return;const c=e.target.closest('.cd.pick');if(c&&onPick)onPick(+c.dataset.id)});
addEventListener('resize',fit);

window.SC={
  put,pos,els,sync,marks,fr,at,makeBots,say,setOn,fit,applyCam,setView,nextView,camS,
  setN(n){N=n;makeBots()},get N(){return N},
  set onPick(f){onPick=f},
  names:()=>['나',...BOTS.slice(0,N-1).map(b=>b.nm)]
};
})();
