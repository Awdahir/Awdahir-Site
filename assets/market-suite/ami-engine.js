/* AMI engine: the three-state trend ribbon behind Awdahir Market Intelligence.
 * Fourteen exponential moving averages of the daily close, lengths 32, 34 ... 58. Pure functions, no DOM.
 *   +1 Up            every average sits above the next slower one
 *   -1 Down          every average sits below the next slower one
 *    0 Inconclusive  anything else, and the first 57 bars (warm-up)
 * `trend` is the last Up or Down reading: Inconclusive holds the previous one.
 * EMA seed and alpha follow Pine's ta.ema: first value, 2/(n+1). Causal: bar t uses closes up to t only.
 * The lengths are round, fixed numbers. Nothing is optimised on market data. Original implementation. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&typeof window!=='undefined'){root.AMI=api;if(root.IE)root.IE.ami=api;}
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const DEFAULTS={fast:32,slow:58,step:2};
  const label=s=>s>0?'up':s<0?'down':'inconclusive';

  function lengths(o){
    const p=Object.assign({},DEFAULTS,o||{}),out=[];
    for(let n=p.fast;n<=p.slow;n+=p.step)out.push(n);
    if(out[out.length-1]!==p.slow)out.push(p.slow);
    return out;
  }
  function ema(x,len){
    const n=x.length,a=2/(len+1),out=new Array(n);
    if(!n)return out;
    out[0]=x[0];
    for(let i=1;i<n;i++)out[i]=a*x[i]+(1-a)*out[i-1];
    return out;
  }
  /* close: daily closes, oldest first. Returns {lengths, fast, slow, state, trend, warm}. */
  function ribbon(close,opts){
    const p=Object.assign({},DEFAULTS,opts||{}),L=lengths(p),n=close.length,E=L.map(len=>ema(close,len));
    const state=new Array(n).fill(0),trend=new Array(n).fill(0),warm=p.slow-1;
    let last=0;
    for(let i=0;i<n;i++){
      let up=true,dn=true;
      for(let k=0;k<E.length-1&&(up||dn);k++){
        if(!(E[k][i]>E[k+1][i]))up=false;
        if(!(E[k][i]<E[k+1][i]))dn=false;
      }
      state[i]=i<warm?0:up?1:dn?-1:0;
      if(state[i]!==0)last=state[i];
      trend[i]=last;
    }
    return{lengths:L,fast:E[0],slow:E[E.length-1],state,trend,warm};
  }
  /* Every change of the visible state after warm-up: [{i,date,from,to,close,prevBars}]. */
  function changes(r,dates,close){
    const out=[];let start=r.warm;
    for(let i=r.warm+1;i<r.state.length;i++){
      if(r.state[i]!==r.state[i-1]){
        out.push({i,date:dates[i],from:r.state[i-1],to:r.state[i],close:close[i],prevBars:i-start});
        start=i;
      }
    }
    return out;
  }
  /* The reading at bar i (default: the last bar). */
  function current(r,dates,i){
    i=i===undefined?r.state.length-1:i;
    const s=r.state[i];let j=i;while(j>r.warm&&r.state[j-1]===s)j--;
    const t=r.trend[i];let k=i;while(k>0&&r.trend[k-1]===t)k--;
    return{i,date:dates[i],state:s,since:dates[j],bars:i-j+1,trend:t,trendSince:t?dates[k]:null,trendBars:t?i-k+1:0,
      gap:r.slow[i]?r.fast[i]/r.slow[i]-1:NaN,fast:r.fast[i],slow:r.slow[i]};
  }
  /* States for IE.engine.backtest: 'up' = hold, 'down' = cash, null before warm-up.
     mode 'state' holds only while the visible state is Up; mode 'trend' holds the last confirmed trend. */
  function tradeStates(r,mode){
    const src=mode==='trend'?r.trend:r.state;
    return src.map((s,i)=>i<r.warm?null:s>0?'up':'down');
  }
  return{DEFAULTS,lengths,ema,ribbon,changes,current,tradeStates,label};
});
