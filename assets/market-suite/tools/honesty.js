/* Awdahir Line Honesty Lab — reproducible backtest vs buy-and-hold, with robustness checks and no headline "accuracy". */
(function(){
const IE=window.IE,{h}=IE.u,F=IE.fmt,E=IE.engine,ui=IE.ui;
const LENS=[100,150,200,250,300],BANDS=[0,.01,.02,.03,.05];

IE.register({
  id:'honesty',group:'markets',nav:'Awdahir Line Honesty Lab',navSub:'Backtest against buy and hold',kicker:'Markets · Backtest',
  title:'Awdahir Line Honesty Lab',question:'If someone had followed The Awdahir Line, would it have beaten holding, what would it have cost, and how fragile is that answer?',needsData:true,
  render(root){
    const D=IE.data;
    const assets=['SPY','QQQ','BTC'].filter(s=>D.has(s)&&D.get(s).c.length>=500);
    if(!assets.length){root.appendChild(ui.empty('Not enough history','The lab needs at least 500 daily bars for SPY, QQQ or BTC.'));return;}
    let asset=assets[0],win='all',cost=10,cash=0;
    const out=h('div',null);
    const bar=h('div',{class:'row',style:{marginBottom:'12px'}},
      ui.seg({label:'Asset',options:assets.map(s=>({value:s,label:s})),value:asset,onChange:v=>{asset=v;run();}}),
      ui.seg({label:'Test window',options:[{value:'all',label:'All history'},{value:'10',label:'Last 10y'},{value:'5',label:'Last 5y'}],value:win,onChange:v=>{win=v;run();}}),
      h('span',{class:'spacer'}),h('span',{id:'hl-badge'}));
    const assume=ui.card('Assumptions you control','The strategy is long while price is Above its 200-day line and in cash while it is Below, and a signal at one close is traded at the next close.',
      h('div',{class:'grid g2'},
        ui.slider({label:'Cost per switch (each side)',min:0,max:50,step:1,value:cost,format:v=>v+' bps',onInput:v=>{cost=v;runD();},help:'This covers spread, commission and slippage, and 10 bps is 0.10% of the position.'}),
        ui.slider({label:'Return on cash while out',min:0,max:6,step:.25,value:cash,format:v=>v.toFixed(2)+'% / yr',onInput:v=>{cash=v;runD();},help:'The default of 0% is cautious, and a higher rate flatters the strategy.'})));
    root.append(bar,assume,out);
    const runD=IE.u.debounce(()=>run(),120);

    function run(){
      out.innerHTML='';
      const full=D.get(asset),b=document.getElementById('hl-badge');if(b){b.innerHTML='';b.appendChild(ui.dataBadge([asset]));}
      const n0=full.c.length,keep=win==='all'?n0:Math.min(n0,Math.round((+win)*(asset==='BTC'?365:252)));
      const k=n0-keep,bars={dates:full.dates.slice(k),c:full.c.slice(k),h:(full.h||full.c).slice(k),l:(full.l||full.c).slice(k)};
      const A=E.awdahir(bars),bt=E.backtest(bars,A.state,{costBps:cost,cashRate:cash/100});
      if(!bt||bt.years<2){out.appendChild(ui.empty('Window too short','The test needs at least two years of data after the warm-up period.'));return;}
      if(bt.entries<8)out.appendChild(ui.callout({tone:'warn',title:'Small sample',text:`Only ${bt.entries} round trip${bt.entries===1?'':'s'} in ${bt.years.toFixed(1)} years, and with so few trades the numbers below say little about skill.`}));

      /* verdict (computed, neutral) */
      const dC=bt.cagr-bt.bhCagr,dD=bt.maxDd-bt.bhMaxDd;
      const verdict=`Over ${bt.years.toFixed(1)} years the 200-day line earned <b>${Math.abs(dC*100).toFixed(1)} percentage points a year ${dC>=0?'more':'less'}</b> than buy-and-hold, and its worst drawdown was <b>${Math.abs(dD*100).toFixed(0)} points ${dD>=0?'shallower':'deeper'}</b> (${F.pct(bt.maxDd,0)} against ${F.pct(bt.bhMaxDd,0)}), while it held the asset ${F.pct(bt.pctInMarket,0)} of the time.`;
      out.appendChild(ui.callout({tone:'info',title:'The result in plain words',html:verdict}));

      /* scorecard */
      const rows=[
        ['Compound annual growth (CAGR)',F.pct(bt.cagr,1),F.pct(bt.bhCagr,1)],
        ['Total return',F.pct(bt.total,0),F.pct(bt.bhTotal,0)],
        ['Maximum drawdown',F.pct(bt.maxDd,1),F.pct(bt.bhMaxDd,1)],
        ['Time invested',F.pct(bt.pctInMarket,0),'100%'],
        ['Round trips (entries)',String(bt.entries),'1'],
        ['State flips (all changes)',String(bt.stateChanges),'–'],
        ['Trades that made money',isFinite(bt.tradeWinRate)?F.pct(bt.tradeWinRate,0):'–','–'],
        ['Cost assumption',`${cost} bps per switch`,'none'],
        ['Cash return when out',`${cash.toFixed(2)}% / yr`,'–']];
      out.appendChild(ui.card('Scorecard','Same period, same data. I show no “accuracy” figure because a trend line has no single right or wrong answer.',
        ui.table({cols:[{key:'a',label:'Measure'},{key:'b',label:'Awdahir Line',r:true},{key:'c',label:'Buy & hold',r:true}],rows:rows.map(r=>({a:r[0],b:r[1],c:r[2]}))})));

      /* state time */
      out.appendChild(h('div',{class:'grid g2'},
        ui.card('Time in each state',null,stack(bt)),
        (()=>{const c=h('div',{class:'chart'});const card=ui.card('Average length of a state','Trading days (bars) per episode.',c);
          IE.charts.bars(c,{labels:['Above','Below'],series:[{name:'Avg bars',values:[bt.avgDays.up,bt.avgDays.down].map(v=>isFinite(v)?v:0),colors:['var(--good)','var(--bad)']}],height:130,horizontal:true,labelWidth:70,valueLabels:true,yFormat:v=>v.toFixed(0),aria:'Average state length'});return card;})()));

      /* curves */
      const c1=h('div',{class:'chart'}),c2=h('div',{class:'chart'});
      out.appendChild(ui.card('Growth of 1 unit','Log scale. Both start at 1.0 on the first tested day.',c1,ui.legend([{color:'brass',label:'Awdahir Line (long when Above, else cash)'},{color:'ink2',label:'Buy & hold'}])));
      out.appendChild(ui.card('Drawdowns','How far each was below its previous peak.',c2));
      IE.charts.line(c1,{x:bt.dates,xFormat:d=>F.ym(d),yScale:'log',height:320,yFormat:v=>v.toFixed(v<10?1:0)+'×',directLabels:true,aria:'Equity curves',
        series:[{name:'Awdahir Line',short:'Line',values:bt.equity,color:'brass',width:2.2,fmt:v=>v.toFixed(2)+'×'},{name:'Buy & hold',short:'Hold',values:bt.buyHold,color:'ink2',width:1.8,fmt:v=>v.toFixed(2)+'×'}]});
      IE.charts.line(c2,{x:bt.dates,xFormat:d=>F.ym(d),height:220,yMax:0,yFormat:v=>F.pct(v,0),aria:'Drawdowns',
        series:[{name:'Awdahir Line',values:bt.dd,color:'brass',area:true,width:1.8,fmt:v=>F.pct(v,1)},{name:'Buy & hold',values:bt.bhDd,color:'ink2',width:1.5,fmt:v=>F.pct(v,1)}]});

      /* robustness: neighbourhood */
      const grid=E.sensitivity(bars,LENS,BANDS,{costBps:cost,cashRate:cash/100});
      out.appendChild(ui.card('Check 1: nearby settings','If the result only works at one exact setting, it is probably luck, so each cell shows the strategy’s CAGR minus buy-and-hold CAGR (in percentage points) for a different line length and band. The outlined cell is the published 200-day, 2% setting.',heat(grid,'edge',v=>(v>=0?'+':'−')+Math.abs(v*100).toFixed(1)),
        h('p',{class:'faint',style:{fontSize:'12.5px',margin:'8px 0 0'}},`${grid.filter(g=>g.edge>0).length} of ${grid.length} nearby settings beat buy-and-hold on CAGR, and ${grid.filter(g=>g.maxDd>g.bhMaxDd).length} of ${grid.length} had a shallower worst drawdown.`)));
      out.appendChild(ui.card('Check 2: drawdown improvement','The strategy’s maximum drawdown minus the maximum drawdown of holding, in percentage points, where a positive number means shallower.',heat(grid,'ddSaved',v=>(v>=0?'+':'−')+Math.abs(v*100).toFixed(0))));

      /* robustness: halves */
      const mid=Math.floor(bt.equity.length/2),half=(a,b)=>{const e=bt.equity.slice(a,b),bh=bt.buyHold.slice(a,b),yrs=E.dayDiff(bt.dates[a],bt.dates[b-1])/365.25;
        const dd=arr=>{let m=-Infinity,w=0;arr.forEach(v=>{if(v>m)m=v;w=Math.min(w,v/m-1);});return w;};
        return{cagr:Math.pow(e[e.length-1]/e[0],1/yrs)-1,bh:Math.pow(bh[bh.length-1]/bh[0],1/yrs)-1,dd:dd(e),bhdd:dd(bh)};};
      const h1=half(0,mid),h2=half(mid,bt.equity.length);
      out.appendChild(ui.card('Check 3: first half against second half','A real edge should survive when you split the sample in two.',ui.table({
        cols:[{key:'p',label:'Period'},{key:'a',label:'Line CAGR',r:true},{key:'b',label:'Hold CAGR',r:true},{key:'c',label:'Line max DD',r:true},{key:'d',label:'Hold max DD',r:true}],
        rows:[{p:`${F.ym(bt.dates[0])} to ${F.ym(bt.dates[mid-1])}`,a:F.pct(h1.cagr,1),b:F.pct(h1.bh,1),c:F.pct(h1.dd,0),d:F.pct(h1.bhdd,0)},{p:`${F.ym(bt.dates[mid])} to ${F.ym(bt.dates[bt.dates.length-1])}`,a:F.pct(h2.cagr,1),b:F.pct(h2.bh,1),c:F.pct(h2.dd,0),d:F.pct(h2.bhdd,0)}]})));

      /* trades */
      const tr=bt.trades.map(t=>({entry:bars.dates[t.i0],exit:t.open?'open':bars.dates[t.i1],days:t.i1-t.i0,ret:t.ret}));
      out.appendChild(ui.card('Every trade','Every round trip is listed, the best and the worst included.',ui.table({maxHeight:300,
        cols:[{key:'entry',label:'Entered',fmt:F.date},{key:'exit',label:'Exited',fmt:v=>v==='open'?'Still open':F.date(v)},{key:'days',label:'Bars',r:true},{key:'ret',label:'Return',r:true,fmt:v=>h('span',{class:v>=0?'good':'bad'},F.pct(v,1,true))}],rows:tr,empty:'No completed trades'}),
        h('div',{class:'row',style:{marginTop:'10px'}},h('button',{class:'btn small',onclick:()=>IE.u.exportData('awdahir-line-trades.csv',IE.u.csv(tr.map(t=>({entered:t.entry,exited:t.exit,bars:t.days,return:+t.ret.toFixed(5)}))))},'Export trades (CSV)'),
          h('button',{class:'btn small',onclick:()=>IE.u.exportData('awdahir-line-equity.csv',IE.u.csv(bt.dates.map((d,i)=>({date:d,line:+bt.equity[i].toFixed(5),buy_and_hold:+bt.buyHold[i].toFixed(5),state:A.state[bt.idx[i]]||''}))))},'Export equity curve (CSV)'))));

      /* reproducibility */
      out.appendChild(ui.card('Reproduce this run','Everything needed to re-run these exact numbers.',h('pre',{class:'mono',style:{margin:0,whiteSpace:'pre-wrap',fontSize:'12.5px',color:'var(--ink2)'}},
`asset            ${asset}
data             dated market-data file · ${bars.dates.length} bars · ${bars.dates[0]} to ${bars.dates[bars.dates.length-1]}
line             ${E.AWD_DEFAULTS.len}-day simple moving average of the close
band             ${(E.AWD_DEFAULTS.band*100).toFixed(1)}% either side of the line
rule             long when state = Above, otherwise cash; trade at next close
costs            ${cost} bps per switch · cash ${cash.toFixed(2)}%/yr
engine           IE.engine.awdahir + IE.engine.backtest (assets/market-suite/engine.js)`)));

      out.appendChild(ui.method('What this backtest cannot tell you',`
        <ul><li><b>It is one path.</b> The test covers one stretch of history, often only a few market regimes, and a different century would give different answers.</li>
        <li><b>Costs are simplified.</b> The test charges a flat number of basis points per switch and leaves out real spreads, taxes, wash-sale or superficial-loss rules and market impact.</li>
        <li><b>No look-ahead, but design bias remains.</b> Signals are traded at the next close, yet the line length and band were picked by someone who had already seen how markets behave, and the grids above exist to show how much that matters.</li>
        <li><b>Long or cash only.</b> No shorting and no borrowing.</li>
        <li><b>Drawdown is not the only risk.</b> Missing a recovery costs money too.</li></ul>
        <p>Weigh your own judgment above any single number on this page.</p>`));
      out.appendChild(ui.disclaimer());
    }
    run();
  }
});
function stack(bt){
  const parts=[['Above',bt.pctUp,'var(--good)'],['Below',bt.pctDown,'var(--bad)']];
  return h('div',null,h('div',{style:{display:'flex',height:'22px',borderRadius:'7px',overflow:'hidden',gap:'2px'}},parts.map(p=>h('div',{title:p[0]+' '+IE.fmt.pct(p[1],0),style:{flex:String(Math.max(p[1],0.001)),background:p[2],opacity:.9}}))),
    h('div',{class:'legend',style:{marginTop:'10px'}},parts.map(p=>h('span',null,h('i',{style:{background:p[2]}}),p[0]+' '+IE.fmt.pct(p[1],0)))));
}
function heat(grid,key,fmt){
  const E_=IE.engine,vals=grid.map(g=>g[key]);const mx=Math.max(.01,...vals.map(Math.abs));
  const head=h('tr',null,h('th',{class:'r'},'Line length ↓ / band →'),...BANDS.map(b=>h('th',{class:'r'},(b*100).toFixed(0)+'%')));
  const rows=LENS.map(n=>h('tr',null,h('th',{class:'r'},n+' days'),...BANDS.map(b=>{
    const g=grid.find(x=>x.len===n&&Math.abs(x.band-b)<1e-9);if(!g)return h('td',null,'–');
    const v=g[key],a=Math.min(1,Math.abs(v)/mx)*55,pub=n===E_.AWD_DEFAULTS.len&&Math.abs(b-E_.AWD_DEFAULTS.band)<1e-9;
    return h('td',{class:'r',style:{background:`color-mix(in srgb, var(--${v>=0?'good':'bad'}) ${a}%, transparent)`,outline:pub?'2px solid var(--brass)':'none',outlineOffset:'-2px'},title:`${g.entries} round trips`},fmt(v));})));
  return h('div',{class:'scroll-x'},h('table',{class:'tbl'},h('thead',null,head),h('tbody',null,rows)));
}
})();
