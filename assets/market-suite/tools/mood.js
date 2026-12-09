/* Mr. Market Mood Meter — transparent 0-100 regime score with visible components, dated inputs and stale-data suppression. Context, not instructions. */
(function(){
const IE=window.IE,{h}=IE.u,F=IE.fmt,E=IE.engine,ui=IE.ui;
const ZC={Despondent:'var(--bad)',Gloomy:'var(--s2)','Even-tempered':'var(--info)',Cheerful:'var(--good)',Manic:'var(--s7)'};
const NS='http://www.w3.org/2000/svg';
function arc(r,s0,s1){const p=s=>{const t=(180-s*1.8)*Math.PI/180;return[150+r*Math.cos(t),150-r*Math.sin(t)];};const a=p(s0),b=p(s1);return `M${a[0].toFixed(2)} ${a[1].toFixed(2)}A${r} ${r} 0 0 1 ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;}
function gauge(){
  const zones=[[0,20,'Despondent'],[20,40,'Gloomy'],[40,60,'Even-tempered'],[60,80,'Cheerful'],[80,100,'Manic']];
  let s=`<svg viewBox="0 0 300 178" role="img" aria-label="Mood gauge" style="max-width:420px;display:block;margin:0 auto">`;
  zones.forEach(z=>{s+=`<path d="${arc(118,z[0]+.6,z[1]-.6)}" fill="none" stroke="${ZC[z[2]]}" stroke-width="20" opacity=".85"/>`;});
  [0,20,40,60,80,100].forEach(v=>{const t=(180-v*1.8)*Math.PI/180;s+=`<text x="${(150+138*Math.cos(t)).toFixed(1)}" y="${(152-138*Math.sin(t)).toFixed(1)}" font-size="10" text-anchor="middle" style="fill:var(--ink3)" font-family="var(--mono)">${v}</text>`;});
  s+=`<g class="needle" style="transform-origin:150px 150px;transition:transform .7s cubic-bezier(.2,.8,.2,1);transform:rotate(-90deg)"><path d="M146 150L150 58L154 150Z" style="fill:var(--ink)"/></g><circle cx="150" cy="150" r="9" style="fill:var(--ink)"/><circle cx="150" cy="150" r="3.5" style="fill:var(--surface)"/>`;
  return s+'</svg>';
}

IE.register({
  id:'mood',group:'markets',nav:'Mr. Market Mood Meter',navSub:'Mood score from 0 to 100',kicker:'Markets · Mood',
  title:'Mr. Market Mood Meter',question:'What do market prices say about the mood right now, which inputs are driving it, and how do the separate sentiment gauges fit beside it?',needsData:true,
  render(root){
    const D=IE.data,P=E.mood.build();
    if(!P||P.n<260){root.appendChild(ui.empty('Not enough market history','The meter needs about a year of SPY history (260 daily bars) to work out its trend inputs.'));return;}
    const W={};E.PILLARS.forEach(p=>W[p.key]=p.w);
    const n=P.n,last=n-1;
    const els={};
    root.appendChild(h('div',{class:'row',style:{marginBottom:'12px'}},ui.dataBadge(['SPY','VIX','HYG','BTC'].filter(D.has)),h('span',{class:'faint',style:{fontSize:'12.5px'}},'This is background for your decisions and never a buy or sell instruction.')));
    const supBox=h('div');root.appendChild(supBox);

    /* hero */
    els.gauge=h('div',{html:gauge()});els.score=h('div',{style:{font:'600 52px/1 var(--serif)',letterSpacing:'-.03em',textAlign:'center',marginTop:'-6px'}},'–');
    els.mood=h('div',{style:{textAlign:'center',font:'600 20px var(--serif)',marginTop:'4px'}});
    els.text=h('p',{class:'muted',style:{textAlign:'center',margin:'6px auto 0',maxWidth:'44ch',fontSize:'14px'}});
    els.chg=h('div',{class:'faint',style:{textAlign:'center',fontSize:'12.5px',marginTop:'8px'}});
    els.groups=h('div',{style:{marginTop:'16px'}});els.flags=h('div',null);
    const hero=ui.card(null,null,els.gauge,els.score,els.mood,els.text,els.chg,els.groups,els.flags);

    /* components table (built once so sliders keep focus) */
    const tb=h('tbody');els.rows={};
    E.PILLARS.forEach(p=>{
      const sp=h('span',{class:'spark'}),sc=h('div',{class:'num',style:{fontWeight:600}},'–'),tr=h('div',{class:'track'},h('i',{style:{width:'0%'}})),raw=h('div',{class:'pd',style:{fontSize:'12.5px'}}),dt=h('div',{class:'faint',style:{fontSize:'11.5px'}}),st=h('div',{style:{fontSize:'11.5px'}});
      const sl=h('input',{type:'range',min:0,max:40,step:1,value:W[p.key],'aria-label':'Weight for '+p.label});const ew=h('div',{class:'faint',style:{fontSize:'11.5px',textAlign:'right'}});
      sl.addEventListener('input',()=>{W[p.key]=+sl.value;update();});
      tb.appendChild(h('tr',null,h('td',null,h('div',{style:{fontWeight:600}},p.label),h('div',{class:'faint',style:{fontSize:'11.5px'}},p.what)),h('td',null,raw,dt,st),h('td',{style:{minWidth:'96px'}},sc,tr),h('td',null,sp),h('td',{style:{minWidth:'120px'}},sl,ew)));
      els.rows[p.key]={sc,bar:tr.firstChild,raw,dt,st,ew,sp};
    });
    const table=h('div',{class:'scroll-x'},h('table',{class:'tbl'},h('thead',null,h('tr',null,['Signal','Reading and data date','Score (0 to 100)','12-month trend','Weight'].map(t=>h('th',null,t)))),tb));
    const comp=ui.card('What is driving it','A higher score means a stronger trend, less fear and more optimism. Each input has its own date, and you can drag a weight to test the meter.',table,
      h('div',{class:'row',style:{marginTop:'10px'}},h('button',{class:'btn small',onclick:()=>{E.PILLARS.forEach(p=>{W[p.key]=p.w;els.rows[p.key].ew.previousSibling.value=p.w;});update();}},'Reset to published weights'),
        h('button',{class:'btn small',onclick:exportCsv},'Export readings (CSV)')));
    root.appendChild(h('div',{class:'grid g-main'},hero,h('div',null,els.barsCard=ui.card('Component scores','The percentage in each label is that input’s effective weight.',els.barsHost=h('div',{class:'chart'})))));
    root.appendChild(comp);
    els.histHost=h('div',{class:'chart'});els.cmp=h('p',{style:{marginTop:'10px'}});
    root.appendChild(ui.card('The meter over the last 12 months',null,els.histHost,ui.legend([{color:'brass',label:'Six-input price regime'},{color:'ink2',label:'Original five-factor formula',dash:true}]),els.cmp));

    const sentiment=D.has('SENT')?D.get('SENT'):null;
    const sentimentDate=sentiment?sentiment.dates[sentiment.dates.length-1]:null;
    const sentimentValue=sentiment?sentiment.c[sentiment.c.length-1]:null;
    const alternativePanel=ui.card('Alternative.me Crypto Fear & Greed','Crypto sentiment from a separate source, never averaged into the headline',
      sentiment?h('div',null,h('div',{style:{font:'600 42px/1 var(--serif)',margin:'4px 0 8px'}},F.num(sentimentValue,0)+' / 100'),ui.dataBadge(['SENT'])):ui.badge('Data unavailable','warn'),
      h('p',{class:'muted'},sentiment?'A daily crypto-sentiment reading from a separate source. It does not change the six price-based inputs behind Mr. Market.':'When this series is unavailable, no value is estimated or filled in.'),
      h('a',{href:'https://alternative.me/crypto/fear-and-greed-index/',target:'_blank',rel:'noopener noreferrer',style:{fontSize:'12.5px'}},'Crypto Fear & Greed Index by alternative.me ↗'));
    alternativePanel.style.gridColumn='1/-1';
    /* Outside sentiment cards: CoinMarketCap (crypto) and SentiSense (stocks). Read from data/sentiment.json, written by the update-sentiment workflow. */
    const cmcBody=h('div',null,ui.badge('Loading…','info'));
    const ssBody=h('div',null,ui.badge('Loading…','info'));
    const cmcCard=ui.card('CoinMarketCap Crypto Fear & Greed','Crypto sentiment from a separate source, never averaged into the headline',cmcBody);
    const ssCard=ui.card('SentiSense · SPY news and social sentiment','Stock sentiment from a separate source, never averaged into the headline',ssBody);
    root.appendChild(h('section',{class:'sentiment-connections','aria-labelledby':'sentiment-title'},
      h('div',{class:'sentiment-heading'},h('p',{class:'kicker'},'Kept apart from the headline score'),h('h3',{id:'sentiment-title'},'Stock and crypto sentiment'),h('p',null,'Each provider is shown under its own name with its own observation date. None of them is averaged into the score, and a missing reading is left blank instead of estimated.')),
      h('div',{class:'grid g2'},alternativePanel,cmcCard,ssCard)));
    const fillCard=(body,o)=>{
      body.innerHTML='';
      const day=o&&o.observation_utc?new Date(o.observation_utc):null,ok=day&&!isNaN(day);
      const age=ok?(Date.now()-day.getTime())/864e5:null;
      if(!o||!o.connected||!isFinite(Number(o.score))){body.append(ui.badge('Not connected right now','warn'),h('p',{class:'muted'},'No reading is shown until the provider returns one.'));return;}
      body.append(h('div',{style:{font:'600 42px/1 var(--serif)',margin:'4px 0 8px'}},F.num(Number(o.score),0)+(o.scale100?' / 100':'')));
      if(o.label||o.classification)body.append(ui.badge(o.label||o.classification,'info'));
      body.append(h('p',{class:'faint',style:{fontSize:'12.5px',margin:'8px 0 0'}},(ok?'As of '+day.toISOString().slice(0,10)+' UTC':'Date unavailable')+(age!==null&&age>3?' · stale, older than three days':'')));
    };
    fetch('data/sentiment.json',{cache:'no-cache'}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{
      const c=d.crypto&&d.crypto.coinmarketcap,t=d.stocks&&d.stocks.sentisense_spy;
      fillCard(cmcBody,c?Object.assign({scale100:true},c):null);
      fillCard(ssBody,t);
      cmcCard.append(h('a',{href:'https://coinmarketcap.com/charts/fear-and-greed-index/',target:'_blank',rel:'noopener noreferrer',style:{fontSize:'12.5px'}},'CMC Crypto Fear and Greed Index ↗'));
      ssCard.append(h('a',{href:'https://sentisense.ai',target:'_blank',rel:'noopener noreferrer',style:{fontSize:'12.5px'}},'Data by SentiSense ↗'));
    }).catch(()=>{fillCard(cmcBody,null);fillCard(ssBody,null);});

    root.appendChild(ui.method('Method: how the score is built',`
      <p><b>Six price-based inputs, two groups.</b> <i>Regime</i> holds equity trend (25 raw points), breadth (10), momentum (10) and credit appetite (15), and <i>Stress &amp; risk appetite</i> holds volatility (20) and crypto risk appetite (10). The 90 raw points are scaled to a headline from 0 to 100, and each input becomes a score from 0 to 100 on a fixed linear scale. For example, SPY 10% below its 200-day average scores 0 and 10% above scores 100. The headline is the weighted average of the inputs that have fresh data.</p>
      <p><b>Mr. Market.</b> He comes from Benjamin Graham, who described an imaginary business partner who quotes you a price every day and swings between euphoria and despair. The five moods are labels for 20-point bands of the score. A high score means trend, credit, risk appetite and calm are strong, so optimism may already be in the price. A low score means stress dominates, so pessimism may already be in the price.</p>
      <p><b>Sentiment stays separate.</b> Alternative.me, CoinMarketCap and SentiSense never feed into this score. Each panel is its own dated series, refreshed about every six hours, and it stays empty when its provider returns nothing.</p>
      <p><b>Old data is left out.</b> An input more than ${IE.config.staleBusinessDays} business days old is excluded and flagged, and if SPY itself is that old the whole meter is hidden. A missing input is dropped and the remaining weights are rescaled.</p>
      <p><b>What changed from the original five.</b> The original formula used the 200-day trends of SPY, QQQ and BTC plus 63-day momentum and realized volatility, so about 80% of its weight was on directional trend or momentum. QQQ now sits inside the equity trend, volatility now uses the VIX and its term structure, and breadth and credit are new. Outside sentiment is not blended into the headline.</p>
      <p><b>Limits.</b> The weights were set by reasoning and never fitted to history, and the thresholds are conventions. The meter describes conditions today. It does not predict returns, and it is not advice.</p>`));
    root.appendChild(ui.disclaimer());

    function exportCsv(){
      const r=E.mood.at(P,last,W);if(!r)return;
      IE.u.exportData('mood-meter-readings.csv',IE.u.csv(r.rows.map(x=>({signal:x.label,group:x.group,reading:x.res?x.res.raw:'',score:x.res?+x.res.score.toFixed(1):'',weight_set:x.rawW,weight_effective:x.used?+x.eff.toFixed(1):0,data_as_of:x.asOf||'',status:x.used?'used':x.stale?'excluded: stale':x.res?'weight 0':'no data'}))));
    }
    const needle=()=>els.gauge.querySelector('.needle');
    function update(){
      const r=E.mood.at(P,last,W);supBox.innerHTML='';
      /* per-row dated inputs always shown */
      if(r)r.rows.forEach(x=>{const e=els.rows[x.key];
        e.sc.textContent=x.res?x.res.score.toFixed(0):'–';e.bar.style.width=(x.res?x.res.score:0)+'%';
        e.raw.textContent=x.res?x.res.raw:'No data connected';e.dt.textContent=x.asOf?'Data as of '+F.date(x.asOf):'';
        e.st.innerHTML=x.stale?'<b class="bad">✕ Excluded: stale</b>':x.used?'<span class="good">✓ In use</span>':x.res&&x.rawW===0?'<span class="faint">Weight set to 0</span>':'<span class="warn">⚠ Not available</span>';
        e.ew.textContent=x.used?x.eff.toFixed(0)+'% effective':'–';
        const spark=[];for(let i=Math.max(200,last-251);i<=last;i+=3){const q=E.mood.pillar(x.key,P,i);spark.push(q?q.score:NaN);}IE.charts.spark(e.sp,{values:spark,color:'brass',width:96,height:28});});
      if(!r||r.suppressed){
        needle().style.transform='rotate(-90deg)';els.score.textContent='—';els.mood.textContent='No reading shown';els.mood.style.color='var(--bad)';els.text.textContent=r?r.reason:'';els.chg.textContent='';els.groups.innerHTML='';els.flags.innerHTML='';
        supBox.appendChild(ui.callout({tone:'bad',title:'No headline reading',text:r?r.reason:'Not enough data.'}));
        els.barsHost.innerHTML='';els.histHost.innerHTML='';els.cmp.textContent='';return;
      }
      const band=E.moodBand(r.score);
      needle().style.transform=`rotate(${-90+1.8*r.score}deg)`;
      els.score.textContent=Math.round(r.score);els.mood.textContent='Mr. Market is '+band.name.toLowerCase();els.mood.style.color=ZC[band.name];els.text.textContent=band.text;
      const prev=E.mood.at(P,last-5,W);els.chg.textContent=(prev&&!prev.suppressed?`${r.score-prev.score>=0?'+':'−'}${Math.abs(r.score-prev.score).toFixed(0)} vs 5 trading days ago · `:'')+`${r.coverage} signals · data through ${F.date(r.date)}`;
      els.groups.innerHTML='';Object.entries(r.groups).forEach(([g,v])=>{if(v===null)return;els.groups.appendChild(h('div',{style:{marginBottom:'10px'}},h('div',{style:{display:'flex',justifyContent:'space-between',fontSize:'13px',marginBottom:'3px'}},h('span',null,g),h('b',{class:'num'},v.toFixed(0))),h('div',{class:'track'},h('i',{style:{width:v+'%'}}))));});
      els.flags.innerHTML='';r.flags.forEach(f=>els.flags.appendChild(ui.callout({tone:/Excluded|disagree/.test(f)?'warn':'info',text:f})));
      /* component bars */
      const used=r.rows.filter(x=>x.res);
      IE.charts.bars(els.barsHost,{horizontal:true,labelWidth:150,height:Math.max(200,used.length*34+30),min:0,max:100,valueLabels:true,yFormat:v=>v.toFixed(0),aria:'Component scores',
        labels:used.map(x=>x.label+(x.used?` (${x.eff.toFixed(0)}%)`:x.stale?' (stale)':' (off)')),
        series:[{name:'Score',values:used.map(x=>x.res.score),colors:used.map(x=>x.used?'var(--s1)':'var(--ink3)')}],
        tip:(i)=>`<b>${used[i].label}</b><br>${used[i].res.raw}<br>Score <b>${used[i].res.score.toFixed(0)}</b>${used[i].asOf?'<br>As of '+F.date(used[i].asOf):''}`});
      drawHist();
    }
    function drawHist(){
      const L=Math.min(252,n-200),from=n-L,x=P.dates.slice(from),reb=[],org=[];
      for(let i=from;i<n;i++){const r=E.mood.at(P,i,W);reb.push(r&&!r.suppressed?r.score:NaN);const o=E.mood.original(P,i);org.push(o===null?NaN:o);}
      const hasO=org.some(Number.isFinite);
      IE.charts.line(els.histHost,{x,xFormat:d=>F.ym(d),yMin:0,yMax:100,height:280,directLabels:true,aria:'Mood meter history',
        bands:[{from:0,to:20,color:'bad',opacity:.08,label:'Despondent'},{from:20,to:40,color:'s2',opacity:.07,label:'Gloomy'},{from:40,to:60,color:'info',opacity:.06,label:'Even'},{from:60,to:80,color:'good',opacity:.07,label:'Cheerful'},{from:80,to:100,color:'s7',opacity:.08,label:'Manic'}],
        series:[{name:'Rebuilt meter',short:'Rebuilt',values:reb,color:'brass',width:2.4,fmt:v=>v.toFixed(0)}].concat(hasO?[{name:'Original formula',short:'Original',values:org,color:'ink2',width:1.6,dash:'5 4',fmt:v=>v.toFixed(0)}]:[])});
      const a=reb[reb.length-1],o=org[org.length-1];
      els.cmp.innerHTML=hasO&&Number.isFinite(a)&&Number.isFinite(o)?`Using the dated observations through ${F.date(P.dates[last])}, the six-input meter reads <b>${a.toFixed(0)}</b> and the original five-factor formula reads <b>${o.toFixed(0)}</b>. ${Math.abs(a-o)>=12?'The gap comes from inputs the original never looked at (credit, breadth and the VIX).':'The two agree here, which happens when trend dominates both.'}`:'';
    }
    update();
  }
});
})();
