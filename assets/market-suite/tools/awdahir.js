/* The 200D MA: a 200-day trend line with a confirmation band. Long above, cash below; the record against buy and hold sits beside it. */
(function(){
const IE=window.IE,{h}=IE.u,F=IE.fmt,E=IE.engine,ui=IE.ui;
const STATE={up:{label:'Above the line',icon:'▲',tone:'good',color:'good',text:'Price closed above the 200-day line and its band, so the trend rule says hold.'},
  down:{label:'Below the line',icon:'▼',tone:'bad',color:'bad',text:'Price closed below the 200-day line and its band, so the trend rule says to sit in cash.'}};
const PUB={len:200,band:0.02};
const BH_WORD=(a,b)=>a>=b?'more':'less';

IE.register({
  id:'ma200',group:'markets',nav:'The 200D MA',navSub:'200-day trend line with its record',kicker:'Markets · Trend',
  title:'The 200D MA',question:'Is price above or below its 200-day line, and how has following that rule compared with holding?',needsData:true,
  render(root){
    const D=IE.data;
    const assets=['SPY','QQQ','BTC'].filter(s=>D.has(s)&&D.get(s).c.length>=400);
    if(!assets.length){root.appendChild(ui.empty('No price history available','The 200D MA needs at least 400 daily bars for SPY, QQQ or BTC.'));return;}
    let asset=assets[0],range=756,len=PUB.len,band=PUB.band;
    const top=h('div',{class:'row',style:{marginBottom:'14px'}});
    const out=h('div',null);
    const assetSeg=ui.seg({label:'Asset',options:assets.map(s=>({value:s,label:s})),value:asset,onChange:v=>{asset=v;paint();}});
    const rangeSeg=ui.seg({label:'Chart range',options:[{value:252,label:'1Y'},{value:756,label:'3Y'},{value:1512,label:'6Y'},{value:99999,label:'All'}],value:range,onChange:v=>{range=v;paint();}});
    top.append(assetSeg,rangeSeg,h('span',{class:'spacer'}),h('span',{id:'awd-badge'}));
    root.append(top,out);
    const sLen=ui.slider({label:'Line length (days)',min:50,max:300,step:10,value:len,format:v=>String(v),onInput:v=>{len=v;paintDebounced();},help:'A shorter line reacts faster and trades more, and a longer line is slower and steadier.'});
    const sBand=ui.slider({label:'Confirmation band',min:0,max:5,step:.5,value:band*100,format:v=>v.toFixed(1)+'%',onInput:v=>{band=v/100;paintDebounced();},help:'Price must close this far beyond the line to flip the state, so a wider band means fewer false flips.'});
    const ex=h('details',{class:'method'},h('summary',null,'Change the settings'),h('div',{class:'mb'},
      h('p',null,'The published line is the 200-day average with a 2% band, and both numbers are round conventions that were never tuned on this data. Change them to see how fragile the result is, then reset.'),
      h('div',{class:'grid g2'},sLen,sBand),
      h('button',{class:'btn small',onclick:()=>{len=PUB.len;band=PUB.band;sLen.set(len);sBand.set(band*100);paint();}},'Reset to published settings')));
    root.appendChild(ex);

    function paint(){
      const bars=D.get(asset);const A=E.awdahir(bars,{len,band});const n=bars.c.length,i=n-1;
      const snap=E.awdahirAt(A,i);out.innerHTML='';
      const fr=D.freshness(asset),stale=fr&&fr.level==='stale';
      const badge=document.getElementById('awd-badge');if(badge){badge.innerHTML='';badge.appendChild(ui.dataBadge([asset]));}
      if(!snap){out.appendChild(ui.empty('Not enough history','Needs at least '+(len+5)+' bars.'));return;}
      const st=STATE[snap.state],custom=len!==PUB.len||band!==PUB.band;
      const bt=E.backtest({dates:bars.dates,c:bars.c,h:bars.h||bars.c,l:bars.l||bars.c},A.state,{costBps:10,cashRate:0});
      if(stale)out.appendChild(ui.callout({tone:'bad',title:'Data is stale',text:'The latest '+asset+' bar is more than '+IE.config.staleBusinessDays+' business days old, so the reading is hidden.'}));
      if(custom)out.appendChild(ui.callout({tone:'info',title:'Custom settings',text:'You changed the published settings, so this is an experiment and no longer the 200D MA as published.'}));

      /* state, with the numbers behind it */
      const exit=E.awdahirExitLevel(A,i),flips=countChanges(A,252);
      out.appendChild(ui.card(null,null,h('div',{class:'lab faint',style:{fontSize:'11.5px',letterSpacing:'.1em',textTransform:'uppercase'}},asset+' · current state'),
        stale?h('div',{class:'big mono',style:{fontSize:'38px'}},'—'):h('div',{style:{font:'600 clamp(34px,5vw,54px)/1.05 var(--serif)',letterSpacing:'-.02em'},class:st.tone},st.icon+' '+st.label),
        stale?null:h('p',{class:'muted',style:{margin:'8px 0 12px'}},st.text),
        stale?null:h('div',{class:'row'},ui.badge(F.pct(snap.distToLine,1,true)+' from the '+len+'-day line','info'),
          h('span',{class:'faint',style:{fontSize:'12.5px'}},`Since ${F.date(snap.since)} · ${snap.daysInState} bar${snap.daysInState===1?'':'s'} in state`)),
        stale?null:h('div',{class:'ma-facts'},
          ui.stat({label:len+'-day line',value:F.price(snap.line),sub:'Band: '+F.price(snap.downLevel)+' to '+F.price(snap.upLevel)}),
          ui.stat({label:'Would flip at',value:'about '+F.price(exit.level),sub:'A close '+(snap.state==='up'?'below':'above')+' that level, '+F.pct(exit.dist,1,true)+' from the last close'}),
          ui.stat({label:'State changes, last year',value:String(flips),sub:flips>=4?'Choppy: expect false flips':'Calm for a trend line'}))));

      if(bt&&bt.years>=2){
        const dC=bt.cagr-bt.bhCagr,dD=bt.maxDd-bt.bhMaxDd;
        const win=dC>=0;
        out.appendChild(ui.callout({tone:win?'good':'info',title:'The record on this data',
          html:`Holding ${asset} only while the line reads Above, over ${bt.years.toFixed(1)} years with 10 bps of cost on each switch, earned <b>${F.pct(bt.cagr,1)} a year against ${F.pct(bt.bhCagr,1)}</b> for buy and hold (${Math.abs(dC*100).toFixed(1)} points ${BH_WORD(bt.cagr,bt.bhCagr)}), and its worst drawdown was <b>${F.pct(bt.maxDd,0)} against ${F.pct(bt.bhMaxDd,0)}</b> (${Math.abs(dD*100).toFixed(0)} points ${dD>=0?'shallower':'deeper'}). It was invested ${F.pct(bt.pctInMarket,0)} of the time. ${win?'On this asset the line beat holding on both return and drawdown.':'The line gave up some return in exchange for a shallower drawdown, which is what a trend filter usually does.'} <a href="#honesty">Open the 200D MA Honesty Lab</a> for every trade and the checks on nearby settings.`}));
      }

      /* charts: price with its line, and growth of 1 beside it */
      const charts=h('div',{class:'ma-charts'});out.appendChild(charts);
      const from=Math.max(A.start,n-Math.min(range,n-A.start)),x=bars.dates.slice(from);
      const sl=a=>a.slice(from);
      const up=A.lines[0].map(v=>v*(1+band)),dn=A.lines[0].map(v=>v*(1-band));
      const regions=[];let s0=0;for(let k=1;k<=x.length;k++){if(k===x.length||A.state[from+k]!==A.state[from+s0]){const stt=A.state[from+s0];if(stt==='up'||stt==='down')regions.push({x0:s0,x1:k-1,color:STATE[stt].color,opacity:.1});s0=k;}}
      const cc=h('div',{class:'chart'});
      charts.appendChild(ui.card('Price and the '+len+'-day line','Green shading is Above, red is Below. The thin lines mark the band.',cc,
        ui.legend([{color:'ink2',label:asset+' close'},{color:'brass',label:len+'-day line'},{color:'ink3',label:'Band'}])));
      IE.charts.line(cc,{x,xFormat:d=>F.ym(d),regions,height:300,yScale:asset==='BTC'?'log':'linear',yFormat:v=>asset==='BTC'?'$'+F.compact(v):F.price(v),directLabels:true,aria:asset+' with its trend line',
        series:[{name:asset,values:sl(bars.c),color:'ink2',width:1.8,fmt:F.price},{name:len+'D',values:sl(A.lines[0]),color:'brass',width:2.2,fmt:F.price},{name:'Upper',values:sl(up),color:'ink3',width:1,fmt:F.price},{name:'Lower',values:sl(dn),color:'ink3',width:1,fmt:F.price}],
        tip:k=>{const g=from+k,stt=A.state[g];return `<b>${F.date(x[k])}</b><br>Close: <b>${F.price(bars.c[g])}</b><br>${len}-day line: ${F.price(A.lines[0][g])}<br>State: <b class="${stt?STATE[stt].tone:''}">${stt?STATE[stt].icon+' '+STATE[stt].label:'n/a'}</b>`;}});

      /* growth of 1 */
      if(bt&&bt.years>=2){
        const gc=h('div',{class:'chart'});
        charts.appendChild(ui.card('Growth of 1 unit','Both lines start on the same date, on a log scale. The rule trades at the next close.',gc,
          ui.legend([{color:'brass',label:'200D MA'},{color:'ink2',label:'Buy & hold'}])));
        IE.charts.line(gc,{x:bt.dates,xFormat:d=>F.ym(d),yScale:'log',height:300,yFormat:v=>v.toFixed(v<10?1:0)+'×',directLabels:true,aria:'Growth of one unit, the line against buy and hold',
          series:[{name:'200D MA',short:'Line',values:bt.equity,color:'brass',width:2.2,fmt:v=>v.toFixed(2)+'×'},{name:'Buy & hold',short:'Hold',values:bt.buyHold,color:'ink2',width:1.8,fmt:v=>v.toFixed(2)+'×'}]});
      }

      ex.open=ex.open||custom;
    }
    const paintDebounced=IE.u.debounce(paint,120);
    paint();
  }
});
function countChanges(A,k){const n=A.state.length;let c=0;for(let i=Math.max(A.start+1,n-k);i<n;i++)if(A.state[i]&&A.state[i-1]&&A.state[i]!==A.state[i-1])c++;return c;}
})();
