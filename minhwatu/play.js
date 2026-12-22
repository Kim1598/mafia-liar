/* 민화투 · 판 진행(섞기 → 기리 → 나눠 주기 → 치기)과 화면 아래 내 패 */
(function(){
const {CARDS,KN,MN,ART}=HT;
const {mo,dealPlan,shuffle,fourOnFloor,result,botMove,pick,madeSets}=MH;
const $=id=>document.getElementById(id);
const RM=matchMedia('(prefers-reduced-motion: reduce)');
const W=ms=>new Promise(r=>setTimeout(r,RM.matches?Math.min(ms,150):ms));
const KO={g:0,y:1,t:2,p:3};
const nm=id=>`${mo(id)}월 ${KN[CARDS[id].k]}`;
const who=k=>SC.names()[k];
const subj=k=>k?who(k)+'가':'내가';

let S=null,REC={w:0,l:0,d:0},NB=1,run=0,going=false,cutResolve=null,lastHud=-1,lastMsg='',flashT=0;
try{const r=JSON.parse(localStorage.getItem('minhwatu-rec'));if(r)REC={w:r.w|0,l:r.l|0,d:r.d|0}}catch(e){}
try{const n=+localStorage.getItem('minhwatu-bots');if(n>=1&&n<=3)NB=n}catch(e){}
const save=()=>{try{localStorage.setItem('minhwatu-rec',JSON.stringify(REC));localStorage.setItem('minhwatu-bots',String(NB))}catch(e){}};
const blank=(n,dealer)=>({n,dealer,cutter:(dealer-1+n)%n,phase:'idle',deck:[...Array(48).keys()],deckAt:[0,0,0],hands:Array.from({length:n},()=>[]),floor:[],caps:Array.from({length:n},()=>[]),made:Array.from({length:n},()=>[]),slot:{},turn:-1,who:-1,sel:null,fc:null,hl:[],nw:[],take:[],after:null,next:null,over:null,nextDealer:0});
const deckSpot=k=>{const f=SC.fr(k),[x,y]=SC.at(f,k===0?250:205,0);return [x,y,f.rot]};
function msg(t,you=false){lastMsg=t;clearTimeout(flashT);const m=$('msg');m.textContent=t;m.className=you?'you':''}
function flash(t){const m=$('msg'),keep=[lastMsg,m.className];m.textContent=t;m.className='';clearTimeout(flashT);flashT=setTimeout(()=>{m.textContent=keep[0];m.className=keep[1]},1100)}
const sortMine=()=>S.hands[0].sort((a,b)=>mo(a)-mo(b)||KO[CARDS[a].k]-KO[CARDS[b].k]);

/* ---------- 판 시작: 모으기 → 섞기 → 기리 → 나눠 주기 ---------- */
function idle(){S=blank(NB+1,0);SC.setN(S.n);SC.setOn(-1);SC.sync(S,{dur:S?400:0});renderHUD();msg('')}
async function newGame(n,dealer){
  const my=++run;going=false;cutResolve=null;
  SC.setN(n);S=blank(n,dealer);S.phase='shuffle';S.deckAt=deckSpot(dealer);
  ['over','setup'].forEach(i=>$(i).hidden=true);
  SC.setOn(dealer);renderHUD();
  msg(`선: ${who(dealer)} · 패 모으는 중…`);
  const delay={};S.deck.forEach((id,i)=>delay[id]=i*10);
  await SC.sync(S,{dur:520,delay});if(my!==run)return;
  await doShuffle(my);if(my!==run)return;
  await doCut(my);if(my!==run)return;
  await doDeal(my);if(my!==run)return;
  if(fourOnFloor(S.floor)){msg('바닥에 같은 달 네 장! 다시 섞어요');await W(1300);if(my===run)newGame(n,dealer);return}
  S.turn=S.who=dealer;startTurn();
}
async function doShuffle(my){
  msg(`${subj(S.dealer)} 패를 섞는 중…`);if(S.dealer)SC.say(S.dealer,'섞는다~');
  const [cx,cy,rot]=S.deckAt,f=SC.fr(S.dealer),L=S.deck.slice(0,24),R=S.deck.slice(24);
  const half=(ids,u)=>ids.map((id,i)=>SC.put(id,{x:cx+f.px*u,y:cy+f.py*u,z:3+(ids.length-1-i)*.7,rz:rot,ry:180},{dur:300,lift:16}));
  await Promise.all([...half(L,-46),...half(R,46)]);if(my!==run)return;
  const lb=L.reverse(),rb=R.reverse(),bottom=[];
  while(lb.length||rb.length){const src=!rb.length||(lb.length&&Math.random()<.5)?lb:rb;for(let t=1+(Math.random()*2|0);t>0&&src.length;t--)bottom.push(src.shift())}
  await Promise.all(bottom.map((id,j)=>SC.put(id,{x:cx,y:cy,z:3+j*.7,rz:rot,ry:180},{dur:220,delay:j*15,lift:8})));
  S.deck=bottom.reverse();
  for(let r=0;r<5&&my===run;r++){const k=5+(Math.random()*9|0);S.deck.unshift(...S.deck.splice(-k));await SC.sync(S,{dur:300,lift:52})}
  S.deck=shuffle(S.deck);SC.sync(S,{dur:0});
}
async function doCut(my){
  S.phase='cut';renderHUD();
  let c;
  if(S.cutter===0){msg('기리를 떼 주세요',true);c=await new Promise(r=>cutResolve=r);if(my!==run)return}
  else{msg(`${subj(S.cutter)} 기리 떼는 중…`);await W(700);if(my!==run)return;c=Math.random()<.8?'cut':'tap';SC.say(S.cutter,c==='cut'?'뗐다!':'툭!')}
  S.phase='deal';renderHUD();
  const [cx,cy,rot]=S.deckAt,f=SC.fr(S.dealer);
  if(c==='tap'){msg(`${subj(S.cutter)} 툭 치고 그냥 뒀어요`);S.deck.forEach(id=>{const p=SC.pos[id];SC.put(id,{...p,z:p.z+8},{dur:110,lift:0})});await W(140);await SC.sync(S,{dur:140,lift:0});return}
  const k=12+(Math.random()*24|0),top=S.deck.slice(0,k),bot=S.deck.slice(k),sx=cx+f.px*-74,sy=cy+f.py*-74;
  msg(`${subj(S.cutter)} 기리를 뗐어요`);
  await Promise.all(top.map((id,i)=>SC.put(id,{x:sx,y:sy,z:3+(k-1-i)*.7,rz:rot,ry:180},{dur:380,lift:44})));if(my!==run)return;
  await Promise.all(bot.map((id,i)=>SC.put(id,{x:sx,y:sy,z:3+(47-i)*.7,rz:rot,ry:180},{dur:420,lift:70})));if(my!==run)return;
  S.deck=bot.concat(top);
  await SC.sync(S,{dur:320,lift:10});
}
async function doDeal(my){
  S.phase='deal';msg(`${subj(S.dealer)} 패를 나눠 주는 중…`);if(S.dealer)SC.say(S.dealer,'자, 받아');
  for(const pk of dealPlan(S.n,S.dealer)){
    if(my!==run)return;
    const delay={},got=[];
    for(let i=0;i<pk.k;i++){const id=S.deck.shift();(pk.to<0?S.floor:S.hands[pk.to]).push(id);delay[id]=i*80;got.push(id)}
    if(pk.to===0)sortMine();
    await SC.sync(S,{dur:430,delay});
    if(pk.to===0)renderHUD(got);
  }
  S.deckAt=[0,0,0];await SC.sync(S,{dur:520,lift:30});
}

/* ---------- 차례 진행 ---------- */
function startTurn(){
  S.who=S.turn;S.nw=[];S.hl=[];SC.setOn(S.turn);
  if(S.turn===0){S.phase='play';msg('내 차례 · 낼 패를 고르세요',true)}
  else{S.phase='busy';S.next='botPlay';msg(`${who(S.turn)} 차례`)}
  renderHUD();SC.marks(S);go();
}
async function place(w,id,pk){
  const ms=S.floor.filter(x=>mo(x)===mo(id)),h=S.hands[w];
  h.splice(h.indexOf(id),1);
  S.floor.push(id);S.nw=[id];S.sel=null;S.phase='busy';
  S.take=!ms.length?[]:ms.length===2?[id,pk]:[id,...ms];
  S.hl=S.take.filter(x=>x!==id);S.after='flip';S.next=S.take.length?'take':'flip';
  msg(`${who(w)}: ${nm(id)}`);renderHUD();
  await SC.sync(S,{dur:540});
}
const STEP={
  async botPlay(){const b=botMove(S,S.who);await place(S.who,b.id,b.pk)},
  async take(){
    const w=S.who;S.caps[w].push(...S.take);S.floor=S.floor.filter(x=>!S.take.includes(x));
    const got=S.take;S.take=[];S.hl=[];S.nw=[];S.next=S.after;
    const sets=madeSets(S.caps[w]),fresh=sets.filter(n=>!S.made[w].includes(n));S.made[w]=sets;
    if(fresh.length){if(w)SC.say(w,fresh.join(' · ')+'!',1800);else flash(fresh.join(' · ')+' 모았어요!')}
    else if(w&&got.some(id=>CARDS[id].k==='g'))SC.say(w,'광이다!');
    await SC.sync(S,{dur:500});
  },
  async flip(){
    const w=S.who,f=S.deck.shift(),ms=S.floor.filter(x=>mo(x)===mo(f));
    S.floor.push(f);S.nw=[f];msg(`뒤집기: ${nm(f)}`);
    if(ms.length===2&&w===0){S.phase='pickFlip';S.fc=f;S.hl=ms;renderHUD();await SC.sync(S,{dur:540});return}
    S.take=!ms.length?[]:ms.length===2?[f,pick(S,w,ms)]:[f,...ms];
    S.hl=S.take.filter(x=>x!==f);S.after='end';S.next=S.take.length?'take':'end';
    await SC.sync(S,{dur:540});
  },
  async end(){
    S.nw=[];S.hl=[];
    if(S.hands.every(h=>!h.length))return finish();
    S.turn=(S.who+1)%S.n;startTurn();
  }
};
const DELAY={botPlay:650,take:380,flip:420,end:300};
async function go(){
  if(going)return;going=true;const my=run;
  try{while(S.next&&my===run){const n=S.next;await W(DELAY[n]);if(my!==run||S.next!==n)break;S.next=null;await STEP[n]();renderHUD()}}
  finally{if(my===run)going=false}
}
async function finish(){
  const {r,winner}=result(S.caps);
  REC[r]++;save();S.over=r;S.phase='over';S.turn=-1;S.nextDealer=winner>=0?winner:S.dealer;
  SC.setOn(-1);renderHUD();msg('');SC.marks(S);
  if(winner>0)SC.say(winner,'이겼다!',2600);
  await W(800);showOver();
}
function playMine(id){
  if(S.turn!==0||(S.phase!=='play'&&S.phase!=='pickPlay'))return;
  const ms=S.floor.filter(x=>mo(x)===mo(id));
  if(ms.length===2){
    if(S.sel===id){S.sel=null;S.hl=[];S.phase='play';msg('내 차례 · 낼 패를 고르세요',true)}
    else{S.sel=id;S.hl=ms;S.phase='pickPlay';msg('바닥에서 가져올 패를 고르세요',true)}
    renderHUD();SC.marks(S);return;
  }
  place(0,id,null).then(go);
}
function choose(id){
  if(!S||!S.hl.includes(id))return;
  if(S.phase==='pickPlay')place(0,S.sel,id).then(go);
  else if(S.phase==='pickFlip'){S.take=[S.fc,id];S.hl=[id];S.after='end';S.phase='busy';S.next='take';renderHUD();SC.marks(S);go()}
}

/* ---------- 화면 아래(내 패·물음)와 창 ---------- */
const recText=()=>`${REC.w}승 ${REC.l}패${REC.d?` ${REC.d}무`:''}`;
function renderHUD(fresh=[]){
  $('rec').innerHTML=`<b>${REC.w}승</b> ${REC.l}패${REC.d?` ${REC.d}무`:''}`;
  const my=S.turn===0&&(S.phase==='play'||S.phase==='pickPlay'),hand=S.hands[0]||[];
  const w=Math.min(innerWidth,860),per=w<600&&hand.length>7?Math.ceil(hand.length/2):Math.max(hand.length,5);
  document.documentElement.style.setProperty('--hw',Math.min(70,Math.floor((w-24-(per-1)*6)/per))+'px');
  $('hand').innerHTML=hand.map(id=>{
    const can=my&&S.floor.some(x=>mo(x)===mo(id));
    return `<button class="hc${can?' can':''}${fresh.includes(id)?' new':''}${S.sel===id?' can':''}" data-id="${id}" aria-label="${mo(id)}월 ${MN[mo(id)]} ${KN[CARDS[id].k]}"${my?'':' disabled'}><img src="${ART[id]}" alt=""><span>${mo(id)}월</span></button>`;
  }).join('');
  let h='';
  if(S.phase==='cut'&&S.cutter===0)h='<p>기리를 떼 주세요</p><button class="btn" data-cut="cut">떼기</button><button class="btn line" data-cut="tap">툭 치고 그냥</button>';
  else if(S.phase==='pickPlay'||S.phase==='pickFlip')h=`<p>${S.phase==='pickPlay'?'바닥에 같은 달이 두 장이에요. 어느 패를 가져올까요?':'뒤집은 패와 같은 달이 두 장이에요. 어느 패를 가져올까요?'}</p>`+S.hl.map(id=>`<button class="hc" data-pick="${id}" aria-label="${nm(id)} 가져오기"><img src="${ART[id]}" alt=""><span>${KN[CARDS[id].k]}</span></button>`).join('');
  const a=$('ask');a.innerHTML=h;a.hidden=!h;
  const hh=$('hud').offsetHeight;if(hh!==lastHud){lastHud=hh;document.documentElement.style.setProperty('--hudh',hh+'px');SC.fit()}
}
function showOver(){
  $('rt').textContent={w:'승리',l:'패배',d:'무승부'}[S.over];$('rt').className=S.over;
  $('rr').textContent=`전적 ${recText()}`;$('over').hidden=false;$('again').focus();
}
const segUI=()=>[...$('seg').children].forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.n===NB)));
function openSetup(){segUI();$('setup').hidden=false;$('go').focus()}

$('hand').addEventListener('click',e=>{const b=e.target.closest('button[data-id]');if(b&&!b.disabled)playMine(+b.dataset.id)});
/* 내 패에 올리면 바닥의 같은 달 패가 빛난다 */
const hint=e=>{const b=e.target.closest('button[data-id]');if(b&&!b.disabled&&S.phase==='play'){const m=mo(+b.dataset.id);SC.marks({...S,hl:S.floor.filter(x=>mo(x)===m)})}};
for(const t of['pointerover','focusin'])$('hand').addEventListener(t,hint);
for(const t of['pointerout','focusout'])$('hand').addEventListener(t,()=>SC.marks(S));
$('ask').addEventListener('click',e=>{
  const c=e.target.closest('[data-cut]');if(c&&cutResolve){const r=cutResolve;cutResolve=null;r(c.dataset.cut);return}
  const p=e.target.closest('[data-pick]');if(p)choose(+p.dataset.pick);
});
SC.onPick=choose;
$('seg').addEventListener('click',e=>{const b=e.target.closest('[data-n]');if(!b)return;NB=+b.dataset.n;save();segUI();if(S.phase==='idle'||S.phase==='over')idle()});
$('go').onclick=()=>newGame(NB+1,0);
$('again').onclick=()=>newGame(S.n,S.nextDealer);
$('people').onclick=()=>{$('over').hidden=true;openSetup()};
$('new').onclick=openSetup;
$('camBtn').onclick=()=>flash(`시점: ${SC.nextView()}`);
$('rules').onclick=()=>{$('sheet').hidden=false;$('close').focus()};
$('close').onclick=()=>{$('sheet').hidden=true;$('rules').focus()};
for(const id of['sheet','setup'])$(id).addEventListener('click',e=>{if(e.target.id===id&&(id==='sheet'||S.phase!=='idle'))$(id).hidden=true});
addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(!$('sheet').hidden)$('close').click();else if(!$('setup').hidden&&S.phase!=='idle')$('setup').hidden=true;return}
  if(e.target.closest?.('input,textarea'))return;
  const c=SC.camS,d={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[e.key];
  if(d&&document.activeElement===document.body){c.yaw+=d[0];c.tilt=Math.min(64,Math.max(0,c.tilt+d[1]));SC.applyCam();e.preventDefault()}
});

/* ---------- 시작과 이어 하기 ---------- */
function restore(s){
  S=s;SC.setN(S.n);
  if(['shuffle','cut','deal'].includes(S.phase))return newGame(S.n,S.dealer);
  SC.sync(S,{dur:0});renderHUD();SC.setOn(S.phase==='over'?-1:S.turn);
  if(S.over)showOver();
  else if(S.turn===0&&S.phase==='play')msg('내 차례 · 낼 패를 고르세요',true);
  go();
}
const start=d=>{
  if(d?.NB)NB=d.NB;
  SC.fit();
  if(d?.S?.phase&&d.S.phase!=='idle')restore(d.S);else{idle();openSetup()}
};
window.claude?.hot?.snapshot?.(()=>({S,NB}));
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data??{});
})();
