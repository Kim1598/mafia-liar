/* 민화투 · 규칙과 봇 판단 (화면과 무관한 부분) */
(function(){
const {CARDS,SETS,PTS}=HT;
const mo=id=>CARDS[id].m;

/* 인원별 나눠 주기: [한 사람에게 줄 장수, 바닥에 깔 장수]를 두 바퀴 */
const DEAL={2:[[5,4],[5,4]],3:[[4,3],[3,3]],4:[[3,4],[2,4]]};
function dealPlan(n,dealer){
  const order=Array.from({length:n},(_,i)=>(dealer+1+i)%n);
  const out=[];
  for(const [h,f] of DEAL[n]){for(const p of order)out.push({to:p,k:h});out.push({to:-1,k:f})}
  return out;
}
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const fourOnFloor=floor=>{const c={};return floor.some(id=>(c[mo(id)]=(c[mo(id)]||0)+1)===4)};
const score=caps=>caps.reduce((s,id)=>s+PTS[CARDS[id].k],0)+SETS.reduce((s,x)=>s+(x.ids.every(i=>caps.includes(i))?x.b:0),0);
const madeSets=caps=>SETS.filter(x=>x.ids.every(i=>caps.includes(i))).map(x=>x.n);
/* 나(0번 자리) 기준 결과: 혼자 1등이면 승리, 1등이 여럿이면 무승부 */
function result(caps){
  const sc=caps.map(score),top=Math.max(...sc),tops=sc.filter(v=>v===top).length;
  const winner=tops===1?sc.indexOf(top):-1;
  return {r:sc[0]<top?'l':tops>1?'d':'w',winner};
}

/* ---------- 봇 ---------- */
function worth(S,id,w){
  let v=PTS[CARDS[id].k];
  for(const s of SETS){
    if(!s.ids.includes(id))continue;
    if(S.caps.some((c,j)=>j!==w&&s.ids.some(x=>c.includes(x))))continue;
    v+=s.b*(s.ids.filter(x=>S.caps[w].includes(x)).length+1)/s.ids.length;
  }
  return v;
}
function val(S,id,w){
  let d=0;
  for(let j=0;j<S.n;j++)if(j!==w)d=Math.max(d,worth(S,id,j));
  return worth(S,id,w)+.6*d;
}
const pick=(S,w,ms)=>ms.slice().sort((a,b)=>val(S,b,w)-val(S,a,w))[0];
function botMove(S,w){
  const seen=new Set([...S.hands[w],...S.floor,...S.caps.flat()]);
  let best=null;
  for(const id of S.hands[w]){
    const ms=S.floor.filter(x=>mo(x)===mo(id));let s,pk=null;
    if(!ms.length){
      const left=CARDS.some(c=>c.m===mo(id)&&!seen.has(c.id)),mine=S.hands[w].some(x=>x!==id&&mo(x)===mo(id));
      s=-(val(S,id,w)+2)*(left?(mine?.35:.75):.1);
    }else if(ms.length===3)s=[id,...ms].reduce((a,x)=>a+val(S,x,w),0)+4;
    else{pk=ms.length===2?pick(S,w,ms):ms[0];s=val(S,id,w)+val(S,pk,w)+1-(ms.length===2?val(S,ms.find(x=>x!==pk),w)*.3:0)}
    s+=Math.random()*1.5;
    if(!best||s>best.s)best={id,pk,s};
  }
  return best;
}

window.MH={mo,dealPlan,shuffle,fourOnFloor,score,madeSets,result,botMove,pick};
})();
