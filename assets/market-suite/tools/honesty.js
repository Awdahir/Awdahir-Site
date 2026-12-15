/* The 200D MA Honesty Lab — reproducible backtest vs buy-and-hold, with robustness checks and no headline "accuracy". */
(function(){
const IE=window.IE,{h}=IE.u,F=IE.fmt,E=IE.engine,ui=IE.ui;
const LENS=[100,150,200,250,300],BANDS=[0,.01,.02,.03,.05];

IE.register({
  id:'honesty',group:'markets',nav:'The 200D MA Honesty Lab',navSub:'Backtest against buy and hold',kicker:'Markets · Backtest',
  title:'The 200D MA Honesty Lab',question:'If someone had followed the 200D MA rule, would it have beaten holding, what would it have cost, and how fragile is that answer?',needsData:true,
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
    const assume=ui.card('Assumptions you control',null,
      h('div',{class:'grid g2'},
        ui.slider({label:'Cost per switch (each side)',min:0,max:50,step:1,value:cost,format:v=>v+' bps',onInput:v=>{cost=v;runD();},help:'Spread, commission and slippage. 10 bps is 0.10% of the position.'}),
        ui.slider({label:'Return on cash while out',min:0,max:6,step:.25,value:cash,format:v=>v.toFixed(2)+'% / yr',onInput:v=>{cash=v;runD();},help:'0% is the cautious default. A higher rate flatters the rule.'})));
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
      const verdict=`Over ${bt.years.toFixed(1)} years the 200-day line earned <b>${Math.abs(dC*100).toFixed(1)} percentage points a year ${dC>=0?'more':'less'}</b> than buy-and-hold, and its worst fall from a peak was <b>${Math.abs(dD*100).toFixed(0)} points ${dD>=0?'shallower':'deeper'}</b> (${F.pct(bt.maxDd,0)} against ${F.pct(bt.bhMaxDd,0)}). It held the asset ${F.pct(bt.pctInMarket,0)} of the time.`;
      out.appendChild(ui.callout({tone:'info',title:'The result in plain words',html:verdict}));

      /* scorecard beside the growth chart */
      const rows=[
        ['Compound annual growth',F.pct(bt.cagr,1),F.pct(bt.bhCagr,1)],
        ['Total return',F.pct(bt.total,0),F.pct(bt.bhTotal,0)],
        ['Worst fall from a peak',F.pct(bt.maxDd,1),F.pct(bt.bhMaxDd,1)],
        ['Time invested',F.pct(bt.pctInMarket,0),'100%'],
        ['Round trips (in and out)',String(bt.entries),'1'],
        ['Trades that made money',isFinite(bt.tradeWinRate)?F.pct(bt.tradeWinRate,0):'–','–']];
      const tr=bt.trades.map(t=>({entry:bars.dates[t.i0],exit:t.open?'open':bars.dates[t.i1],days:t.i1-t.i0,ret:t.ret}));
      const c1=h('div',{class:'chart'});
      out.appendChild(h('div',{class:'hl-pair'},
        ui.card('Scorecard',null,
          ui.table({cols:[{key:'a',label:'Measure'},{key:'b',label:'200D MA',r:true},{key:'c',label:'Buy & hold',r:true}],rows:rows.map(r=>({a:r[0],b:r[1],c:r[2]}))}),
          h('div',{class:'row',style:{marginTop:'10px'}},h('button',{class:'btn small',onclick:()=>IE.u.exportData('200d-ma-trades.csv',IE.u.csv(tr.map(t=>({entered:t.entry,exited:t.exit,bars:t.days,return:+t.ret.toFixed(5)}))))},'Download every trade (CSV)'))),
        ui.card('Growth of 1 unit','Both start at 1.0 on the first tested day, on a log scale.',c1,ui.legend([{color:'brass',label:'200D MA (long when Above, else cash)'},{color:'ink2',label:'Buy & hold'}]))));
      IE.charts.line(c1,{x:bt.dates,xFormat:d=>F.ym(d),yScale:'log',height:300,yFormat:v=>v.toFixed(v<10?1:0)+'×',directLabels:true,aria:'Equity curves',
        series:[{name:'200D MA',short:'Line',values:bt.equity,color:'brass',width:2.2,fmt:v=>v.toFixed(2)+'×'},{name:'Buy & hold',short:'Hold',values:bt.buyHold,color:'ink2',width:1.8,fmt:v=>v.toFixed(2)+'×'}]});

      /* does it survive nearby settings? one plain sentence instead of a grid */
      const grid=E.sensitivity(bars,LENS,BANDS,{costBps:cost,cashRate:cash/100});
      const beat=grid.filter(g=>g.edge>0).length,shallow=grid.filter(g=>g.maxDd>g.bhMaxDd).length,tot=grid.length;
      const g=beat/tot,d=shallow/tot;
      const mood=g>=.8?'good':(g<=.2&&d>=.8)?'info':'warn';
      const meaning=g>=.8?'Most nearby settings beat holding on growth, so the result does not hang on one lucky choice.'
        :(g<=.2&&d>=.8)?'Nearly every nearby setting gave up some growth for a shallower worst fall. That is a steady trade, not luck.'
        :g<=.2?'Few nearby settings beat holding on growth or on the worst fall, so do not lean on the headline result.'
        :'The answer moves with the setting, so lean on the range and not on the headline number.';
      out.appendChild(ui.callout({tone:mood,title:'Does it hold up on nearby settings?',html:`I re-ran the rule on ${tot} nearby combinations of line length (${LENS[0]} to ${LENS[LENS.length-1]} days) and band (${(BANDS[0]*100).toFixed(0)}% to ${(BANDS[BANDS.length-1]*100).toFixed(0)}%). <b>${beat} of ${tot}</b> beat buy and hold on yearly growth, and <b>${shallow} of ${tot}</b> had a shallower worst fall. ${meaning}`}));
    }
    run();
  }
});
})();
