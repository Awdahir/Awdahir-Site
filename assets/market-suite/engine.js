/* IE.engine: indicator math, trend toolkit, The Awdahir Line, backtest, Mood Meter math, snapshots.
 * Pure functions, no DOM. Bars = {dates:[], o:[], h:[], l:[], c:[]} (h/l/o optional; close-only series fall back to c).
 */
(function(){
const IE=window.IE=window.IE||{};const E=IE.engine={};
const fin=x=>typeof x==='number'&&isFinite(x);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const scale=(x,lo,hi)=>100*clamp((x-lo)/(hi-lo),0,1);
E.scale=scale;E.clamp=clamp;

/* ---------- basic indicators ---------- */
E.sma=function(a,n){const o=new Array(a.length).fill(NaN);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n;}return o;};
E.ema=function(a,n){const o=new Array(a.length).fill(NaN),k=2/(n+1);let prev=NaN;for(let i=0;i<a.length;i++){if(i===n-1){let s=0;for(let j=0;j<n;j++)s+=a[j];prev=s/n;o[i]=prev;}else if(i>=n){prev=a[i]*k+prev*(1-k);o[i]=prev;}}return o;};
E.highest=(a,i,n)=>{let m=-Infinity;for(let k=Math.max(0,i-n+1);k<=i;k++)if(a[k]>m)m=a[k];return m;};
E.lowest=(a,i,n)=>{let m=Infinity;for(let k=Math.max(0,i-n+1);k<=i;k++)if(a[k]<m)m=a[k];return m;};
E.trueRange=function(h,l,c){const tr=[h[0]-l[0]];for(let i=1;i<c.length;i++)tr.push(Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1])));return tr;};
E.wilder=function(x,n){const o=new Array(x.length).fill(NaN);if(x.length<n)return o;let s=0;for(let i=0;i<n;i++)s+=x[i];o[n-1]=s/n;for(let i=n;i<x.length;i++)o[i]=(o[i-1]*(n-1)+x[i])/n;return o;};
E.atr=(h,l,c,n=14)=>E.wilder(E.trueRange(h,l,c),n);
E.adx=function(h,l,c,n=14){
  const len=c.length,tr=E.trueRange(h,l,c),pdm=[0],mdm=[0];
  for(let i=1;i<len;i++){const up=h[i]-h[i-1],dn=l[i-1]-l[i];pdm.push(up>dn&&up>0?up:0);mdm.push(dn>up&&dn>0?dn:0);}
  const sm=x=>{const o=new Array(len).fill(NaN);if(len<=n)return o;let s=0;for(let i=1;i<=n;i++)s+=x[i];o[n]=s;for(let i=n+1;i<len;i++)o[i]=o[i-1]-o[i-1]/n+x[i];return o;};
  const st=sm(tr),sp=sm(pdm),sn=sm(mdm);
  const pdi=new Array(len).fill(NaN),mdi=new Array(len).fill(NaN),dx=new Array(len).fill(NaN),adx=new Array(len).fill(NaN);
  for(let i=n;i<len;i++){pdi[i]=st[i]?100*sp[i]/st[i]:0;mdi[i]=st[i]?100*sn[i]/st[i]:0;const d=pdi[i]+mdi[i];dx[i]=d?100*Math.abs(pdi[i]-mdi[i])/d:0;}
  if(len>=2*n){let s=0;for(let i=n;i<2*n;i++)s+=dx[i];adx[2*n-1]=s/n;for(let i=2*n;i<len;i++)adx[i]=(adx[i-1]*(n-1)+dx[i])/n;}
  return{adx,pdi,mdi};
};
/* Kaufman efficiency ratio: net move / total path over n bars (1 = straight line, 0 = pure churn) */
E.efficiency=function(c,n){const o=new Array(c.length).fill(NaN),d=[0];for(let i=1;i<c.length;i++)d.push(Math.abs(c[i]-c[i-1]));let s=0;for(let i=1;i<c.length;i++){s+=d[i];if(i>n)s-=d[i-n];if(i>=n)o[i]=s>0?Math.abs(c[i]-c[i-n])/s:0;}return o;};
E.realizedVol=function(c,i,n=21){if(i<n)return NaN;const r=[];for(let k=i-n+1;k<=i;k++)r.push(Math.log(c[k]/c[k-1]));const m=r.reduce((a,b)=>a+b,0)/n;return Math.sqrt(r.reduce((a,b)=>a+(b-m)*(b-m),0)/(n-1))*Math.sqrt(252);};
const hl=b=>({h:b.h||b.c,l:b.l||b.c});
const dayDiff=(a,b)=>{const pa=a.split('-').map(Number),pb=b.split('-').map(Number);return(Date.UTC(pb[0],pb[1]-1,pb[2])-Date.UTC(pa[0],pa[1]-1,pa[2]))/864e5;};
E.dayDiff=dayDiff;
E.idxOnOrBefore=function(dates,target){let lo=0,hi=dates.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if(dates[m]<=target){r=m;lo=m+1;}else hi=m-1;}return r;};
E.addDays=function(ds,k){const p=ds.split('-').map(Number);const d=new Date(Date.UTC(p[0],p[1]-1,p[2]+k));return d.toISOString().slice(0,10);};

/* ---------- Trend & Invalidation toolkit (SMA structure, momentum, channel, ATR/Chandelier) ---------- */
E.TREND_DEFAULTS={lb:252,skip:21,atrN:14,mult:3,ch:22,don:55};
function trendPrep(b,p){
  const c=b.c,{h,l}=hl(b),n=c.length;const T={c,h,l,dates:b.dates,n};
  T.s20=E.sma(c,20);T.s50=E.sma(c,50);T.s200=E.sma(c,200);
  T.atr=E.atr(h,l,c,p.atrN);const a=E.adx(h,l,c,14);T.adx=a.adx;T.pdi=a.pdi;T.mdi=a.mdi;
  T.stop=c.map((_,i)=>(i>=p.ch-1&&fin(T.atr[i]))?E.highest(h,i,p.ch)-p.mult*T.atr[i]:NaN);
  T.dhi=c.map((_,i)=>i>=p.don?E.highest(h,i-1,p.don):NaN);
  T.dlo=c.map((_,i)=>i>=p.don?E.lowest(l,i-1,p.don):NaN);
  return T;
}
const pct=(x,d=1)=>(x>=0?'+':'−')+Math.abs(x*100).toFixed(d)+'%';
function votesAt(T,i,p){
  const c=T.c[i];const mom=i>=p.lb?T.c[i-p.skip]/T.c[i-p.lb]-1:NaN;
  const mid=(fin(T.dhi[i])&&fin(T.dlo[i]))?(T.dhi[i]+T.dlo[i])/2:NaN;
  return[
    {k:'long',name:'Long-term trend',rule:'Close vs 200-day average',bull:fin(T.s200[i])?c>T.s200[i]:null,read:fin(T.s200[i])?pct(c/T.s200[i]-1)+' vs 200d':'n/a'},
    {k:'struct',name:'Trend structure',rule:'50-day vs 200-day average',bull:fin(T.s200[i])?T.s50[i]>T.s200[i]:null,read:fin(T.s200[i])?'50d is '+pct(T.s50[i]/T.s200[i]-1)+' vs 200d':'n/a'},
    {k:'mid',name:'Medium-term alignment',rule:'20-day vs 50-day average',bull:fin(T.s50[i])?T.s20[i]>T.s50[i]:null,read:fin(T.s50[i])?'20d is '+pct(T.s20[i]/T.s50[i]-1)+' vs 50d':'n/a'},
    {k:'mom',name:'Momentum',rule:`${p.lb}-day return, skipping latest ${p.skip}`,bull:fin(mom)?mom>0:null,read:fin(mom)?pct(mom):'not enough history'},
    {k:'chan',name:'Channel position',rule:`Close vs midpoint of prior ${p.don}-day range`,bull:fin(mid)?c>mid:null,read:fin(mid)?pct(c/mid-1)+' vs midpoint':'n/a'}
  ];
}
function stateAt(T,i,p){
  if(!fin(T.s200[i]))return null;
  const v=votesAt(T,i,p),av=v.filter(x=>x.bull!==null),n=av.length;if(n<3)return null;
  const bull=av.filter(x=>x.bull).length,c=T.c[i];let st='mixed';
  if(bull/n>=.8&&c>T.s200[i])st='aligned';else if(bull/n<=.2||(c<T.s200[i]&&T.s50[i]<T.s200[i]))st='broken';
  return{state:st,bull,n,votes:v};
}
function ladderAt(T,p,i){
  const c=T.c[i],atr=T.atr[i];
  const mk=(id,name,tier,lvl)=>({id,name,tier,lvl,dist:lvl/c-1,atrs:(lvl-c)/atr,breached:c<lvl});
  return[mk('chand',`Chandelier level (${p.ch}-day high − ${p.mult}×ATR)`,'Weakening',T.stop[i]),mk('s50','50-day average','Weakening',T.s50[i]),
    mk('don',`${p.don}-day channel low`,'Invalidating',T.dlo[i]),mk('s200','200-day average','Invalidating',T.s200[i])].filter(r=>fin(r.lvl)).sort((a,b)=>b.lvl-a.lvl);
}
E.trendAnalyze=function(bars,params){
  const p=Object.assign({},E.TREND_DEFAULTS,params||{}),T=trendPrep(bars,p),n=T.n,last=n-1;
  const states=new Array(n).fill(null);for(let i=0;i<n;i++){const s=stateAt(T,i,p);states[i]=s?s.state:null;}
  const cur=stateAt(T,last,p);if(!cur)return{T,p,states,cur:null};
  let flips=0;for(let i=Math.max(1,last-62);i<=last;i++)if(states[i]&&states[i-1]&&states[i]!==states[i-1])flips++;
  return{T,p,states,cur,ladder:ladderAt(T,p,last),flips,atr:T.atr[last],atrPct:T.atr[last]/T.c[last],adx:T.adx[last],pdi:T.pdi[last],mdi:T.mdi[last],
    stateAt:i=>stateAt(T,i,p),ladderAt:i=>ladderAt(T,p,i)};
};

/* ---------- The Awdahir Line: a 200-day trend line with a confirmation band ----------
 * line = simple moving average of the close over `len` days (default 200).
 * State flips to UP only when the close finishes above line*(1+band) and to DOWN only when it finishes below line*(1-band).
 * Between the two it keeps its previous state (hysteresis), so small wiggles around the line do not trade.
 * The 200-day length and the 2% band are round, conventional numbers, not values tuned on this data.
 * Output keeps the older shape (lines, dirs, votes, state, agree, k) so snapshots and the Honesty Lab keep working. Original implementation. */
E.AWD_DEFAULTS={len:200,band:0.02,atrN:14};
E.awdahir=function(bars,params){
  const p=Object.assign({},E.AWD_DEFAULTS,params||{}),c=bars.c,{h,l}=hl(bars),n=c.length;
  const atr=E.atr(h,l,c,p.atrN),L=E.sma(c,p.len),dir=new Array(n).fill(0),state=new Array(n).fill(null),S=new Array(n).fill(NaN),agree=new Array(n).fill(NaN);
  let d=0;const start=p.len-1;
  for(let i=start;i<n;i++){
    if(d===0)d=c[i]>=L[i]?1:-1;   /* first reading: side of the line */
    else if(c[i]>L[i]*(1+p.band))d=1;else if(c[i]<L[i]*(1-p.band))d=-1;
    dir[i]=d;state[i]=d>0?'up':'down';S[i]=d;agree[i]=1;
  }
  return{p,c,dates:bars.dates,lines:[L],dirs:[dir],votes:[dir],ers:[new Array(n).fill(NaN)],atr,S,state,agree,start,need:1,k:1};
};
/* snapshot of the line at index i */
E.awdahirAt=function(A,i){
  i=i===undefined?A.c.length-1:i;const st=A.state[i];if(!st)return null;
  let j=i;while(j>0&&A.state[j-1]===st)j--;
  const L=A.lines[0][i],upLevel=L*(1+A.p.band),downLevel=L*(1-A.p.band);
  const votes=[{scale:A.p.len,vote:A.votes[0][i],dir:A.dirs[0][i],er:NaN,line:L,upLevel,downLevel}];
  return{i,date:A.dates[i],state:st,S:A.S[i],votes,agree:1,agreeN:1,confidence:'Single line',since:A.dates[j],daysInState:i-j,close:A.c[i],atr:A.atr[i],
    line:L,upLevel,downLevel,distToLine:A.c[i]/L-1};
};
/* price at which the CURRENT state would end (holds the line fixed; the line itself drifts a little each day). Returns {level, dist} or null. */
E.awdahirExitLevel=function(A,i){
  i=i===undefined?A.c.length-1:i;const snap=E.awdahirAt(A,i);if(!snap)return null;
  const lv=snap.state==='up'?snap.downLevel:snap.upLevel;return{level:lv,dist:lv/snap.close-1};
};

/* ---------- backtest: long when state==='up', otherwise cash. Signal known at close t is traded for day t+1 (no look-ahead). ---------- */
E.backtest=function(bars,state,opts){
  const o=Object.assign({costBps:10,cashRate:0},opts||{}),c=bars.c,dates=bars.dates,n=c.length;
  let s0=state.findIndex(x=>x!==null);if(s0<0)return null;
  const eq=[1],bh=[1],pos=[0],idx=[s0];let e=1,b=1,prev=0,entries=0,exits=0;const trades=[];let open=null;
  for(let i=s0+1;i<n;i++){
    /* A close-t signal executes at close t+1 and can earn only the following interval. */
    const signalIndex=i-2,want=signalIndex>=s0&&state[signalIndex]==='up'?1:0,r=c[i]/c[i-1]-1,dt=dayDiff(dates[i-1],dates[i])/365.25;
    if(want!==prev){
      const executionIndex=i-1;
      if(want){open={i0:executionIndex,e0:e};e*=1-o.costBps/1e4;entries++;}
      else{e*=1-o.costBps/1e4;exits++;if(open){trades.push({i0:open.i0,i1:executionIndex,ret:e/open.e0-1});open=null;}}
    }
    e*=want?1+r:Math.pow(1+o.cashRate,dt);b*=1+r;prev=want;
    eq.push(e);bh.push(b);pos.push(want);idx.push(i);
  }
  if(open)trades.push({i0:open.i0,i1:n-1,ret:e/open.e0-1,open:true});
  const yrs=dayDiff(dates[idx[0]],dates[idx[idx.length-1]])/365.25;
  const dd=a=>{let m=-Infinity,w=0;return a.map(v=>{if(v>m)m=v;const d=v/m-1;if(d<w)w=d;return d;});};
  const ddS=dd(eq),ddB=dd(bh);
  const cagr=Math.pow(eq[eq.length-1],1/yrs)-1,bhCagr=Math.pow(bh[bh.length-1],1/yrs)-1;
  const st=state.slice(s0),cnt={up:0,down:0,none:0};st.forEach(x=>{if(x)cnt[x]++;});
  let changes=0;const episodes={up:[],down:[],none:[]};let run=1;
  for(let i=1;i<st.length;i++){if(st[i]!==st[i-1]){changes++;episodes[st[i-1]].push(run);run=1;}else run++;}
  if(st.length)episodes[st[st.length-1]].push(run);
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN;
  const wins=trades.filter(t=>t.ret>0).length;
  return{dates:idx.map(i=>dates[i]),idx,equity:eq,buyHold:bh,position:pos,dd:ddS,bhDd:ddB,years:yrs,
    cagr,bhCagr,maxDd:Math.min(...ddS),bhMaxDd:Math.min(...ddB),total:eq[eq.length-1]-1,bhTotal:bh[bh.length-1]-1,
    stateChanges:changes,entries,exits,trades,tradeWinRate:trades.length?wins/trades.length:NaN,
    pctUp:cnt.up/st.length,pctDown:cnt.down/st.length,pctNone:cnt.none/st.length,pctInMarket:pos.reduce((a,x)=>a+x,0)/pos.length,
    avgDays:{up:avg(episodes.up),down:avg(episodes.down),none:avg(episodes.none)},episodes,costBps:o.costBps};
};
/* parameter-neighbourhood grid: how fragile are the results to the line length and the band? */
E.sensitivity=function(bars,lens,bands,opts){
  const out=[];for(const len of lens)for(const band of bands){
    const A=E.awdahir(bars,{len,band}),bt=E.backtest(bars,A.state,opts);if(!bt)continue;
    out.push({len,band,cagr:bt.cagr,bhCagr:bt.bhCagr,maxDd:bt.maxDd,bhMaxDd:bt.bhMaxDd,entries:bt.entries,edge:bt.cagr-bt.bhCagr,ddSaved:bt.maxDd-bt.bhMaxDd});}
  return out;
};

/* ---------- Mood Meter ---------- */
const PILLARS=E.PILLARS=[
  {key:'trend',  label:'Equity trend',        group:'Regime',            w:25, syms:['SPY'],         what:'SPY (2/3) and QQQ (1/3): price against the 200-day average, and the 50-day against the 200-day'},
  {key:'breadth',label:'Breadth',             group:'Regime',            w:10, syms:['RSP','SPY'],   what:'Equal-weight against cap-weight stocks (RSP/SPY), compared with the ratio’s 100-day average'},
  {key:'momentum',label:'Momentum',           group:'Regime',            w:10, syms:['SPY'],         what:'SPY 63-day and 126-day returns'},
  {key:'credit', label:'Credit appetite',     group:'Regime',            w:15, syms:['HYG','IEF'],   what:'The HYG/IEF ratio, measured from its 100-day average and its 6-month high'},
  {key:'vol',    label:'Volatility and fear', group:'Stress & risk appetite',w:20, syms:['VIX'],         what:'The VIX level and the VIX/VIX3M ratio, with SPY’s 21-day realized volatility as the fallback'},
  {key:'btc',    label:'Crypto risk appetite',group:'Stress & risk appetite',w:10, syms:['BTC'],         what:'BTC price against its 200-day average'},
];
/* Mr. Market personas (Benjamin Graham's allegory: a moody business partner who quotes a price every day) */
E.MOODS=[
  {min:80,name:'Manic',tone:'warn',text:'Mr. Market is euphoric: trend and risk appetite are strong, measured fear is low, and he may be quoting rich prices, so this is a time to stay disciplined.'},
  {min:60,name:'Cheerful',tone:'good',text:'Mr. Market is in good spirits and conditions support taking risk, though the optimism is already in the price.'},
  {min:40,name:'Even-tempered',tone:'info',text:'Mr. Market is undecided and the signals are mixed, so the context matters more than any single reading.'},
  {min:20,name:'Gloomy',tone:'warn',text:'Mr. Market is downcast: the trend and credit are weak or volatility is high, and the market is pricing that risk in.'},
  {min:-1,name:'Despondent',tone:'bad',text:'Mr. Market is despondent and stress dominates: he may be quoting cheap prices, but conditions are hostile and prices can keep falling.'}
];
E.moodBand=s=>E.MOODS.find(b=>s>=b.min);
/* forward-fill a series onto base dates (max gap in calendar days) */
function alignTo(base,ser,maxGap){
  const out=new Array(base.length).fill(NaN);let j=0,last=-1;
  for(let i=0;i<base.length;i++){while(j<ser.dates.length&&ser.dates[j]<=base[i]){last=j;j++;}
    if(last>=0&&dayDiff(ser.dates[last],base[i])<=maxGap)out[i]=ser.c[last];}
  return out;
}
E.mood={
  build(){
    const D=IE.data;if(!D.has('SPY'))return null;
    const base=D.get('SPY').dates,P={dates:base,n:base.length,arr:{},fresh:{}};
    for(const s of['SPY','QQQ','BTC','VIX','VIX3M','HYG','IEF','RSP']){if(D.has(s)){P.arr[s]=alignTo(base,D.get(s),7);P.fresh[s]=D.freshness(s);}}
    const a=P.arr;
    ['SPY','QQQ','BTC'].forEach(s=>{if(a[s]){P[s]={c:a[s],s50:E.sma(a[s],50),s200:E.sma(a[s],200)};}});
    if(a.RSP&&a.SPY){P.rs=a.RSP.map((x,i)=>x/a.SPY[i]);P.rs100=E.sma(P.rs,100);}
    if(a.HYG&&a.IEF){P.cr=a.HYG.map((x,i)=>x/a.IEF[i]);P.cr100=E.sma(P.cr,100);}
    return P;
  },
  part(S,i){if(!S||!fin(S.s200[i])||!fin(S.c[i]))return null;const d=S.c[i]/S.s200[i]-1,st=S.s50[i]/S.s200[i]-1;return{score:.7*scale(d,-.10,.10)+.3*scale(st,-.05,.05),d};},
  pillar(key,P,i){
    const a=P.arr;
    if(key==='trend'){const x=E.mood.part(P.SPY,i);if(!x)return null;const y=E.mood.part(P.QQQ,i);return{score:y?(2*x.score+y.score)/3:x.score,raw:`SPY ${pct(x.d)} vs 200d`+(y?`, QQQ ${pct(y.d)}`:'')};}
    if(key==='breadth'){if(!P.rs||!fin(P.rs100[i]))return null;const d=P.rs[i]/P.rs100[i]-1;return{score:scale(d,-.03,.03),raw:`RSP/SPY ${pct(d)} vs 100d`};}
    if(key==='momentum'){if(!P.SPY||i<126)return null;const c=P.SPY.c,r63=c[i]/c[i-63]-1,r126=c[i]/c[i-126]-1;if(!fin(r63)||!fin(r126))return null;return{score:(scale(r63,-.10,.10)+scale(r126,-.15,.15))/2,raw:`63d ${pct(r63)}, 126d ${pct(r126)}`};}
    if(key==='credit'){if(!P.cr||!fin(P.cr100[i])||i<126)return null;const d=P.cr[i]/P.cr100[i]-1,dd=P.cr[i]/E.highest(P.cr,i,126)-1;return{score:.5*scale(d,-.04,.02)+.5*scale(dd,-.06,0),raw:`${pct(d)} vs 100d, ${pct(dd)} from 6m high`};}
    if(key==='vol'){
      if(a.VIX&&fin(a.VIX[i])){const v=a.VIX[i],lvl=100-scale(v,12,35);if(a.VIX3M&&fin(a.VIX3M[i])){const r=v/a.VIX3M[i];return{score:.6*lvl+.4*(100-scale(r,.85,1.10)),raw:`VIX ${v.toFixed(1)}, VIX/VIX3M ${r.toFixed(2)}`};}return{score:lvl,raw:`VIX ${v.toFixed(1)}`};}
      if(a.SPY){const rv=E.realizedVol(a.SPY,i,21);if(!fin(rv))return null;return{score:100-scale(rv,.08,.35),raw:`SPY realized vol ${(rv*100).toFixed(0)}% (VIX unavailable)`};}return null;}
    if(key==='btc'){const S=P.BTC;if(!S||!fin(S.s200[i]))return null;const d=S.c[i]/S.s200[i]-1;return{score:scale(d,-.30,.30),raw:`BTC ${pct(d)} vs 200d`};}
    return null;
  },
  /* score at index i. Weights W {key:number}. If i is the last bar, stale inputs are excluded and flagged; stale SPY suppresses the meter. */
  at(P,i,W,opt){
    if(!P||i<200)return null;opt=opt||{};const isLast=i===P.n-1;const lim=IE.config.staleBusinessDays;
    const rows=[];let tw=0,acc=0;
    for(const p of PILLARS){
      let r=E.mood.pillar(p.key,P,i);const w=W[p.key]||0;let stale=false,asOf=null;
      const fr=p.syms.map(s=>P.fresh[s]).filter(Boolean);
      if(fr.length){asOf=fr.map(x=>x.lastDate).sort()[0];stale=isLast&&fr.some(x=>x.bdaysOld>lim);}
      if(p.key==='vol'&&!P.arr.VIX&&P.fresh.SPY){asOf=P.fresh.SPY.lastDate;stale=isLast&&P.fresh.SPY.bdaysOld>lim;}
      if(p.key==='trend'&&P.fresh.QQQ&&!stale&&isLast&&P.fresh.QQQ.bdaysOld>lim){/* QQQ stale: keep SPY-only */}
      const used=!!r&&w>0&&!stale;
      rows.push({...p,res:r,rawW:w,stale,asOf,used});if(used){tw+=w;acc+=w*r.score;}
    }
    const spyStale=isLast&&P.fresh.SPY&&P.fresh.SPY.bdaysOld>lim;
    if(tw===0||spyStale)return{suppressed:true,reason:spyStale?'The SPY price data is more than '+lim+' business days old, so the meter shows no reading instead of a stale one.':'None of the signals has data.',rows,date:P.dates[i]};
    rows.forEach(r=>{r.eff=r.used?r.rawW/tw*100:0;});
    const out={suppressed:false,score:acc/tw,rows,date:P.dates[i],groups:{},flags:[]};
    for(const g of['Regime','Stress & risk appetite']){let gw=0,ga=0;rows.forEach(r=>{if(r.group===g&&r.used){gw+=r.rawW;ga+=r.rawW*r.res.score;}});out.groups[g]=gw?ga/gw:null;}
    const sc=k=>{const r=rows.find(x=>x.key===k);return r&&r.used?r.res.score:null;};
    const t=sc('trend'),b=sc('breadth'),c=sc('credit'),v=sc('vol');
    if(t!==null&&t>=65&&b!==null&&b<=35)out.flags.push('Narrow leadership: the trend is strong and breadth is weak.');
    if(t!==null&&t>=65&&c!==null&&c<=35)out.flags.push('Credit divergence: equities are strong while credit appetite is weak.');
    if(t!==null&&t<=35&&v!==null&&v>=65)out.flags.push('Calm but falling: the trend is weak while volatility stays low.');
    const used=rows.filter(r=>r.used).map(r=>r.res.score);
    if(used.length>=3){const m=used.reduce((x,y)=>x+y,0)/used.length;const sd=Math.sqrt(used.reduce((x,y)=>x+(y-m)*(y-m),0)/used.length);if(sd>=28)out.flags.push('Signals disagree: the inputs are far apart, so read the headline score with care.');}
    const stale=rows.filter(r=>r.stale&&r.rawW>0);if(stale.length)out.flags.push('Excluded for stale data: '+stale.map(r=>r.label).join(', ')+'.');
    out.coverage=`${rows.filter(r=>r.used).length} of ${rows.filter(r=>r.rawW>0).length}`;
    return out;
  }
};
/* the original five-factor formula, kept for side-by-side comparison */
E.mood.original=function(P,i){
  if(i<200||!P.SPY||!P.QQQ||!P.BTC)return null;
  const binary=S=>fin(S.s200[i])?(S.c[i]>S.s200[i]?100:0):NaN;
  const rv=E.realizedVol(P.SPY.c,i,20),r63=P.SPY.c[i]/P.SPY.c[i-63]-1;
  const v=.25*binary(P.SPY)+.20*binary(P.QQQ)+.15*binary(P.BTC)+.20*scale(r63,-.20,.20)+.20*(100-scale(rv,.10,.40));
  return fin(v)?v:null;
};

/* ---------- snapshots for the Weekly Focus Memo ---------- */
/* snapshot(sym) -> {sym, asOf, close, freshness, trend:{state,bull,n,votes,ladder,atr,atrPct,adx,flips}, awdahir:{...awdahirAt, exit:{level,dist}|null}} or null */
E.snapshot=function(sym){
  const bars=IE.data.get(sym);if(!bars||!bars.c||bars.c.length<260)return null;
  const T=E.trendAnalyze(bars),A=E.awdahir(bars),i=bars.c.length-1;
  if(!T.cur)return null;
  return{sym,asOf:bars.dates[i],close:bars.c[i],freshness:IE.data.freshness(sym),
    trend:{state:T.cur.state,bull:T.cur.bull,n:T.cur.n,votes:T.cur.votes,ladder:T.ladder,atr:T.atr,atrPct:T.atrPct,adx:T.adx,flips:T.flips},
    awdahir:Object.assign({},E.awdahirAt(A,i),{exit:E.awdahirExitLevel(A,i)})};
};
/* weeklyChange(sym) -> what changed over ~7 calendar days: {sym, asOf, prevDate, close, prevClose, ret, trendNow, trendPrev, trendChanged, awdNow, awdPrev, awdChanged,
 *   levels:[{name,lvl,dist,breached,breachedPrev}], notes:[string]} or null */
E.weeklyChange=function(sym){
  const bars=IE.data.get(sym);if(!bars||!bars.c||bars.c.length<270)return null;
  const T=E.trendAnalyze(bars),A=E.awdahir(bars),n=bars.c.length,i=n-1;if(!T.cur)return null;
  const j=E.idxOnOrBefore(bars.dates,E.addDays(bars.dates[i],-7));if(j<200)return null;
  const tNow=T.states[i],tPrev=T.states[j],aNow=A.state[i],aPrev=A.state[j];
  const lvNow=T.ladderAt(i),lvPrev=T.ladderAt(j);
  const levels=lvNow.map(l=>{const p=lvPrev.find(x=>x.id===l.id);return{id:l.id,name:l.name,lvl:l.lvl,dist:l.dist,breached:l.breached,breachedPrev:p?p.breached:null};});
  const ret=bars.c[i]/bars.c[j]-1;const notes=[];
  const nm={aligned:'Aligned',mixed:'Mixed',broken:'Broken',up:'Above the line',down:'Below the line',none:'No trend'};
  notes.push(`${sym} ${ret>=0?'rose':'fell'} ${Math.abs(ret*100).toFixed(1)}% over the week to ${bars.dates[i]}.`);
  if(tNow!==tPrev)notes.push(`Trend toolkit state changed from ${nm[tPrev]} to ${nm[tNow]}.`);else notes.push(`Trend toolkit state is unchanged: ${nm[tNow]}.`);
  if(aNow!==aPrev)notes.push(`The Awdahir Line changed from ${nm[aPrev]} to ${nm[aNow]}.`);else notes.push(`The Awdahir Line is unchanged: ${nm[aNow]}.`);
  levels.forEach(l=>{if(l.breachedPrev!==null&&l.breached!==l.breachedPrev)notes.push(`Price ${l.breached?'closed below':'reclaimed'} the ${l.name.toLowerCase()}.`);});
  return{sym,asOf:bars.dates[i],prevDate:bars.dates[j],close:bars.c[i],prevClose:bars.c[j],ret,trendNow:tNow,trendPrev:tPrev,trendChanged:tNow!==tPrev,awdNow:aNow,awdPrev:aPrev,awdChanged:aNow!==aPrev,levels,notes};
};
})();
