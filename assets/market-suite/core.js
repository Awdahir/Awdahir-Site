/* IE core: config, utilities, UI components, tool registry, router, status. No dependencies. */
(function(){
const IE=window.IE=window.IE||{};

/* Workspace configuration. No standalone hero, book panel, or theme shell is mounted. */
IE.config={
  dataUrl:'data/market.json',
  staleBusinessDays:3
};

/* ===== utilities ===== */
const u=IE.u={};
u.clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
u.fin=x=>typeof x==='number'&&isFinite(x);
u.debounce=(f,ms=120)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>f(...a),ms);};};
u.$=(s,r=document)=>r.querySelector(s);
u.$$=(s,r=document)=>Array.from(r.querySelectorAll(s));
/* hyperscript: h('div',{class:'a',onclick:fn,style:{color:'red'},html:'<b>x</b>'},child,'text') */
u.h=function(tag,attrs,...kids){
  const el=document.createElement(tag);
  if(attrs)for(const k in attrs){
    const v=attrs[k];if(v===undefined||v===null||v===false)continue;
    if(k==='class')el.className=v;
    else if(k==='html')el.innerHTML=v;
    else if(k==='style'&&typeof v==='object')Object.assign(el.style,v);
    else if(k.startsWith('on')&&typeof v==='function')el.addEventListener(k.slice(2),v);
    else if(v===true)el.setAttribute(k,'');
    else el.setAttribute(k,v);
  }
  const add=c=>{if(c===null||c===undefined||c===false)return;if(Array.isArray(c))c.forEach(add);else el.appendChild(c.nodeType?c:document.createTextNode(String(c)));};
  kids.forEach(add);return el;
};
const h=u.h;
/* storage with in-memory fallback (sandboxed pages may throw) */
const mem={};
u.storage={
  get(k,d){try{const v=localStorage.getItem('ie:'+k);return v===null?(k in mem?mem[k]:d):JSON.parse(v);}catch(e){return k in mem?mem[k]:d;}},
  set(k,v){mem[k]=v;try{localStorage.setItem('ie:'+k,JSON.stringify(v));}catch(e){}}
};
u.csv=(rows,cols)=>{
  const esc=v=>{const s=v===null||v===undefined?'':String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const keys=cols||Object.keys(rows[0]||{});
  return [keys.join(',')].concat(rows.map(r=>keys.map(k=>esc(r[k])).join(','))).join('\n');
};
u.copy=async text=>{try{await navigator.clipboard.writeText(text);return true;}catch(e){return false;}};
/* export dialog: Copy always works; Download works on a normal website (blocked inside some sandboxes) */
u.exportData=function(filename,text,mime='text/csv'){
  const ta=h('textarea',{class:'ta',readonly:true,style:{minHeight:'200px'}});ta.value=text;
  const msg=h('div',{class:'faint',style:{fontSize:'12.5px',minHeight:'18px',marginTop:'8px'}});
  const previous=document.activeElement;
  const onKey=e=>{if(e.key==='Escape')close();};
  const close=()=>{document.removeEventListener('keydown',onKey);back.remove();if(previous&&previous.focus)previous.focus();};
  document.addEventListener('keydown',onKey);
  const back=h('div',{class:'modal-back',onclick:e=>{if(e.target===back)close();}},
    h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':'Export data'},
      h('h3',null,filename),
      h('p',{class:'muted',style:{margin:'0 0 10px',fontSize:'13.5px'}},'Copy the data, or download it as a file.'),
      ta,
      h('div',{class:'row',style:{marginTop:'10px'}},
        h('button',{class:'btn primary',onclick:async()=>{ta.select();const ok=await u.copy(text);msg.textContent=ok?'Copied to clipboard.':'Press Ctrl/Cmd+C to copy the selected text.';}},'Copy'),
        h('button',{class:'btn',onclick:()=>{try{const a=h('a',{href:URL.createObjectURL(new Blob([text],{type:mime})),download:filename});document.body.appendChild(a);a.click();a.remove();msg.textContent='Download started (if your browser blocks it, use Copy).';}catch(e){msg.textContent='Download is blocked here. Use Copy.';}}},'Download file'),
        h('span',{class:'spacer'}),
        h('button',{class:'btn ghost',onclick:close},'Close')),
      msg));
  document.body.appendChild(back);ta.focus();ta.select();
};

/* ===== formatting ===== */
const f=IE.fmt={};
f.num=(x,d=0)=>u.fin(x)?x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
f.money=(x,d=0)=>u.fin(x)?(x<0?'−$':'$')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
f.pct=(x,d=1,sign=false)=>u.fin(x)?((sign&&x>0?'+':x<0?'−':'')+Math.abs(x*100).toFixed(d)+'%'):'–';
f.compact=x=>{if(!u.fin(x))return'–';const a=Math.abs(x);const s=a>=1e9?(a/1e9).toFixed(1)+'B':a>=1e6?(a/1e6).toFixed(1)+'M':a>=1e4?(a/1e3).toFixed(0)+'k':a>=1e3?(a/1e3).toFixed(1)+'k':a.toFixed(a<10?2:0);return(x<0?'−':'')+s;};
f.price=x=>!u.fin(x)?'–':x>=1000?x.toLocaleString('en-US',{maximumFractionDigits:0}):x.toFixed(2);
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
f.date=s=>{if(!s)return'–';const d=s.split('-');return d.length<3?s:`${+d[2]} ${MON[+d[1]-1]} ${d[0]}`;};
f.ym=s=>{const d=s.split('-');return `${MON[+d[1]-1]} ${d[0]}`;};

/* ===== UI components (return DOM nodes) ===== */
const ui=IE.ui={};
ui.card=(title,sub,...body)=>h('section',{class:'card'},title?h('h3',null,title):null,sub?h('p',{class:'sub'},sub):null,...body);
ui.stat=({label,value,sub,tone,big,mono})=>h('div',{class:'stat'+(big?' big':'')},h('div',{class:'lab'},label),h('div',{class:'val'+(mono?' mono':'')+(tone?' '+tone:'')},value),sub?h('div',{class:'sub'},sub):null);
ui.badge=(text,tone,fill=true)=>h('span',{class:'badge'+(fill?' fill':'')+(tone?' '+tone:'')},text);
const ICONS={info:'ⓘ',warn:'⚠',bad:'✕',good:'✓'};
ui.callout=({tone='info',title,text,html})=>h('div',{class:'callout '+tone,role:tone==='bad'?'alert':'note'},h('span',{class:'ic '+tone},ICONS[tone]),h('div',null,title?h('b',null,title):null,html?h('div',{html}):h('div',null,text)));
ui.method=(title,html)=>h('details',{class:'method'},h('summary',null,title),h('div',{class:'mb',html}));
ui.empty=(title,text,...extra)=>h('div',{class:'empty'},h('b',null,title),h('div',null,text),...extra);
ui.skeleton=(hpx=220)=>h('div',{class:'skeleton',style:{minHeight:hpx+'px'}});
ui.seg=({options,value,onChange,label})=>{
  let cur=value;const el=h('div',{class:'seg',role:'group','aria-label':label||'options'});
  const draw=()=>{el.innerHTML='';options.forEach(o=>el.appendChild(h('button',{type:'button','aria-pressed':String(o.value===cur),onclick:()=>{cur=o.value;draw();onChange&&onChange(cur);}},o.label)));};
  draw();el.set=v=>{cur=v;draw();};el.get=()=>cur;return el;
};
/* numeric/text field with prefix/suffix. onInput(value) fires on every edit; numbers are parsed. */
ui.field=({label,value,type='number',min,max,step,pre,suf,help,onInput,id})=>{
  const inp=h('input',{type,value,min,max,step,id,inputmode:type==='number'?'decimal':null});
  const wrap=h('label',{class:'field'},h('span',{class:'l'},label),
    h('div',{class:'input'},pre?h('span',{class:'pre'},pre):null,inp,suf?h('span',{class:'suf'},suf):null),
    help?h('div',{class:'help'},help):null);
  inp.addEventListener('input',()=>{if(!onInput)return;const v=type==='number'?parseFloat(inp.value):inp.value;onInput(v);});
  wrap.control=inp;wrap.get=()=>type==='number'?parseFloat(inp.value):inp.value;wrap.set=v=>{inp.value=v;};return wrap;
};
ui.select=({label,options,value,onChange,help})=>{
  const s=h('select',{class:'sel',style:{width:'100%'}},options.map(o=>h('option',{value:o.value},o.label)));
  s.value=value;s.addEventListener('change',()=>onChange&&onChange(s.value));
  const wrap=h('label',{class:'field'},h('span',{class:'l'},label),s,help?h('div',{class:'help'},help):null);
  wrap.get=()=>s.value;wrap.set=v=>{s.value=v;};return wrap;
};
ui.slider=({label,min,max,step=1,value,format=v=>String(v),onInput,help})=>{
  const out=h('b',null,format(value));
  const r=h('input',{type:'range',min,max,step,value,'aria-label':label});
  r.addEventListener('input',()=>{out.textContent=format(+r.value);onInput&&onInput(+r.value);});
  const wrap=h('label',{class:'field'},h('span',{class:'l'},label,out),r,help?h('div',{class:'help'},help):null);
  wrap.get=()=>+r.value;wrap.set=v=>{r.value=v;out.textContent=format(+r.value);};return wrap;
};
ui.check=({label,sub,checked,onChange})=>{
  const c=h('input',{type:'checkbox'});c.checked=!!checked;c.addEventListener('change',()=>onChange&&onChange(c.checked));
  const el=h('label',{class:'check'},c,h('div',null,h('div',null,label),sub?h('div',{class:'faint',style:{fontSize:'12.5px'}},sub):null));
  el.get=()=>c.checked;el.set=v=>{c.checked=v;};return el;
};
/* table: cols [{key,label,r:true (right-align mono),fmt:(v,row)=>string|Node}] */
ui.table=({cols,rows,maxHeight,empty})=>{
  const t=h('table',{class:'tbl'},h('thead',null,h('tr',null,cols.map(c=>h('th',{class:c.r?'r':''},c.label)))),
    h('tbody',null,rows.length?rows.map(r=>h('tr',null,cols.map(c=>{const v=c.fmt?c.fmt(r[c.key],r):r[c.key];return h('td',{class:c.r?'r':''},v===undefined?'':v);}))):h('tr',null,h('td',{colspan:cols.length,class:'faint'},empty||'No rows'))));
  return h('div',{class:'scroll-x'+(maxHeight?' scroll-y':''),style:maxHeight?{maxHeight:maxHeight+'px'}:null},t);
};
ui.legend=items=>h('div',{class:'legend'},items.map(i=>h('span',null,h('i',{style:{background:i.color.startsWith('--')?`var(${i.color})`:/^s\d$|^(good|warn|bad|info|ink|ink2|ink3|brass)$/.test(i.color)?`var(--${i.color})`:i.color,...(i.dash?{backgroundImage:'repeating-linear-gradient(90deg,var(--bg) 0 3px,transparent 3px 6px)'}:{})}}),i.label)));
ui.disclaimer=(extra)=>h('p',{class:'faint',style:{fontSize:'12.5px',marginTop:'14px'}},(extra?extra+' ':'')+'Educational information, not investment advice. Past results, backtests and projections are not forecasts.');
/* data freshness strip used by market tools: shows source, as-of date, staleness */
ui.dataBadge=(syms)=>{
  const d=IE.data;const fr=syms.map(s=>d.freshness(s)).filter(Boolean);
  /* With assets/market-calendar.js loaded the badge counts sessions behind what is due now (weekends and market holidays
     excluded) and says so in words. Without it, it falls back to the old business-day levels. */
  const cal=fr.length>0&&fr.every(x=>x.cal&&x.cal!=='idle');
  const rank=cal?{fresh:0,lagging:1,stale:2}:{fresh:0,aging:1,stale:2};const lv=x=>cal?x.cal:x.level;
  const sev=x=>rank[lv(x)]*1e4+(cal?x.behind:x.bdaysOld);
  const worst=fr.reduce((a,b)=>(sev(b)>sev(a)?b:a),fr[0]||{level:'stale',cal:'stale'});const wl=lv(worst);
  const tone=d.mode==='error'?'bad':wl==='fresh'?'good':wl==='stale'?'bad':'warn';
  const plural=(n,u)=>n+' '+u+(n===1?'':'s')+' behind';
  const base=d.mode==='error'?'Data unavailable':wl==='fresh'?'Dated daily data':wl==='stale'?'Stale data':'Dated daily data · '+(cal?'delayed':'aging');
  const gap=cal&&d.mode!=='error'&&worst.behind>0?' · '+plural(worst.behind,worst.unit):'';
  const title=d.mode==='error'?(d.error||'Market data unavailable'):fr.map(x=>cal?`${x.sym}: ${x.lastDate} (${plural(x.behind,x.unit)})`:`${x.sym}: ${x.lastDate} (${x.bdaysOld} business day(s) old)`).join('\n');
  return h('span',{class:'badge fill '+tone,title},h('span',{class:'dot '+(d.mode==='error'||wl==='stale'?'stale':'live')}),base+gap+(fr[0]?` · as of ${f.date((cal?worst:fr[0]).lastDate)}`:''));
};

/* ===== events ===== */
const subs={};
IE.on=(ev,fn)=>{(subs[ev]=subs[ev]||[]).push(fn);};
IE.emit=ev=>(subs[ev]||[]).forEach(fn=>{try{fn();}catch(e){console.error(e);}});

/* ===== registry + router ===== */
const tools=[];IE.tools=tools;
IE.register=t=>{tools.push(t);};
const GROUPS=[['markets','Tools on this page']];
let dispose=null,current=null;const baseTitle=document.title;

function buildRail(){
  const rail=u.$('#rail');if(!rail)return;rail.innerHTML='';
  GROUPS.forEach(([gid,gname])=>{
    const items=tools.filter(t=>t.group===gid);if(!items.length)return;
    rail.appendChild(h('div',{class:'rail-group'},h('h4',null,gname),items.map(t=>h('a',{href:'#'+t.id,'data-id':t.id},t.nav||t.title,t.navSub?h('small',null,t.navSub):null))));
  });
}
async function show(){
  /* old links: #awdahir was renamed #ma200 */
  const raw=(location.hash||'').slice(1),id=raw==='awdahir'?'ma200':raw;
  const t=tools.find(x=>x.id===id)||tools[0];if(!t)return;
  const same=!!current&&current.id===t.id;current=t;
  document.title=t===tools[0]?baseTitle:t.title+' · Immigrant Economist';
  u.$$('#rail a').forEach(a=>a.getAttribute('data-id')===t.id?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if(typeof dispose==='function'){try{dispose();}catch(e){}}dispose=null;
  const stage=u.$('#stage');stage.innerHTML='';
  /* the Description and Usage block for this route comes from scripts/toolintro.py, already in the page */
  u.$$('.tp-head[data-tool],.tp-about[data-tool]').forEach(el=>{el.hidden=el.getAttribute('data-tool')!==t.id;});
  const root=h('div',{id:'tool-root'});stage.appendChild(root);
  try{
    if(t.needsData!==false&&!IE.data.loaded)root.appendChild(ui.skeleton(320));
    if(t.needsData!==false)await IE.data.ready;
    root.innerHTML='';
    if(t.needsData!==false&&IE.data.mode==='error'){
      root.appendChild(ui.callout({tone:'bad',title:'Market data unavailable',text:(IE.data.error||'The dated market-data file could not be loaded.')+' No invented or substitute prices have been drawn, so try again after the next scheduled refresh.'}));
      return;
    }
    const r=t.render(root,IE);
    dispose=(r&&r.then)?await r:r;
  }catch(e){
    console.error(e);root.innerHTML='';
    root.appendChild(ui.callout({tone:'bad',title:'This tool hit an error',text:String(e&&e.message||e)}));
  }
  if(!stage._first){stage._first=true;}else if(!same){window.scrollTo({top:0,behavior:'smooth'});}
}
IE.rerender=()=>show();

/* ===== status chip + data dialog ===== */
function statusChip(){
  const d=IE.data;const el=u.$('#status');if(!el)return;
  const lvl=d.mode;
  const txt=d.mode==='live'?`Daily data · as of ${f.date(d.asOf)}`:d.mode==='stale'?`Stale · as of ${f.date(d.asOf)}`:'Data unavailable';
  el.innerHTML='';el.appendChild(h('span',{class:'dot '+lvl}));el.appendChild(document.createTextNode(txt));
}
function dataDialog(){
  const d=IE.data,previous=document.activeElement;
  const onKey=e=>{if(e.key==='Escape')close();};
  const close=()=>{document.removeEventListener('keydown',onKey);back.remove();if(previous&&previous.focus)previous.focus();};
  document.addEventListener('keydown',onKey);
  const body=h('div',null);
  body.appendChild(h('p',{class:'muted',style:{margin:'0 0 10px'}},
    d.mode==='error'?(d.error||'The dated market-data file could not be loaded.')+' No invented prices are being used.'
    :`The dated market-data file was generated ${d.generatedAt||'–'}, and the latest observation in the workspace is from ${d.asOf||'–'}. Stock and volatility inputs are daily observations, not live quotes.`));
  body.appendChild(h('hr',{class:'sep'}));
  body.appendChild(h('h3',{style:{fontSize:'14px'}},'Sources and terms'));
  body.appendChild(d.sources&&d.sources.length?ui.table({cols:[{key:'name',label:'Source'},{key:'license',label:'Terms'},{key:'attribution',label:'Attribution'}],rows:d.sources}):h('p',{class:'faint'},'No sources declared.'));
  const back=h('div',{class:'modal-back',onclick:e=>{if(e.target===back)close();}},h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':'Data status'},h('h3',null,'Data status'),body,h('div',{class:'row',style:{marginTop:'12px'}},h('span',{class:'spacer'}),h('button',{class:'btn',onclick:close},'Close'))));
  document.body.appendChild(back);
  const closeButton=back.querySelector('.modal>.row .btn');if(closeButton)closeButton.focus();
}

/* ===== shell fill + start ===== */
IE.start=function(){
  const status=u.$('#status');
  if(status)status.addEventListener('click',dataDialog);
  buildRail();
  IE.data.ready.then(()=>{statusChip();});
  IE.on('data',()=>{statusChip();show();});
  window.addEventListener('hashchange',show);
  show();
};
})();
