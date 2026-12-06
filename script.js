{
const cv=document.getElementById('cv'),ctx=cv.getContext('2d'),board=document.getElementById('board');
const $=id=>document.getElementById(id);
const PAPER=['#ff5a36','#3fa7ff','#ff7eb6','#f7f4ec','#9b7bff','#ff9f2e'];
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const LOCK='<svg viewBox="0 0 16 16" aria-label="未解放"><rect x="3" y="7" width="10" height="8" rx="2" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
let W=0,H=0,DPR=1,S=1,CX=0,CY=0;
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let prog=store.get('cuthalf-prog',{}),best=+store.get('cuthalf-best',0)||0;
const settings={sound:true,vibe:true,...store.get('cuthalf-settings',{})};

// ---------- random (seeded for stages) ----------
let R=Math.random;
const seeded=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const rnd=(a,b)=>a+R()*(b-a),pick=a=>a[Math.floor(R()*a.length)];

// ---------- geometry ----------
const area=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];a+=q[0]*r[1]-r[0]*q[1]}return Math.abs(a)/2};
function clip(p,a,b,sgn){ // keep side where sgn*cross >= 0
  const out=[],side=q=>sgn*((b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0]));
  for(let i=0;i<p.length;i++){
    const c=p[i],n=p[(i+1)%p.length],sc=side(c),sn=side(n);
    if(sc>=0)out.push(c);
    if((sc>=0)!==(sn>=0)){const t=sc/(sc-sn);out.push([c[0]+(n[0]-c[0])*t,c[1]+(n[1]-c[1])*t])}
  }
  return out;
}
const inside=(p,x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const[a,b]=p[i],[d,e]=p[j];if((b>y)!==(e>y)&&x<(d-a)*(y-b)/(e-b)+a)c=!c}return c};
const centroid=p=>{let x=0,y=0;p.forEach(q=>{x+=q[0];y+=q[1]});return[x/p.length,y/p.length]};
// the line with the same direction (or through the same pin) that splits exactly 50:50
function ghostLine(poly,a,b,pin){
  const tot=area(poly),d=[b[0]-a[0],b[1]-a[1]];
  const frac=(p,dd)=>{const A=clip(poly,p,[p[0]+dd[0],p[1]+dd[1]],1);return A.length>2?area(A)/tot:0};
  const bis=(f,lo,hi)=>{let fl=f(lo);for(let i=0;i<44;i++){const m=(lo+hi)/2,fm=f(m);if((fm>0)===(fl>0)){lo=m;fl=fm}else hi=m}return(lo+hi)/2};
  if(pin){const th=bis(t=>frac(pin,[Math.cos(t),Math.sin(t)])-.5,Math.atan2(d[1],d[0]),Math.atan2(d[1],d[0])+Math.PI);return[pin,[pin[0]+Math.cos(th),pin[1]+Math.sin(th)]]}
  const L=Math.hypot(...d),n=[-d[1]/L,d[0]/L],t=bis(t=>frac([a[0]+n[0]*t,a[1]+n[1]*t],d)-.5,-3,3),p=[a[0]+n[0]*t,a[1]+n[1]*t];
  return[p,[p[0]+d[0],p[1]+d[1]]];
}

// area-weighted centroid (stays inside most pieces, unlike the vertex average)
function aCentroid(p){
  let a=0,x=0,y=0;
  for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length],c=q[0]*r[1]-r[0]*q[1];a+=c;x+=(q[0]+r[0])*c;y+=(q[1]+r[1])*c}
  return Math.abs(a)<1e-9?centroid(p):[x/(3*a),y/(3*a)];
}
// split a simple polygon by a line into its real fragments (a concave shape can give 3+)
function splitPoly(poly,a,b){
  const d=[b[0]-a[0],b[1]-a[1]];
  let off=0;const raw=q=>d[0]*(q[1]-a[1])-d[1]*(q[0]-a[0]);
  if(poly.some(q=>Math.abs(raw(q))<1e-9))off=1e-7;
  const side=q=>raw(q)+off,V=[];
  for(let i=0;i<poly.length;i++){
    const c=poly[i],n=poly[(i+1)%poly.length],sc=side(c),sn=side(n);
    V.push({p:c,s:Math.sign(sc)});
    if(sc*sn<0){const t=sc/(sc-sn),p=[c[0]+(n[0]-c[0])*t,c[1]+(n[1]-c[1])*t];V.push({p,x:true,t:p[0]*d[0]+p[1]*d[1]})}
  }
  V.forEach((v,i)=>v.i=i);
  const X=V.filter(v=>v.x).sort((u,v)=>u.t-v.t);
  if(X.length<2||X.length%2)return null;
  for(let k=0;k<X.length;k+=2){X[k].pair=X[k+1];X[k+1].pair=X[k]}
  const used=new Set(),out=[];
  for(const v0 of V){
    if(v0.x||used.has(v0.i))continue;
    const pts=[];let cur=v0.i,g=0;
    do{const nd=V[cur];
      if(nd.x){pts.push(nd.p,nd.pair.p);cur=(nd.pair.i+1)%V.length}
      else{used.add(cur);pts.push(nd.p);cur=(cur+1)%V.length}
    }while(cur!==v0.i&&++g<V.length*2);
    if(g>=V.length*2)return null;
    if(pts.length>2&&area(pts)>1e-6)out.push({pts,side:v0.s});
  }
  return out.length>=2?out:null;
}

// ---------- shapes (unit coords, about radius 0.75) ----------
const reg=(n,r=0.72,ph=-Math.PI/2)=>Array.from({length:n},(_,i)=>[Math.cos(ph+i*2*Math.PI/n)*r,Math.sin(ph+i*2*Math.PI/n)*r]);
const MAKERS={
  rect:()=>{const w=rnd(.45,.8),h=rnd(.3,.6);return[[-w,-h],[w,-h],[w,h],[-w,h]]},
  tri:()=>[[rnd(-.7,-.3),.55],[rnd(.3,.75),.55],[rnd(-.5,.5),-.7]],
  poly:()=>reg(Math.floor(rnd(5,9))),
  quad:()=>{const o=rnd(0,6);return[0,1,2,3].map(i=>{const a=o+i*Math.PI/2+rnd(-.35,.35),r=rnd(.5,.82);return[Math.cos(a)*r,Math.sin(a)*r]})},
  trap:()=>{const t=rnd(.15,.45);return[[-t+rnd(-.2,.2),-.5],[t,-.5],[.75,.5],[-.75,.5]]},
  blob:()=>{const n=Math.floor(rnd(6,11)),o=rnd(0,6);return Array.from({length:n},(_,i)=>{const a=o+i*2*Math.PI/n+rnd(-.25,.25),r=rnd(.45,.8);return[Math.cos(a)*r,Math.sin(a)*r]})},
  star:()=>{const n=Math.floor(rnd(4,7)),ri=rnd(.3,.45);return Array.from({length:n*2},(_,i)=>{const a=-Math.PI/2+i*Math.PI/n,r=i%2?ri*rnd(.85,1.15):.78*rnd(.85,1);return[Math.cos(a)*r,Math.sin(a)*r]})},
  L:()=>{const a=rnd(.25,.4),b=rnd(.25,.4);return[[-.6,-.7],[-.6+a,-.7],[-.6+a,.7-b],[.7,.7-b],[.7,.7],[-.6,.7]]},
  T:()=>{const s=rnd(.15,.25),h=rnd(.2,.35),o=rnd(-.3,.3);return[[-.75,-.65],[.75,-.65],[.75,-.65+h],[o+s,-.65+h],[o+s,.7],[o-s,.7],[o-s,-.65+h],[-.75,-.65+h]]},
  heart:()=>Array.from({length:48},(_,i)=>{const t=i/48*Math.PI*2;return[.045*16*Math.sin(t)**3,-.045*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))-.05]}),
  moon:()=>{const pts=[];for(let i=0;i<=24;i++){const a=-Math.PI/2+i/24*Math.PI*2*.75+Math.PI*.125;pts.push([Math.cos(a)*.72,Math.sin(a)*.72])}const k=rnd(.3,.45);for(let i=24;i>=0;i--){const a=-Math.PI/2+i/24*Math.PI*2*.75+Math.PI*.125;pts.push([Math.cos(a)*.55+k*.35,Math.sin(a)*.55])}return pts},
  zig:()=>{const n=Math.floor(rnd(3,5)),pts=[],w=1.4/n;for(let i=0;i<=n;i++)pts.push([-.7+i*w,i%2?-.65:-.35]);for(let i=n;i>=0;i--)pts.push([-.7+i*w,(i%2?.25:.6)+rnd(-.1,.1)]);return pts}
};
// more shapes (simple polygons; arcs approximated with points)
const PI=Math.PI,arcP=(cx,cy,rx,ry,a0,a1,n)=>Array.from({length:n+1},(_,i)=>{const a=a0+(a1-a0)*i/n;return[cx+Math.cos(a)*rx,cy+Math.sin(a)*ry]});
const polar=(n,f)=>Array.from({length:n},(_,i)=>{const a=i/n*2*PI,r=f(a);return[Math.cos(a)*r,Math.sin(a)*r]});
Object.assign(MAKERS,{
  circle:()=>reg(40,rnd(.62,.76)),
  ellipse:()=>{const a=rnd(.68,.8),b=rnd(.34,.5);return arcP(0,0,a,b,0,2*PI,40).slice(0,-1)},
  semi:()=>arcP(0,.3,.76,.76,PI,2*PI,28),
  fan:()=>{const s=rnd(.9,1.5);return[[0,.6],...arcP(0,.6,1.1,1.1,-PI/2-s/2,-PI/2+s/2,20)]},
  diamond:()=>{const w=rnd(.42,.62);return[[0,-.78],[w,0],[0,.78],[-w,0]]},
  para:()=>{const k=rnd(.22,.38),h=rnd(.32,.48);return[[-.75+k,-h],[.75,-h],[.75-k,h],[-.75,h]]},
  kite:()=>{const t=rnd(-.45,-.22),w=rnd(.42,.58);return[[0,-.78],[w,t],[0,.78],[-w,t]]},
  egg:()=>Array.from({length:40},(_,i)=>{const a=i/40*2*PI;return[Math.cos(a)*.52*(1+.2*Math.sin(a)),Math.sin(a)*.74]}),
  drop:()=>Array.from({length:44},(_,i)=>{const t=i/44*2*PI;return[.62*Math.sin(t)*Math.sin(t/2),-.78*Math.cos(t)]}),
  shield:()=>[[-.65,-.7],[0,-.58],[.65,-.7],[.62,.05],[.38,.48],[0,.78],[-.38,.48],[-.62,.05]],
  house:()=>{const r=rnd(-.82,-.62);return[[0,r],[.72,-.12],[.55,-.12],[.55,.7],[-.55,.7],[-.55,-.12],[-.72,-.12]]},
  lemon:()=>{const h=rnd(.36,.5),top=[],bot=[];for(let i=0;i<=20;i++){const x=-.78+1.56*i/20,y=h*(1-(x/.78)**2);top.push([x,-y]);if(i>0&&i<20)bot.unshift([x,y])}return top.concat(bot)},
  rtri:()=>{const w=rnd(.55,.75),h=rnd(.5,.72);return[[-w,-h],[w,h],[-w,h]]},
  round:()=>{const w=.72,h=rnd(.38,.55),r=.22;return[...arcP(w-r,-h+r,r,r,-PI/2,0,6),...arcP(w-r,h-r,r,r,0,PI/2,6),...arcP(-w+r,h-r,r,r,PI/2,PI,6),...arcP(-w+r,-h+r,r,r,PI,PI*1.5,6)]},
  pill:()=>{const w=.74,h=rnd(.24,.36);return[...arcP(w-h,0,h,h,-PI/2,PI/2,14),...arcP(-w+h,0,h,h,PI/2,PI*1.5,14)]},
  arrow:()=>{const t=rnd(.14,.22),hx=rnd(0,.25);return[[-.75,-t],[hx,-t],[hx,-.48],[.75,0],[hx,.48],[hx,t],[-.75,t]]},
  cross:()=>{const s=rnd(.17,.26),L=.74;return[[-s,-L],[s,-L],[s,-s],[L,-s],[L,s],[s,s],[s,L],[-s,L],[-s,s],[-L,s],[-L,-s],[-s,-s]]},
  U:()=>{const t=rnd(.2,.3),b=rnd(.2,.32);return[[-.65,-.7],[-.65+t,-.7],[-.65+t,.7-b],[.65-t,.7-b],[.65-t,-.7],[.65,-.7],[.65,.7],[-.65,.7]]},
  H:()=>{const t=rnd(.2,.28),m=rnd(.1,.16);return[[-.68,-.7],[-.68+t,-.7],[-.68+t,-m],[.68-t,-m],[.68-t,-.7],[.68,-.7],[.68,.7],[.68-t,.7],[.68-t,m],[-.68+t,m],[-.68+t,.7],[-.68,.7]]},
  C:()=>{const g=rnd(.5,.8),ri=rnd(.38,.5);return[...arcP(0,0,.76,.76,g,2*PI-g,30),...arcP(0,0,ri,ri,2*PI-g,g,24)]},
  bolt:()=>[[-.1,-.8],[.45,-.8],[.12,-.15],[.5,-.15],[-.25,.8],[-.02,.1],[-.45,.1]],
  cloud:()=>polar(72,a=>.52+.16*Math.abs(Math.sin(3*a))).map(([x,y])=>[x*1.12,y*.82]),
  flower:()=>{const n=Math.floor(rnd(5,7));return polar(80,a=>.4+.36*Math.abs(Math.cos(n*a/2)))},
  gear:()=>{const n=Math.floor(rnd(8,11)),o=.76,i0=.58,pts=[];for(let k=0;k<n;k++){const a=k*2*PI/n,s=PI/n;pts.push([Math.cos(a-s*.5)*i0,Math.sin(a-s*.5)*i0],[Math.cos(a-s*.28)*o,Math.sin(a-s*.28)*o],[Math.cos(a+s*.28)*o,Math.sin(a+s*.28)*o],[Math.cos(a+s*.5)*i0,Math.sin(a+s*.5)*i0])}return pts},
  stairs:()=>{const n=Math.floor(rnd(3,5)),w=1.4/n,pts=[[-.7,.7]];for(let k=0;k<n;k++){pts.push([-.7+k*w,.7-(k+1)*w],[-.7+(k+1)*w,.7-(k+1)*w])}pts.push([.7,.7]);return pts},
  X:()=>MAKERS.cross().map(([x,y])=>[(x-y)*.72,(x+y)*.72]),
  chevron:()=>{const t=rnd(.3,.42);return[[-.75,-.55],[-.75+t,-.55],[0,.6-t*1.5],[.75-t,-.55],[.75,-.55],[0,.62]]},
  fish:()=>{const g=.55;return[...arcP(-.15,0,.55,.4,g,2*PI-g,26),[.75,-.42],[.5,0],[.75,.42]]},
  tree:()=>[[0,-.8],[.4,-.3],[.22,-.3],[.6,.2],[.12,.2],[.12,.75],[-.12,.75],[-.12,.2],[-.6,.2],[-.22,-.3],[-.4,-.3]],
  crown:()=>{const d=rnd(-.15,.05);return[[-.7,.55],[-.7,-.45],[-.35,d],[0,-.62],[.35,d],[.7,-.45],[.7,.55]]},
  mushroom:()=>{const s=rnd(.16,.24);return[...arcP(0,.05,.76,.7,PI,2*PI,26),[s,.05],[s,.75],[-s,.75],[-s,.05]]},
  cat:()=>[[-.6,-.75],[-.25,-.4],[.25,-.4],[.6,-.75],...arcP(0,.12,.66,.6,-.22,PI+.22,26)],
  rocket:()=>[[0,-.8],[.22,-.45],[.22,.3],[.45,.6],[.45,.76],[.15,.55],[-.15,.55],[-.45,.76],[-.45,.6],[-.22,.3],[-.22,-.45]],
  ghost:()=>[...arcP(0,-.12,.56,.6,PI,2*PI,24),[.56,.72],[.37,.55],[.18,.72],[0,.55],[-.18,.72],[-.37,.55],[-.56,.72]],
  hourglass:()=>{const m=rnd(.07,.16);return[[-.56,-.76],[.56,-.76],[m,0],[.56,.76],[-.56,.76],[-m,0]]},
  sparkle:()=>polar(64,a=>.2+.58*Math.abs(Math.cos(2*a))**4)
});
const KIND={
  convex:['rect','tri','poly','circle','ellipse','semi','diamond','para','kite','rtri','round','pill','egg'],
  irreg:['quad','blob','trap','fan','drop','shield','lemon','house'],
  dent:['L','T','star','moon','zig','arrow','cross','U','H','C','chevron','crown','tree','ghost','mushroom','heart'],
  odd:['bolt','fish','cat','rocket','cloud','flower','gear','stairs','X','hourglass','sparkle']};

function makeShape(kind,o={}){
  let p=MAKERS[kind]();
  const rot=o.rotFree?rnd(0,Math.PI*2):pick([0,Math.PI/2]),sc=rnd(.85,1.1),dx=rnd(-.14,.14),dy=rnd(-.1,.1);
  p=p.map(([x,y])=>[(x*Math.cos(rot)-y*Math.sin(rot))*sc+dx,(x*Math.sin(rot)+y*Math.cos(rot))*sc+dy]);
  const sh={base:p,kind,color:pick(PAPER),spin:o.spin?rnd(.15,.3)*pick([-1,1]):0,drift:o.drift?rnd(.25,.45):0,cons:o.cons||'free'};
  if(sh.cons==='angle')sh.ang=rnd(0,Math.PI);
  if(sh.cons==='pin'){let q=null;for(let i=0;i<80&&!q;i++){const c=[rnd(-.4,.4),rnd(-.4,.4)];if(inside(p,c[0],c[1]))q=c}sh.pin=q||centroid(p)}
  return sh;
}

// ---------- worlds & stages ----------
const WORLDS=[
  {name:'はじめの一刀',kinds:['rect','tri','poly','circle','diamond','pill','semi','round'],boss:'star',tol:[5,4],blades:3,tip:'スワイプで図形を半分に。線の延長が刃の通り道'},
  {name:'いびつ',kinds:['quad','blob','trap','tri','fan','drop','shield','lemon','house','egg','kite','para','rtri','ellipse'],boss:'blob',tol:[4,3],blades:3,tip:'NEW いびつな形。中心を通すだけでは切れない'},
  {name:'へこみ',kinds:['L','T','star','moon','zig','arrow','cross','U','H','C','chevron','crown','tree','ghost','mushroom'],boss:'heart',tol:[3,2.5],blades:2,tip:'NEW へこんだ形。割れた破片は合計で計算'},
  {name:'まわる',kinds:['quad','blob','star','L','T','bolt','fish','cat','rocket','cloud','flower','gear'],boss:'zig',tol:[3,2],blades:2,tip:'NEW 図形がまわる。切るタイミングも勝負'},
  {name:'しばり',kinds:['quad','blob','L','T','star','heart','stairs','X','hourglass','sparkle','cloud','flower','gear','C'],boss:'moon',tol:[2,1.2],blades:1,tip:'NEW グリッドなし。目だけが頼り'}
];
const REQ=[0,0,14,24,34],NS=6;
function stageCfg(w,s){
  const wd=WORLDS[w],boss=s===NS-1,t=boss?wd.tol[1]:wd.tol[0]+(wd.tol[1]-wd.tol[0])*s/4;
  const c={w,s,boss,count:boss?1:5,tol:Math.round(t*10)/10,blades:boss?1:wd.blades,kinds:boss?[wd.boss]:wd.kinds,
    spin:w===3,drift:w===3&&s>=3,cons:'free',grid:true,tip:s===0?wd.tip:'',seed:(w+1)*7919+s*104729};
  if(w===3&&s===3)c.tip='NEW 揺れも加わる';
  if(w===4){c.grid=s===1||s===2;c.cons=['free','angle','pin','angle','pin','free'][s];
    if(s===1)c.tip='NEW 刃の向きが固定。押したまま位置を決めて、離して切る';
    if(s===2)c.tip='NEW 刃は必ずピンを通る。押したまま向きを決めて、離して切る'}
  if(boss)c.tip='BOSS 一発勝負。刃は1本だけ';
  return c;
}
const starReq=c=>({s2:Math.max(1,Math.round(c.tol*6)/10),s3:Math.max(.7,Math.round(c.tol*3.5)/10)});
const key=(w,s)=>w+'-'+s,starsOf=(w,s)=>prog[key(w,s)]||0,cleared=(w,s)=>starsOf(w,s)>0;
const totalStars=()=>Object.values(prog).reduce((a,b)=>a+b,0);
const worldOpen=w=>w===0||(cleared(w-1,NS-1)&&totalStars()>=REQ[w]);
const stageOpen=(w,s)=>worldOpen(w)&&(s===0||cleared(w,s-1));
const label2=c=>`${c.w+1}-${c.boss?'BOSS':c.s+1}`;
const consHint={angle:'刃の向き固定 — 押して位置を決め、離して切る',pin:'ピンを通す — 押して向きを決め、離して切る'};

// ---------- endless ----------
function poolFor(lv){
  if(lv<=2)return KIND.convex;
  if(lv<=4)return[...KIND.convex,...KIND.irreg];
  if(lv<=6)return[...KIND.irreg,...KIND.dent];
  return[...KIND.irreg,...KIND.dent,...KIND.odd];
}
const tolFor=lv=>Math.max(1.2,5.2-lv*.35);

// ---------- saved data ----------
let modeBest=store.get('cuthalf-modes',{}),daily=store.get('cuthalf-daily',{}),stats=store.get('cuthalf-stats',{});
stats={cuts:0,ok:0,perfect:0,sumOk:0,kinds:{},ach:{},...stats};
const saveStats=()=>store.set('cuthalf-stats',stats);
const pad=n=>String(n).padStart(2,'0');
const dayKey=(d=new Date())=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
function dailyStreak(){let n=0;const d=new Date();if(!daily[dayKey(d)])d.setDate(d.getDate()-1);while(daily[dayKey(d)]){n++;d.setDate(d.getDate()-1)}return n}
function saveDaily(){const ks=Object.keys(daily).sort();ks.slice(0,Math.max(0,ks.length-90)).forEach(k=>delete daily[k]);store.set('cuthalf-daily',daily)}
const gridMark=e=>e<.3?'◎':e<1?'○':e<=3?'△':'×';
const fmtFrac=f=>f>=.01?(f*100).toFixed(f>=.1?1:2)+'%':'1/'+Math.round(1/f).toLocaleString();
const meanErr=r=>r.length?r.reduce((a,b)=>a+b.err,0)/r.length:0;

// ---------- state ----------
let G=null,trail=[],drag=false,cut=null,msg=null,audio=null;
const panels=['pStart','pSelect','pResult','pOver','pRec','pSet','pHow'];
const show=id=>{panels.forEach(p=>$(p).hidden=p!==id);document.body.classList.toggle('onTitle',id==='pStart')};
const tol=()=>G.mode==='stage'?G.cfg.tol:MODES[G.mode].tol();
const avoidColor=sh=>{if(G.shape&&sh.color===G.shape.color)sh.color=PAPER[(PAPER.indexOf(sh.color)+1)%PAPER.length];return sh};
// the larger piece becomes the next shape: re-centred, turned and scaled up to fill the mat
function normalize(p){
  const c=aCentroid(p),a=Math.random()*Math.PI*2,co=Math.cos(a),si=Math.sin(a);
  const q=p.map(([x,y])=>[(x-c[0])*co-(y-c[1])*si,(x-c[0])*si+(y-c[1])*co]),r=Math.max(...q.map(v=>Math.hypot(v[0],v[1])));
  return q.map(v=>[v[0]/r*.74,v[1]/r*.74]);
}
const DAILY_N=10,TIME_MS=60000,DAILY_KINDS=[...KIND.irreg,...KIND.dent,...KIND.odd];
const MODES={
  endless:{name:'エンドレス',desc:'刃3本で何体切れるか。完璧で刃が戻る',
    init:()=>({score:0,level:1,blades:3,maxBlades:3,combo:0,startBest:best,recordHit:false}),
    tol:()=>tolFor(G.level),best:()=>best?best+'点':'—',
    next(){
      if(G.blades<=0)return finishMode();
      const lv=G.level;startShape(avoidColor(makeShape(pick(poolFor(lv)),{rotFree:lv>=3,spin:lv>=8,drift:lv>=10})));
      if(lv===12)msg={text:'ここからグリッドが薄れていく…',t:performance.now(),col:'#ffd23f'};
    }},
  daily:{name:'デイリー',desc:'今日の10体。全員同じ図形で、記録は1日1回',
    init(){
      const day=dayKey(),shapes=[];R=seeded(+day.replace(/-/g,''));let prev=null;
      for(let i=0;i<DAILY_N;i++){const sh=makeShape(pick(DAILY_KINDS),{rotFree:true});if(sh.color===prev)sh.color=PAPER[(PAPER.indexOf(prev)+1)%PAPER.length];prev=sh.color;shapes.push(sh)}
      R=Math.random;return{day,shapes,official:!daily[day],blades:0,maxBlades:0};
    },
    tol:()=>3,best:()=>{const d=daily[dayKey()];return d?`今日 ${d.avg.toFixed(2)}%`:`未挑戦 ・ ${dailyStreak()}日連続`},
    next(){if(G.results.length>=DAILY_N)return finishMode();startShape(G.shapes[G.results.length])}},
  chain:{name:'切り続ける',desc:'大きい方の破片をさらに半分に。どこまで刻めるか',
    init:()=>({blades:3,maxBlades:3,n:0,frac:1,keep:null,kind:null}),
    tol:()=>3,best:()=>modeBest.chain?modeBest.chain+'刀':'—',
    next(){
      if(G.blades<=0)return finishMode();
      if(!G.keep){const sh=makeShape(pick([...KIND.convex,...KIND.irreg]),{rotFree:true});G.kind=sh.kind;return startShape(sh)}
      startShape({base:normalize(G.keep),kind:G.kind,color:PAPER[G.results.length%PAPER.length],spin:0,drift:0,cons:'free'});
    }},
  time:{name:'タイムアタック',desc:'60秒で何体切れるか。失敗は−3秒',
    init:()=>({score:0,blades:0,maxBlades:0,tEnd:performance.now()+TIME_MS}),
    tol:()=>3,best:()=>modeBest.time?modeBest.time+'体':'—',
    next(){if(performance.now()>=G.tEnd)return finishMode();startShape(avoidColor(makeShape(pick([...KIND.convex,...KIND.irreg,...KIND.dent]),{rotFree:true})))}},
  one:{name:'一発勝負',desc:'1体だけ。誤差の小ささだけを競う',
    init:()=>({blades:0,maxBlades:0}),
    tol:()=>3,best:()=>modeBest.one!=null?modeBest.one.toFixed(2)+'%':'—',
    next(){if(G.results.length)return finishMode();startShape(makeShape(pick(Object.keys(MAKERS)),{rotFree:true}))}}
};
const MODE_ORDER=['daily','chain','time','one','endless'];

function startStage(w,s){
  const c=stageCfg(w,s),shapes=[];R=seeded(c.seed);
  let prev=null;
  for(let i=0;i<c.count;i++){
    const sh=makeShape(pick(c.kinds),{rotFree:w>0,spin:c.spin,drift:c.drift,cons:c.cons});
    if(sh.color===prev)sh.color=PAPER[(PAPER.indexOf(prev)+1)%PAPER.length];
    prev=sh.color;shapes.push(sh);
  }
  R=Math.random;
  G={mode:'stage',cfg:c,shapes,idx:0,blades:c.blades,maxBlades:c.blades,results:[],done:false};
  show(null);startShape(shapes[0]);
}
function startMode(m){G={mode:m,results:[],done:false,streak:0,...MODES[m].init()};show(null);MODES[m].next()}
function startShape(sh){G.shape=sh;sh.t0=performance.now();cut=null;trail=[];msg=null;updateHUD()}
function livePoly(now){
  const s=G.shape,t=(now-s.t0)/1000,a=s.spin*t,ox=s.drift?Math.sin(t*s.drift*2)*.12:0;
  if(!a&&!ox)return s.base;
  const c=Math.cos(a),n=Math.sin(a);
  return s.base.map(([x,y])=>[x*c-y*n+ox,x*n+y*c]);
}
const bladesHTML=()=>`<span class="lives">${Array.from({length:G.maxBlades},(_,i)=>`<i class="${i<G.blades?'':'off'}"></i>`).join('')}</span>`;
function updateHUD(){
  let items=[],hud='';
  const m=G&&G.mode;
  if(m==='stage'){
    const c=G.cfg;
    items=[[label2(c),'ステージ'],[`${G.done?G.results.length:Math.min(G.idx+1,c.count)}/${c.count}`,'図形'],[bladesHTML(),'刃'],['±'+c.tol.toFixed(1)+'%','許容誤差']];
    const sb=starsOf(c.w,c.s);
    hud=c.tip?`<span class="tip">${c.tip}</span>`:`<b>${WORLDS[c.w].name}</b> — 許容誤差 <b>±${c.tol.toFixed(1)}%</b>`+(sb?` ・ 自己ベスト <b>${'★'.repeat(sb)}</b>`:'')+(c.blades>1?' ・ 完璧で刃が戻る':'');
    if(consHint[c.cons]&&!c.tip)hud+=`<br>${consHint[c.cons]}`;
    const q=starReq(c);hud+=`<br>★2 平均${q.s2}%以下 ・ ★3 ${q.s3}%以下＋ノーミス`;
  }else if(m==='endless'){
    items=[[G.score,'スコア'],[G.level,'レベル'],['×'+(1+.5*Math.max(0,G.combo-1)).toFixed(1),'コンボ'],[bladesHTML(),'刃'],[Math.max(best,G.score),'ベスト']];
    hud=`スワイプで一刀両断 — 許容誤差 <b>±${tolFor(G.level).toFixed(1)}%</b>`+(best>G.score?` ・ ベストまであと <b>${best-G.score}</b>`:best?' ・ <span class="tip">ベスト更新中！</span>':'')+' ・ 完璧で刃が1本戻る';
  }else if(m==='daily'){
    items=[[`${Math.min(G.results.length+(G.done?0:1),DAILY_N)}/${DAILY_N}`,'図形'],['±3.0%','許容誤差'],[G.results.length?meanErr(G.results).toFixed(2)+'%':'—','平均誤差']];
    hud=`<b>${G.day}</b> のデイリー — `+(G.official?'この挑戦が今日の記録になる':'<span class="tip">練習（今日の記録はもう付いています）</span>');
  }else if(m==='chain'){
    items=[[G.n,'刀'],[bladesHTML(),'刃'],[fmtFrac(G.frac),'元の面積'],[Math.max(modeBest.chain||0,G.n),'ベスト']];
    hud='切った大きい方の破片が次の図形になる — 許容誤差 <b>±3.0%</b>';
  }else if(m==='time'){
    items=[[Math.max(0,Math.ceil((G.tEnd-performance.now())/1000)),'残り秒'],[G.score,'成功'],[Math.max(modeBest.time||0,G.score),'ベスト']];
    hud='60秒で何体切れるか — 許容誤差 <b>±3.0%</b> ・ 失敗は−3秒';
  }else if(m==='one'){
    items=[[modeBest.one!=null?modeBest.one.toFixed(2)+'%':'—','ベスト誤差']];
    hud='1体だけの一発勝負。誤差の小ささだけを競う';
  }
  $('stats').innerHTML=items.map(([v,l])=>`<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  $('hud').innerHTML=G&&!G.done?hud:'';
  $('bMenu').hidden=!G||G.done;$('bMenu').textContent=G&&G.mode==='stage'?'ステージ選択':'タイトルへ';
}

// ---------- input ----------
const toU=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left-CX)/S,(e.clientY-r.top-CY)/S]};
function lineFromTrail(){
  if(!trail.length)return null;
  const a=trail[0],b=trail[trail.length-1],sh=G.shape;
  if(sh.cons==='angle')return[b,[b[0]+Math.cos(sh.ang),b[1]+Math.sin(sh.ang)]];
  if(sh.cons==='pin')return Math.hypot(b[0]-sh.pin[0],b[1]-sh.pin[1])<.06?null:[sh.pin,b];
  return Math.hypot(b[0]-a[0],b[1]-a[1])<.12?null:[a,b];
}
cv.addEventListener('pointerdown',e=>{
  if(!G||G.done)return;
  if(!audio){try{audio=new (window.AudioContext||window.webkitAudioContext)()}catch(err){}}
  if(cut){ // swiping during the result skips ahead and starts the next cut at once
    if(performance.now()-cut.t<220)return;
    advance();if(!G||G.done||cut)return;
  }
  drag=true;trail=[toU(e)];cv.setPointerCapture(e.pointerId);
});
addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();look=[e.clientX-r.left,e.clientY-r.top]});
cv.addEventListener('pointermove',e=>{if(drag){trail.push(toU(e));if(trail.length>40)trail.splice(1,1)}});
cv.addEventListener('pointerup',()=>{
  if(!drag)return;drag=false;
  if(!G||G.done){trail=[];return}
  const ln=lineFromTrail();trail=[];
  if(!ln){msg={text:G.shape.cons==='pin'?'ピンから離れた位置で指を離す':'短すぎ！図形を横切って長めにスワイプ',t:performance.now()};return}
  doCut(ln[0],ln[1]);
});
cv.addEventListener('pointercancel',()=>{drag=false;trail=[]});

function doCut(a,b){
  const now=performance.now(),poly=livePoly(now),tot=area(poly);
  const A=clip(poly,a,b,1),B=clip(poly,a,b,-1),aa=A.length>2?area(A):0,ab=B.length>2?area(B):0;
  if(aa<tot*.005||ab<tot*.005){msg={text:'空振り！刃が図形を通っていない',t:now};return}
  const m=G.mode,pa=aa/(aa+ab)*100,err=Math.abs(pa-50),T=tol(),ok=err<=T,perfect=err<.3;
  const d=[b[0]-a[0],b[1]-a[1]],L=Math.hypot(...d),nrm=[-d[1]/L,d[0]/L];
  let grade=!ok?'ズレすぎ…':perfect?'完璧！':err<1?'お見事':err<T/2?'まずまず':'ギリギリ',sub=`誤差 ${err.toFixed(2)}%`,pts=0;
  if(ok&&!perfect&&err<.8)sub+=` ・ あと${(err-.3).toFixed(2)}%で完璧`;
  if(!ok&&G.maxBlades){G.blades--;sub+=' ・ 刃が1本折れた'}
  if(m==='endless'&&ok){
    pts=Math.round(100*Math.pow(1-err/T,1.4))+20+(perfect?60:0);
    G.combo=err<1?G.combo+1:0;pts=Math.round(pts*(1+.5*Math.max(0,G.combo-1)));
    G.score+=pts;G.level++;sub+=`  +${pts}`;
  }else if(m==='endless')G.combo=0;
  if(m==='time'){if(ok)G.score++;else{G.tEnd-=3000;sub+=' ・ −3秒'}}
  if(perfect&&G.maxBlades&&G.blades<G.maxBlades){G.blades++;sub+=' ・ 刃が1本戻った'}
  let record=false;
  if(m==='endless'&&!G.recordHit&&G.startBest>0&&G.score>G.startBest){G.recordHit=record=true}
  G.results.push({err,ok,p:perfect});
  G.streak=ok?(G.streak||0)+1:0;
  const pieces=(splitPoly(poly,a,b)||[{pts:A,side:1},{pts:B,side:-1}]).map(pc=>({...pc,c:aCentroid(pc.pts),ar:area(pc.pts),rot:(Math.random()<.5?-1:1)*(.04+Math.random()*.08)}));
  const big=sd=>pieces.filter(p=>p.side===sd).sort((u,v)=>v.ar-u.ar)[0];
  if(m==='chain'){
    const k=pieces.reduce((u,v)=>v.ar>u.ar?v:u);G.keep=k.pts;G.frac*=k.ar/tot;if(ok)G.n++;
    sub+=` ・ 残り 元の${fmtFrac(G.frac)}`;
  }
  if(m==='daily'&&G.official){daily[G.day]={avg:meanErr(G.results),grid:G.results.map(r=>gridMark(r.err)).join(''),n:G.results.length};saveDaily()}
  // lifetime record
  stats.cuts++;if(ok){stats.ok++;stats.sumOk+=err}if(perfect)stats.perfect++;
  const kd=stats.kinds[G.shape.kind]||(stats.kinds[G.shape.kind]={c:0,p:0});kd.c++;if(perfect)kd.p++;
  saveStats();
  cut={pieces,la:(big(1)||{c:aCentroid(A)}).c,lb:(big(-1)||{c:aCentroid(B)}).c,pa,pb:100-pa,err,signed:pa-50,tol:T,grade,sub,ok,perfect,a,b,nrm,t:now,
    color:G.shape.color,record,pts,mid:aCentroid(poly),ghost:perfect?null:ghostLine(poly,a,b,G.shape.pin)};
  updateHUD();sfx(ok,perfect,record,G.streak);checkAch();
  if(settings.vibe&&navigator.vibrate){try{navigator.vibrate(ok?(perfect?[20,40,20]:15):60)}catch(e){}}
}
function advance(){
  cut=null;
  if(G.mode==='stage'){
    G.idx++;
    if(G.blades<=0||G.idx>=G.cfg.count){finishStage();return}
    startShape(G.shapes[G.idx]);
  }else MODES[G.mode].next();
}
function sfx(ok,perfect,record,streak=0){
  if(!audio||!settings.sound)return;try{
    const t=audio.currentTime,out=audio.destination;
    // swish: filtered noise
    const len=audio.sampleRate*.12,buf=audio.createBuffer(1,len,audio.sampleRate),ch=buf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=(Math.random()*2-1)*(1-i/len);
    const src=audio.createBufferSource(),f=audio.createBiquadFilter(),ng=audio.createGain();
    src.buffer=buf;f.type='bandpass';f.frequency.setValueAtTime(5000,t);f.frequency.exponentialRampToValueAtTime(1500,t+.12);ng.gain.value=.25;
    src.connect(f).connect(ng).connect(out);src.start(t);
    const notes=!ok?[196,147]:record?[784,988,1175,1568,1976]:perfect?[1047,1319,1568]:[880,1175];
    notes.forEach((hz,i)=>{const o=audio.createOscillator(),g=audio.createGain(),s=t+.06+i*(record?.09:.07);
      o.type=ok?'triangle':'sawtooth';o.frequency.value=ok?hz*2**(Math.min(Math.max(streak-1,0),10)/12):hz;g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(ok?.12:.06,s+.01);g.gain.exponentialRampToValueAtTime(.001,s+.25);
      o.connect(g).connect(out);o.start(s);o.stop(s+.27)});
  }catch(e){}
}

// ---------- titles, shape book, achievements ----------
const KNAMES={rect:'長方形',tri:'三角形',poly:'正多角形',quad:'四角形',trap:'台形',blob:'いびつ形',star:'星',L:'L字',T:'T字',heart:'ハート',moon:'三日月',zig:'ジグザグ',
  circle:'円',ellipse:'楕円',semi:'半円',fan:'扇形',diamond:'ひし形',para:'平行四辺形',kite:'たこ形',egg:'たまご',drop:'しずく',shield:'盾',house:'家',lemon:'レモン',rtri:'直角三角形',round:'角丸',pill:'カプセル',
  arrow:'矢印',cross:'十字',U:'U字',H:'H字',C:'C字',bolt:'稲妻',cloud:'雲',flower:'花',gear:'歯車',stairs:'階段',X:'バツ',chevron:'山形',fish:'魚',tree:'木',crown:'王冠',mushroom:'キノコ',cat:'ねこ',rocket:'ロケット',ghost:'おばけ',hourglass:'砂時計',sparkle:'キラキラ'};
const TITLES=[[2.0,'紙切り職人'],[1.5,'寸法師'],[1.0,'名工'],[.7,'達人'],[.4,'神の手']];
function titleOf(){
  const n=stats.ok;if(n<20)return{t:'見習い',hint:`あと${20-n}回成功すると称号が決まる`};
  const avg=stats.sumOk/n;let t='見習い',nx=null;
  for(const[th,name]of TITLES){if(avg<=th)t=name;else{nx=[th,name];break}}
  return{t,avg,hint:nx?`平均${nx[0]}%以下で「${nx[1]}」`:'最高位に到達'};
}
const ACH=[
  ['first','はじめての一刀','図形を1回切る',()=>stats.cuts>=1],
  ['perfect','完璧デビュー','完璧（誤差0.3%未満）を出す',()=>stats.perfect>=1],
  ['perfect50','完璧50回','完璧を通算50回',()=>stats.perfect>=50],
  ['cuts500','500回切った','通算500回切る',()=>stats.cuts>=500],
  ['w1','はじめの一刀 制覇','ワールド1のBOSSをクリア',()=>cleared(0,NS-1)],
  ['wall','全ワールド制覇','ワールド5のBOSSをクリア',()=>cleared(4,NS-1)],
  ['stars90','星コンプリート','★90をすべて集める',()=>totalStars()>=WORLDS.length*NS*3],
  ['end5000','エンドレス5000点','エンドレスで5000点',()=>best>=5000],
  ['chain10','十刀流','切り続けるで10刀',()=>(modeBest.chain||0)>=10],
  ['time20','早切り名人','タイムアタックで20体',()=>(modeBest.time||0)>=20],
  ['daily7','一週間皆勤','デイリーを7日連続',()=>dailyStreak()>=7],
  ['one01','針の穴','一発勝負で誤差0.1%未満',()=>modeBest.one!=null&&modeBest.one<.1],
  ['allkinds','図鑑コンプリート',`全${Object.keys(MAKERS).length}種の図形を切る`,()=>Object.keys(MAKERS).every(k=>stats.kinds[k])]
];
function checkAch(){
  const got=ACH.filter(([id,,,f])=>!stats.ach[id]&&f());
  if(!got.length)return;
  got.forEach(([id,name])=>{stats.ach[id]=dayKey();toast('実績解除 — '+name)});saveStats();
}
const tq=[];let tBusy=false;
function toast(t){tq.push(t);if(!tBusy)nextToast()}
function nextToast(){
  const t=tq.shift(),el=$('toast');if(!t){tBusy=false;return}
  tBusy=true;el.textContent=t;el.classList.add('on');
  setTimeout(()=>{el.classList.remove('on');setTimeout(nextToast,300)},2300);
}
function kindSVG(k,on){
  const r0=R;R=seeded(k.charCodeAt(0)*131+k.length*977);const p=MAKERS[k]();R=r0;
  const d='M'+p.map(q=>`${(q[0]*52+50).toFixed(1)} ${(q[1]*52+50).toFixed(1)}`).join('L')+'Z';
  const c=aCentroid(p),cx=c[0]*52+50,cy=c[1]*52+50,eyes=on&&inside(p,c[0]-.14,c[1]-.04)&&inside(p,c[0]+.14,c[1]-.04);
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}" ${on?`fill="${PAPER[k.charCodeAt(0)%PAPER.length]}" stroke="${PAPER[k.charCodeAt(0)%PAPER.length]==='#f7f4ec'?'#cfc6ae':'#fff'}" stroke-width="3" stroke-linejoin="round"`:'style="fill:var(--tint2)"'}/>${eyes?`<g fill="#13251d"><ellipse cx="${cx-7}" cy="${cy-2}" rx="3.2" ry="4.4"/><ellipse cx="${cx+7}" cy="${cy-2}" rx="3.2" ry="4.4"/></g><path d="M${cx-4} ${cy+6}q4 3 8 0" stroke="#13251d" stroke-width="2.6" fill="none" stroke-linecap="round"/>`:''}</svg>`;
}
function openRecords(){
  const ti=titleOf(),rate=stats.cuts?Math.round(stats.ok/stats.cuts*100):0,kinds=Object.keys(MAKERS),found=kinds.filter(k=>stats.kinds[k]).length,ach=ACH.filter(([id])=>stats.ach[id]).length;
  $('recBody').innerHTML=`
    <div class="rtitle"><span>いまの称号</span><b>${ti.t}</b><em>${ti.avg!=null?`成功した切断の平均誤差 ${ti.avg.toFixed(2)}% ・ `:''}${ti.hint}</em></div>
    <div class="rstats">${[[stats.cuts,'切った回数'],[rate+'%','成功率'],[stats.perfect,'完璧'],[dailyStreak()+'日','デイリー連続']].map(([v,l])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
    <h3>図形図鑑 <span>${found} / ${kinds.length}</span></h3>
    <div class="book">${kinds.map(k=>{const s=stats.kinds[k];return `<div class="bk${s?'':' un'}">${kindSVG(k,!!s)}<b>${s?KNAMES[k]:'？？？'}</b><span>${s?`${s.c}回 ・ 完璧${s.p}`:'未発見'}</span>${s&&s.p?'<i>完璧</i>':''}</div>`}).join('')}</div>
    <h3>実績 <span>${ach} / ${ACH.length}</span></h3>
    <ul class="ach">${ACH.map(([id,name,desc])=>`<li class="${stats.ach[id]?'':'no'}"><b>${stats.ach[id]?'✓':'—'}</b><div><strong>${name}</strong><span>${desc}</span></div></li>`).join('')}</ul>`;
  G=null;show('pRec');updateHUD();
}

// ---------- celebration ----------
function confetti(n=60){
  if(RM)return;const box=document.createElement('div');box.className='confetti';
  const cols=['#ff5a36','#3fa7ff','#ffd23f','#ff7eb6','#9b7bff','#1fbf86'];
  for(let i=0;i<n;i++){const el=document.createElement('i'),r=Math.random;
    el.style.cssText=`left:${r()*100}%;--c:${cols[i%cols.length]};--d:${1.6+r()*1.4}s;--w:${r()*.5}s;--x:${(r()-.5)*160}px;--r:${(r()-.5)*1440}deg;${r()<.3?'border-radius:50%;width:10px;height:10px':''}`;
    box.appendChild(el)}
  board.appendChild(box);setTimeout(()=>box.remove(),3600);
}
function blip(){
  if(!settings.sound)return;
  if(!audio){try{audio=new (window.AudioContext||window.webkitAudioContext)()}catch(err){return}}
  try{const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();
    o.type='sine';o.frequency.setValueAtTime(620,t);o.frequency.exponentialRampToValueAtTime(1240,t+.07);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.12,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+.12);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.13)}catch(e){}
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled&&b.id!=='bSnd')blip()});

// ---------- results ----------
function nextOf(w,s){return s<NS-1?[w,s+1]:w<WORLDS.length-1?[w+1,0]:null}
function finishStage(){
  G.done=true;cut=null;
  const c=G.cfg,r=G.results,clear=G.blades>0&&r.length>=c.count;
  // stars scale with the stage's tolerance; misses don't count toward the average
  const okr=r.filter(x=>x.ok),avg=okr.length?okr.reduce((a,b)=>a+b.err,0)/okr.length:99,perf=r.filter(x=>x.p).length,miss=r.length-okr.length;
  const q=starReq(c),s2=clear&&avg<=q.s2,s3=s2&&!miss&&(avg<=q.s3||perf>=(c.boss?1:2)),stars=clear?1+s2+s3:0;
  const prev=starsOf(c.w,c.s),wasW1=cleared(0,NS-1),hadOpen=WORLDS.map((_,w)=>worldOpen(w));
  if(stars>prev){prog[key(c.w,c.s)]=stars;store.set('cuthalf-prog',prog)}
  $('rTag').textContent=`${label2(c)} ${WORLDS[c.w].name}`;
  $('rTitle').textContent=clear?(stars===3?'パーフェクト！':'クリア！'):'失敗…';
  $('rStars').innerHTML=[1,2,3].map(i=>`<span class="${i<=stars?'on':''}">★</span>`).join('');
  const conds=[[clear,c.boss?'許容誤差内で切る':'5つ切りきる（刃を残す）'],[s2,c.boss?`誤差${q.s2}%以下（今回 ${avg<99?avg.toFixed(2)+'%':'—'}）`:`成功した切断の平均誤差${q.s2}%以下（今回 ${avg<99?avg.toFixed(2)+'%':'—'}）`],[s3,c.boss?`誤差${q.s3}%以下 か 完璧`:`刃を折らずに、平均${q.s3}%以下 か 完璧2回以上`]];
  $('rConds').innerHTML=conds.map(([ok,t])=>`<li class="${ok?'':'no'}"><b>${ok?'✓':'—'}</b>${t}</li>`).join('');
  $('rHist').innerHTML=r.map(h=>`<span class="${h.p?'p':h.ok?'':'x'}">${h.err.toFixed(1)}</span>`).join('');
  const nx=nextOf(c.w,c.s),canNext=clear&&nx&&stageOpen(...nx);
  const notes=[];
  if(stars>prev&&prev>0)notes.push(`自己ベスト更新（★${prev} → ★${stars}）`);
  WORLDS.forEach((wd,w)=>{if(!hadOpen[w]&&worldOpen(w))notes.push(`ワールド${w+1}「${wd.name}」が解放されました`)});
  if(!wasW1&&cleared(0,NS-1))notes.push('モード（デイリー・エンドレスほか）も解放');
  let note=notes.join(' ・ ');
  if(clear&&nx&&!canNext&&!worldOpen(nx[0]))note=`ワールド${nx[0]+1}には★${REQ[nx[0]]}が必要（いま★${totalStars()}）。★3を狙ってリトライ！`;
  if(clear&&!nx)note='全ワールド制覇！ ★をすべて集められるか';
  if(!clear)note=c.boss?'ボスは一発勝負。50%ラインを思い出してもう一度':'失敗した図形には正解の50%ラインが出ています';
  $('rNote').textContent=note;
  $('bNext').hidden=!canNext;
  $('bRetry').className=canNext?'ghost':'';
  show('pResult');updateHUD();checkAch();if(clear)setTimeout(()=>confetti(stars===3?110:stars===2?60:30),250);
}
function finishMode(){
  G.done=true;cut=null;G.overAt=performance.now();
  const m=G.mode,r=G.results,perf=r.filter(h=>h.p).length,okc=r.filter(h=>h.ok),avgOk=okc.length?meanErr(okc).toFixed(2)+'%':'—';
  const recLine=(isRec,prev,cur,unit,diff)=>isRec?(prev?`前回ベスト ${prev}${unit} から ${diff}`:'はじめての記録'):prev?`ベスト ${prev}${unit}`:'';
  let o={};
  if(m==='endless'){
    const prev=G.startBest,isRec=G.score>prev;if(isRec){best=G.score;store.set('cuthalf-best',best)}
    o={title:isRec?'NEW RECORD':'刃が尽きました',isRec,big:G.score,rec:isRec?recLine(1,prev,G.score,'点','+'+(G.score-prev)):prev?`ベストまであと ${prev-G.score}（ベスト ${prev}）`:'',
      info:`レベル${G.level}まで到達 ・ 成功${okc.length}回 ・ 平均誤差${avgOk} ・ 完璧${perf}回`,
      copy:`CutHalf エンドレス ${G.score}点 / レベル${G.level}\n`+r.map(h=>gridMark(h.err)).join('')};
  }else if(m==='daily'){
    const avg=meanErr(r),grid=r.map(h=>gridMark(h.err)).join(''),rec=daily[G.day],st=dailyStreak();
    o={title:G.official?`${G.day} の記録`:'練習の結果',big:avg.toFixed(2)+'%',
      rec:G.official?`${st}日連続 ・ 平均誤差は小さいほど良い`:`今日の記録 ${rec.avg.toFixed(2)}% ・ ${st}日連続`,
      info:`完璧${perf}回 ・ ◎完璧 ○1%未満 △3%以内 ×それ以上 ・ また明日、新しい10体`,
      copy:`CutHalf デイリー ${G.day}\n平均誤差 ${(G.official?avg:rec.avg).toFixed(2)}%\n${G.official?grid:rec.grid}\n${st}日連続`,again:'練習する'};
  }else if(m==='chain'){
    const prev=modeBest.chain||0,isRec=G.n>prev;if(isRec){modeBest.chain=G.n;store.set('cuthalf-modes',modeBest)}
    o={title:isRec?'NEW RECORD':'刃が尽きました',isRec,big:G.n+'刀',rec:isRec?recLine(1,prev,G.n,'刀','+'+(G.n-prev)):recLine(0,prev,0,'刀'),
      info:`元の面積の ${fmtFrac(G.frac)} まで刻んだ ・ 完璧${perf}回`,copy:`CutHalf 切り続ける ${G.n}刀（元の${fmtFrac(G.frac)}まで）\n`+r.map(h=>gridMark(h.err)).join('')};
  }else if(m==='time'){
    const prev=modeBest.time||0,isRec=G.score>prev;if(isRec){modeBest.time=G.score;store.set('cuthalf-modes',modeBest)}
    o={title:isRec?'NEW RECORD':'タイムアップ',isRec,big:G.score+'体',rec:isRec?recLine(1,prev,G.score,'体','+'+(G.score-prev)):recLine(0,prev,0,'体'),
      info:`${r.length}回切って成功${okc.length}回 ・ 平均誤差${avgOk} ・ 完璧${perf}回`,copy:`CutHalf タイムアタック 60秒で${G.score}体\n`+r.map(h=>gridMark(h.err)).join('')};
  }else if(m==='one'){
    const e=r[0].err,prev=modeBest.one,isRec=prev==null||e<prev;if(isRec){modeBest.one=e;store.set('cuthalf-modes',modeBest)}
    o={title:isRec?'NEW RECORD':'一発勝負',isRec,big:e.toFixed(2)+'%',rec:isRec?(prev!=null?`前回ベスト ${prev.toFixed(2)}% から −${(prev-e).toFixed(2)}`:'はじめての記録'):`ベスト ${prev.toFixed(2)}%`,
      info:r[0].p?'完璧！':'誤差は小さいほど良い',copy:`CutHalf 一発勝負 誤差${e.toFixed(2)}%`};
  }
  $('oTitle').textContent=o.title;$('oTitle').className=o.isRec?'recT':'';
  $('oScore').textContent=o.big;$('oRec').textContent=o.rec||'';$('oInfo').textContent=o.info;
  $('oHist').innerHTML=m==='daily'?`<span class="grid">${o.copy.split('\n')[2]}</span>`:r.map(h=>`<span class="${h.p?'p':h.ok?'':'x'}">${h.err.toFixed(1)}</span>`).join('');
  $('bAgain').textContent=o.again||'もう一度';G.copy=o.copy;
  show('pOver');updateHUD();checkAch();if(o.isRec)setTimeout(()=>confetti(110),250);
}
function openSelect(){
  G=null;cut=null;trail=[];drag=false;
  const tot=totalStars();$('totStars').textContent=`★${tot} / ${WORLDS.length*NS*3}`;
  let firstOpen=null;
  $('worlds').innerHTML=WORLDS.map((wd,w)=>{
    const open=worldOpen(w),ws=Array.from({length:NS},(_,s)=>starsOf(w,s)).reduce((a,b)=>a+b,0);
    const info=open?`★${ws} / ${NS*3}`:!cleared(w-1,NS-1)?`ワールド${w}のBOSSをクリアで解放`:`★${REQ[w]}で解放（いま★${tot}）`;
    return `<section class="world${open?'':' locked'}" style="--wc:${['#1fbf86','#3fa7ff','#9b7bff','#ff9f2e','#ff5a36'][w]}"><div class="wh"><b>ワールド${w+1}</b><span>${wd.name}</span><em>${info}</em></div><div class="tiles">`+
      Array.from({length:NS},(_,s)=>{
        const so=stageOpen(w,s),st=starsOf(w,s),nxt=so&&!st&&!firstOpen;if(nxt)firstOpen=[w,s];
        return `<button class="tile${s===NS-1?' boss':''}${nxt?' next':''}" data-w="${w}" data-s="${s}"${so?'':' disabled'} aria-label="ステージ${w+1}-${s===NS-1?'BOSS':s+1}"><b>${s===NS-1?'BOSS':s+1}</b>${so?`<i class="st">${[1,2,3].map(i=>`<span class="${i<=st?'on':''}">★</span>`).join('')}</i>`:LOCK}</button>`;
      }).join('')+`</div></section>`;
  }).join('');
  show('pSelect');updateHUD();$('pSelect').scrollTop=0;
}
const ICON={
  main:['#fff','<path d="M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="#ffbf1f" stroke="#1d1a10" stroke-width="1.8" stroke-linejoin="round"/>'],
  daily:['#ff5a36','<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/><circle cx="12" cy="15" r="1.6" fill="#fff"/>'],
  chain:['#9b7bff','<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M12 4v16M12 12h8M16 12v8"/>'],
  time:['#3fa7ff','<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 3h5M12 3v3.5"/>'],
  one:['#ff7eb6','<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="#fff"/>'],
  endless:['#1fbf86','<path d="M7.5 9a3 3 0 1 0 0 6c3.5 0 5.5-6 9-6a3 3 0 1 1 0 6c-3.5 0-5.5-6-9-6z"/>']};
const iconHTML=k=>`<i class="mi" style="--mc:${ICON[k][0]}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICON[k][1]}</svg></i>`;
function openTitle(){
  G=null;cut=null;trail=[];drag=false;
  const mo=cleared(0,NS-1),tot=totalStars(),fresh=!Object.keys(prog).length;
  const main=`<button class="mcard main" data-m="main" style="--i:0">${iconHTML('main')}<b>メインモード</b><span>5ワールド・30ステージ。★を集めて先へ進む</span><em>${fresh?'ここから始めよう':`★${tot} / ${WORLDS.length*NS*3}`}</em></button>`;
  $('menuList').innerHTML=main+MODE_ORDER.map((k,i)=>{const md=MODES[k];
    return `<button class="mcard${k==='daily'&&mo&&!daily[dayKey()]?' today':''}" data-m="${k}" style="--i:${i+1}"${mo?'':' disabled'}>${iconHTML(k)}<b>${md.name}${k==='daily'&&mo&&!daily[dayKey()]?'<i>今日まだ</i>':''}</b><span>${md.desc}</span><em>${mo?md.best():`${LOCK} ワールド1のBOSSで解放`}</em></button>`}).join('');
  show('pStart');updateHUD();$('pStart').scrollTop=0;
}
$('worlds').addEventListener('click',e=>{const b=e.target.closest('.tile');if(b&&!b.disabled)startStage(+b.dataset.w,+b.dataset.s)});
$('menuList').addEventListener('click',e=>{
  const b=e.target.closest('.mcard');if(!b||b.disabled)return;
  if(b.dataset.m==='main')Object.keys(prog).length?openSelect():startStage(0,0);else startMode(b.dataset.m);
});
const backFromPlay=()=>G&&G.mode==='stage'?openSelect():openTitle();
$('bMenu').onclick=backFromPlay;$('bSel').onclick=openSelect;$('bSel2').onclick=openTitle;
// ---------- settings ----------
function applySettings(){
  $('optSound').checked=settings.sound;$('optVibe').checked=settings.vibe;
  $('bSnd').setAttribute('aria-pressed',String(settings.sound));
}
function setOpt(k,v){
  settings[k]=v;store.set('cuthalf-settings',settings);applySettings();
  if(k==='sound'&&v){if(!audio){try{audio=new (window.AudioContext||window.webkitAudioContext)()}catch(err){}}if(audio&&audio.state==='suspended')audio.resume();sfx(true,false)}
  if(k==='vibe'&&v&&navigator.vibrate){try{navigator.vibrate(30)}catch(e){}}
}
$('optSound').onchange=e=>setOpt('sound',e.target.checked);
$('optVibe').onchange=e=>setOpt('vibe',e.target.checked);
$('bSnd').onclick=()=>setOpt('sound',!settings.sound);
$('bSet').onclick=()=>{G=null;show('pSet');updateHUD()};
$('bSetBack').onclick=openTitle;
$('bHow').onclick=()=>{G=null;show('pHow');updateHUD()};$('bHowBack').onclick=openTitle;
applySettings();
$('bRec').onclick=openRecords;$('bRecBack').onclick=openTitle;$('bTitle').onclick=openTitle;
$('bRetry').onclick=()=>startStage(G.cfg.w,G.cfg.s);
$('bNext').onclick=()=>{const nx=nextOf(G.cfg.w,G.cfg.s);if(nx)startStage(...nx)};
$('bAgain').onclick=()=>startMode(G.mode);
$('pOver').addEventListener('click',e=>{if(!e.target.closest('button')&&G&&G.mode!=='stage'&&performance.now()-G.overAt>700)startMode(G.mode)});
$('bCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText(G.copy);$('bCopy').textContent='コピーしました'}catch(e){$('bCopy').textContent='コピーできませんでした'}
  setTimeout(()=>$('bCopy').textContent='結果をコピー',1600);
};
addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(G&&!G.done)backFromPlay();else if(!$('pRec').hidden||!$('pSelect').hidden||!$('pSet').hidden||!$('pHow').hidden)openTitle()}
  if(e.key==='Enter'&&!$('pResult').hidden)(!$('bNext').hidden?$('bNext'):$('bRetry')).click();
});

// ---------- render ----------
function resize(){
  const r=board.getBoundingClientRect();DPR=Math.min(2,window.devicePixelRatio||1);W=r.width;H=r.height;
  cv.width=W*DPR;cv.height=H*DPR;S=Math.min(W,H*.92)/2*.84;CX=W/2;CY=H/2+Math.min(16,H*.025);
}
const boardRO=new ResizeObserver(resize);boardRO.observe(board);resize();
const X=x=>CX+x*S,Y=y=>CY+y*S;
function path(p,ox=0,oy=0){ctx.beginPath();p.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](X(x+ox),Y(y+oy)));ctx.closePath()}
function paper(p,col,ox,oy,alpha=1){
  ctx.save();ctx.globalAlpha=alpha;ctx.lineJoin='round';
  path(p,ox,oy);ctx.shadowColor='#06261a59';ctx.shadowBlur=0;ctx.shadowOffsetY=Math.max(4,S*.03);ctx.fillStyle=col;ctx.fill();
  ctx.shadowColor='transparent';ctx.lineWidth=Math.max(2.5,S*.016);ctx.strokeStyle='#ffffffe6';ctx.stroke();ctx.restore();
}
// paper characters: two eyes and a mouth that react to the cut
let look=null;
const INK='#13251d';
function face(p,mood,now,seed=0){
  const c=aCentroid(p);if(!inside(p,c[0],c[1]))return;
  const r=Math.min(58,Math.sqrt(area(p)/Math.PI)*S*.6);if(r<10)return;
  // keep the face inside: shrink until the eye corners are inside the shape
  const ex=r*.42/S,ey=r*.12/S;if(!inside(p,c[0]-ex,c[1]-ey)||!inside(p,c[0]+ex,c[1]-ey))return;
  const x=X(c[0]),y=Y(c[1]),blink=!RM&&mood==='idle'&&((now/1000+seed*1.7)%3.6)<.13;
  let lx=0,ly=0;if(look&&mood==='idle'){const dx=look[0]-x,dy=look[1]-y,L=Math.hypot(dx,dy)||1;lx=dx/L*r*.07;ly=dy/L*r*.07}
  ctx.save();ctx.translate(x,y);ctx.fillStyle=INK;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=Math.max(2.5,r*.12);
  // cheeks
  ctx.fillStyle='#ffffff50';[-1,1].forEach(s=>{ctx.beginPath();ctx.ellipse(s*r*.68,r*.22,r*.17,r*.1,0,0,7);ctx.fill()});ctx.fillStyle=INK;
  [-1,1].forEach(s=>{
    const exx=s*r*.36,eyy=-r*.12;
    if(mood==='happy'){ctx.beginPath();ctx.moveTo(exx-r*.14,eyy+r*.05);ctx.lineTo(exx,eyy-r*.1);ctx.lineTo(exx+r*.14,eyy+r*.05);ctx.stroke()}
    else if(mood==='sad'){const k=r*.1;ctx.beginPath();ctx.moveTo(exx-k,eyy-k);ctx.lineTo(exx+k,eyy+k);ctx.moveTo(exx+k,eyy-k);ctx.lineTo(exx-k,eyy+k);ctx.stroke()}
    else if(blink){ctx.beginPath();ctx.moveTo(exx-r*.12,eyy);ctx.lineTo(exx+r*.12,eyy);ctx.stroke()}
    else{ctx.beginPath();ctx.ellipse(exx+lx,eyy+ly,r*.1,r*.15,0,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(exx+lx+r*.03,eyy+ly-r*.06,r*.04,0,7);ctx.fill();ctx.fillStyle=INK}
  });
  ctx.beginPath();
  if(mood==='happy'){ctx.moveTo(-r*.2,r*.1);ctx.quadraticCurveTo(0,r*.5,r*.2,r*.1);ctx.closePath();ctx.fillStyle='#c0263a';ctx.fill();ctx.stroke()}
  else if(mood==='ok'){ctx.moveTo(-r*.17,r*.14);ctx.quadraticCurveTo(0,r*.36,r*.17,r*.14);ctx.stroke()}
  else if(mood==='sad'){ctx.moveTo(-r*.18,r*.3);ctx.quadraticCurveTo(-r*.09,r*.2,0,r*.3);ctx.quadraticCurveTo(r*.09,r*.4,r*.18,r*.3);ctx.stroke()}
  else if(mood==='focus'){ctx.ellipse(0,r*.24,r*.07,r*.09,0,0,7);ctx.fill()}
  else{ctx.moveTo(-r*.1,r*.18);ctx.quadraticCurveTo(0,r*.28,r*.1,r*.18);ctx.stroke()}
  ctx.restore();
}
function mat(grid){
  ctx.fillStyle=getComputedStyle(board).backgroundColor;ctx.fillRect(0,0,W,H);
  if(grid<=0)return;
  ctx.save();ctx.globalAlpha=grid;
  const step=S*.1;ctx.lineWidth=1;
  for(let k=-30;k<=30;k++){
    const x=CX+k*step,y=CY+k*step;
    ctx.strokeStyle=k%5===0?'#ffffff2e':'#ffffff12';
    if(x>=0&&x<=W){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
    if(y>=0&&y<=H){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
  }
  ctx.fillStyle='#ffffff40';ctx.font='11px "Zen Kaku Gothic New",sans-serif';ctx.textAlign='left';ctx.textBaseline='alphabetic';
  for(let k=-30;k<=30;k+=5){const x=CX+k*step;if(x>8&&x<W-14)ctx.fillText(String(Math.abs(k)),x+3,H-8)}
  ctx.restore();
}
const gridAlpha=()=>G.mode==='stage'?(G.cfg.grid?1:0):G.mode!=='endless'?1:G.level<12?1:Math.max(0,1-(G.level-11)*.2);
function piece(pc,col,ox,oy,rot,alpha,mood,now){
  const cx=X(pc.c[0]),cy=Y(pc.c[1]);
  ctx.save();ctx.translate(cx+ox*S,cy+oy*S);ctx.rotate(rot);ctx.translate(-cx,-cy);paper(pc.pts,col,0,0,alpha);
  if(mood&&pc.ar>.05)face(pc.pts,mood,now);ctx.restore();
}
// where this cut sits between -tol and +tol
function drawMeter(c,y,k){
  const mw=Math.min(300,W*.7),x0=W/2-mw/2,rng=c.tol*1.25,px=v=>x0+(Math.max(-rng,Math.min(rng,v))+rng)/(2*rng)*mw;
  ctx.save();
  ctx.fillStyle='#0b241bcc';ctx.beginPath();ctx.roundRect(x0-4,y-6,mw+8,12,6);ctx.fill();
  ctx.fillStyle='#ffffff30';ctx.fillRect(px(-c.tol),y-3,px(c.tol)-px(-c.tol),6);
  ctx.fillStyle='#ffd23f';ctx.fillRect(px(-.3),y-3,Math.max(2,px(.3)-px(-.3)),6);
  ctx.fillStyle='#fff';ctx.fillRect(W/2-1,y-7,2,14);
  const mx=px(c.signed*(RM?1:Math.min(1,k*1.4)));
  ctx.fillStyle=c.ok?'#fff':'#ff6b57';ctx.strokeStyle='#0b241b';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(mx,y-3);ctx.lineTo(mx-6,y-13);ctx.lineTo(mx+6,y-13);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.font='11px "Zen Kaku Gothic New",sans-serif';ctx.fillStyle='#f4f1e8b3';ctx.textBaseline='middle';
  ctx.textAlign='right';ctx.fillText('−'+c.tol.toFixed(1)+'%',x0-10,y);ctx.textAlign='left';ctx.fillText('+'+c.tol.toFixed(1)+'%',x0+mw+10,y);
  ctx.restore();
}
// first-ever play: a ghost finger showing the swipe
function drawDemo(now,sh){
  const p=((now-sh.t0)%1800)/1800;if(p>.7)return;
  const c=aCentroid(sh.base),q=p/.7,y0=-1.02,y1=1.02,y=y0+(y1-y0)*q,x=c[0]+.02;
  ctx.save();ctx.globalAlpha=Math.min(1,q*4,(1-q)*4);
  ctx.strokeStyle='#ffffffcc';ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(X(x),Y(y0));ctx.lineTo(X(x),Y(y));ctx.stroke();
  ctx.fillStyle='#fff';ctx.shadowColor='#0006';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(X(x),Y(y),13,0,7);ctx.fill();ctx.restore();
}
function label(text,x,y,size,col){
  ctx.font=`800 ${size}px "Outfit","Zen Kaku Gothic New",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineJoin='round';ctx.lineWidth=Math.max(3,size*.14);ctx.strokeStyle='#0b241bd9';ctx.strokeText(text,x,y);ctx.fillStyle=col;ctx.fillText(text,x,y);
}
function longLine(a,b,col,w,dash){
  const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,k=6/L;
  ctx.save();ctx.strokeStyle=col;ctx.lineWidth=w;ctx.setLineDash(dash);ctx.beginPath();
  ctx.moveTo(X(a[0]-dx*k),Y(a[1]-dy*k));ctx.lineTo(X(b[0]+dx*k),Y(b[1]+dy*k));ctx.stroke();ctx.restore();
}
function drawPin(p){
  const x=X(p[0]),y=Y(p[1]);ctx.save();
  ctx.shadowColor='#0006';ctx.shadowBlur=6;ctx.shadowOffsetY=3;
  ctx.fillStyle='#ffd23f';ctx.beginPath();ctx.arc(x,y,8,0,7);ctx.fill();
  ctx.shadowColor='transparent';ctx.fillStyle='#fff8';ctx.beginPath();ctx.arc(x-2.5,y-2.5,2.5,0,7);ctx.fill();
  ctx.strokeStyle='#1d1a10';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,8,0,7);ctx.stroke();ctx.restore();
}
function drawAngleBadge(ang){
  const x=W-46,y=H-52,r=24,dx=Math.cos(ang)*r*.8,dy=Math.sin(ang)*r*.8;
  ctx.save();ctx.fillStyle='#0b241bb3';ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
  ctx.strokeStyle='#ffd23f';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-dx,y-dy);ctx.lineTo(x+dx,y+dy);ctx.stroke();ctx.restore();
  ctx.save();ctx.font='12px "Zen Kaku Gothic New",sans-serif';ctx.fillStyle='#f4f1e8b3';ctx.textAlign='center';ctx.fillText('刃の向き',x,y-r-8);ctx.restore();
}
// title / menu background: floating paper characters
const AMB=(()=>{const r0=R;R=seeded(20261206);
  const spots=[[.12,.2,'heart'],[.88,.18,'star'],[.1,.78,'poly'],[.9,.8,'blob'],[.5,.9,'tri'],[.3,.5,'quad'],[.72,.52,'rect']];
  const out=spots.map(([x,y,k],i)=>{const p=MAKERS[k]();return{x,y,p:p.map(q=>[q[0]*1.1,q[1]*1.1]),col:PAPER[i%PAPER.length],ph:i*1.3,sz:i>4?.13:.16}});R=r0;return out})();
function drawAmbient(now){
  const sv=[CX,CY,S],m=Math.min(W,H);
  AMB.forEach((a,i)=>{
    const t=RM?0:now/1000;CX=a.x*W;CY=a.y*H+Math.sin(t*1.4+a.ph)*m*.015;S=m*a.sz;
    ctx.save();ctx.translate(CX,CY);ctx.rotate(Math.sin(t*.7+a.ph)*.12);ctx.translate(-CX,-CY);
    paper(a.p,a.col,0,0);face(a.p,'idle',now,i);ctx.restore();
  });
  [CX,CY,S]=sv;
}
function frame(now){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  const live=G&&!G.done&&G.shape;
  mat(live?gridAlpha():1);
  if(live&&G.mode==='time'){
    const left=G.tEnd-now,sec=Math.max(0,Math.ceil(left/1000));
    if(sec!==G.lastSec){G.lastSec=sec;updateHUD()}
    if(left<=0&&!cut&&!drag){finishMode();requestAnimationFrame(frame);return}
    ctx.fillStyle=left<10000?'#ff6b57':'#ffd23f';ctx.fillRect(0,0,W*Math.max(0,left)/TIME_MS,5);
  }
  if(live){
    ctx.save();
    if(cut&&!cut.ok&&!RM){const k=(now-cut.t)/320;if(k<1)ctx.translate(Math.sin(k*42)*9*(1-k),0)}
    const sh=G.shape;
    if(cut){
      // perfect cuts freeze for a beat before the pieces spring apart
      const hold=cut.perfect&&!RM?110:0,k=Math.max(0,Math.min(1,(now-cut.t-hold)/320)),e=1-(1-k)**3,sep=.07*e,[nx,ny]=cut.nrm;
      const mood=now-cut.t<hold+60?'focus':cut.perfect?'happy':cut.ok?'ok':'sad';
      cut.pieces.forEach(pc=>piece(pc,cut.color,pc.side*nx*sep,pc.side*ny*sep,RM?0:pc.rot*e,pc.side>0?1:.82,mood,now));
      ctx.save();ctx.globalAlpha=1-e*.7;longLine(cut.a,cut.b,'#fff',2,[8,6]);ctx.restore();
      if(cut.ghost&&now-cut.t>260){ctx.save();ctx.globalAlpha=Math.min(1,(now-cut.t-260)/250)*(cut.ok?.55:1);longLine(cut.ghost[0],cut.ghost[1],'#ffd23f',cut.ok?2:3,[3,5]);ctx.restore()}
      if(sh.pin)drawPin(sh.pin);
      const ca=cut.la,cb=cut.lb,fs=Math.max(16,Math.min(30,S*.11));
      label(cut.pa.toFixed(1)+'%',X(ca[0]+nx*sep*2),Y(ca[1]+ny*sep*2)+fs*1.1,fs,'#fff');
      label(cut.pb.toFixed(1)+'%',X(cb[0]-nx*sep*2),Y(cb[1]-ny*sep*2)+fs*1.1,fs,'#fff');
      const by=Math.min(H-46,CY+S*1.04),pop=RM?1:Math.min(1,.6+k*.6);
      label(cut.grade,W/2,by-Math.max(24,S*.11),Math.max(24,Math.min(46,S*.17))*pop,cut.ok?'#ffd23f':'#ff6b57');
      label(cut.sub+(!cut.ok?' ・ 黄色の線が50%ライン':''),W/2,by+4,Math.max(13,Math.min(18,S*.06)),'#f4f1e8');
      drawMeter(cut,by+30,k);
      if(cut.pts&&!RM){const t=(now-cut.t)/900;if(t<1){ctx.save();ctx.globalAlpha=1-t*t;label('+'+cut.pts,X(cut.mid[0]),Y(cut.mid[1])-20-t*60,Math.max(22,S*.1),'#ffd23f');ctx.restore()}}
      if(cut.record){
        const t=now-cut.t,s=RM?1:Math.min(1,.4+t/250);
        if(t<400&&!RM){ctx.fillStyle=`rgba(255,210,63,${.28*(1-t/400)})`;ctx.fillRect(0,0,W,H)}
        label('ベスト更新！',W/2,Math.max(64,CY-S*.95),Math.max(26,Math.min(48,S*.18))*s,'#ffd23f');
      }
      if(cut.perfect&&now-cut.t<280&&!RM){ctx.fillStyle=`rgba(255,255,255,${.3*(1-(now-cut.t)/280)})`;ctx.fillRect(0,0,W,H)}
      if(now-cut.t>(G.mode==='time'?(cut.ok?550:900):cut.ok?(cut.record?1600:950):1900)){ctx.restore();advance();requestAnimationFrame(frame);return}
    }else{
      const lp=livePoly(now);paper(lp,sh.color,0,0);face(lp,drag?'focus':'idle',now,G.results.length);
      if(sh.pin)drawPin(sh.pin);
      if(sh.cons==='angle')drawAngleBadge(sh.ang);
      if(G.mode==='stage'&&G.cfg.w===0&&G.cfg.s===0&&!G.results.length&&!starsOf(0,0)&&!drag)drawDemo(now,sh);
      // stage intro
      if(G.mode==='stage'&&G.idx===0&&!G.results.length){
        const t=now-sh.t0;if(t<1900){ctx.save();ctx.globalAlpha=Math.min(1,(1900-t)/400);
          label(`${label2(G.cfg)}  ${WORLDS[G.cfg.w].name}`,W/2,Math.min(H-46,CY+S*1.04)-Math.max(24,S*.11),Math.max(24,Math.min(42,S*.15)),'#f4f1e8');ctx.restore()}
      }
    }
    if(drag&&trail.length){
      ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
      for(let i=1;i<trail.length;i++){const w=i/trail.length;ctx.strokeStyle=`rgba(255,255,255,${.25+w*.75})`;ctx.lineWidth=1+w*4;
        ctx.beginPath();ctx.moveTo(X(trail[i-1][0]),Y(trail[i-1][1]));ctx.lineTo(X(trail[i][0]),Y(trail[i][1]));ctx.stroke()}
      ctx.restore();
      const ln=lineFromTrail();if(ln)longLine(ln[0],ln[1],sh.cons==='free'?'#ffd23f88':'#ffd23fcc',sh.cons==='free'?1.5:2,[4,6]);
    }
    if(msg&&now-msg.t<(msg.col?2400:1400))label(msg.text,W/2,H-34,15,msg.col||'#ff6b57');
    ctx.restore();
  }else{
    drawAmbient(now);
  }
  requestAnimationFrame(frame);
}
openTitle();checkAch();requestAnimationFrame(frame);
// installed app (PWA): offline support. Only over http(s); skipped in sandboxes that block it.
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
