/* IE production data layer.
 * Loads only validated, dated observations from data/market.json.
 * A failed request never falls back to generated or synthetic prices.
 * Series contract: {dates:[YYYY-MM-DD...], c:[], o?:[], h?:[], l?:[]}.
 */
(function(){
const IE=window.IE=window.IE||{};const D=IE.data={};
D.loaded=false;D.mode='loading';D.asOf=null;D.generatedAt=null;D.sources=[];D.error=null;
let S={};

function bizDaysSince(dateStr){
  const p=dateStr.split('-').map(Number);const a=new Date(p[0],p[1]-1,p[2],12);const b=new Date();b.setHours(12,0,0,0);
  let n=0;const d=new Date(a);while(d<b){d.setDate(d.getDate()+1);const w=d.getDay();if(w!==0&&w!==6&&d<=b)n++;}return n;
}
D.has=s=>!!S[s]&&Array.isArray(S[s].c)&&S[s].c.length>0;
D.get=s=>S[s]||null;
D.symbols=()=>Object.keys(S);
D.last=s=>{const x=S[s];return x?x.c[x.c.length-1]:null;};
D.freshness=s=>{const x=S[s];if(!x||!x.dates.length)return null;const lastDate=x.dates[x.dates.length-1];const b=bizDaysSince(lastDate);
  const lim=IE.config.staleBusinessDays;
  const m=window.IECal?window.IECal.measure(s,lastDate):null; /* holiday-aware: sessions (or UTC days for crypto) behind what is due now */
  return{sym:s,lastDate,bdaysOld:b,level:b<=1?'fresh':b<=lim?'aging':'stale',behind:m?m.behind:null,unit:m?m.unit:null,cal:m?m.level:null};};
D.aligned=function(syms){
  const have=syms.filter(D.has);if(!have.length)return{dates:[]};
  const maps={};have.forEach(s=>{const m=new Map();S[s].dates.forEach((d,i)=>m.set(d,i));maps[s]=m;});
  const base=S[have[0]].dates;const out={dates:[]};have.forEach(s=>out[s]=[]);
  for(const d of base){if(have.every(s=>maps[s].has(d))){out.dates.push(d);have.forEach(s=>out[s].push(S[s].c[maps[s].get(d)]));}}
  return out;
};
function monday(ds){const p=ds.split('-').map(Number);const d=new Date(Date.UTC(p[0],p[1]-1,p[2]));const w=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-w);return d.toISOString().slice(0,10);}
function resample(s,keyFn){
  const x=S[s];if(!x)return null;const hasO=Array.isArray(x.o);const out={dates:[],c:[]};if(hasO){out.o=[];out.h=[];out.l=[];}
  let cur=null;
  for(let i=0;i<x.dates.length;i++){const k=keyFn(x.dates[i]);
    if(k!==cur){cur=k;out.dates.push(x.dates[i]);out.c.push(x.c[i]);if(hasO){out.o.push(x.o[i]);out.h.push(x.h[i]);out.l.push(x.l[i]);}}
    else{const j=out.dates.length-1;out.dates[j]=x.dates[i];out.c[j]=x.c[i];if(hasO){out.h[j]=Math.max(out.h[j],x.h[i]);out.l[j]=Math.min(out.l[j],x.l[i]);}}}
  return out;
}
D.weekly=s=>resample(s,monday);
D.monthly=s=>resample(s,d=>d.slice(0,7));

function validate(j){
  if(!j||typeof j!=='object'||!j.series||typeof j.series!=='object')throw new Error('The market-data file has no price series in it.');
  if(j.mode==='demo'||j.synthetic===true)throw new Error('The public market workspace does not accept synthetic data.');
  const out={};
  for(const k of Object.keys(j.series)){const s=j.series[k];
    if(!s||!Array.isArray(s.dates)||!Array.isArray(s.c)||!s.dates.length||s.dates.length!==s.c.length)throw new Error('Series '+k+' is malformed: dates and closes must be non-empty lists of equal length.');
    let previous='';
    for(let i=0;i<s.dates.length;i++){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(s.dates[i])||s.dates[i]<=previous)throw new Error('Series '+k+' has duplicate, invalid, or out-of-order dates.');
      if(!Number.isFinite(s.c[i])||s.c[i]<=0)throw new Error('Series '+k+' contains an invalid close.');
      previous=s.dates[i];
    }
    for(const f of['o','h','l'])if(s[f]!==undefined&&(!Array.isArray(s[f])||s[f].length!==s.c.length||s[f].some(v=>!Number.isFinite(v)||v<=0)))throw new Error('Series '+k+' has invalid '+f+' values.');
    out[k]=s;
  }
  if(!Object.keys(out).length)throw new Error('The market-data file contains no usable series.');
  return out;
}
D.ready=(async function(){
  try{
    if(!IE.config.dataUrl)throw new Error('No market-data URL is set.');
    const res=await fetch(IE.config.dataUrl,{cache:'no-store',credentials:'omit'});
    if(!res.ok)throw new Error('Market data could not be loaded (HTTP '+res.status+').');
    const j=await res.json();S=validate(j);D.generatedAt=j.generatedAt||null;D.sources=Array.isArray(j.sources)?j.sources:[];
    const sp=S.SPY||S[Object.keys(S)[0]];D.asOf=j.asOf||(sp?sp.dates[sp.dates.length-1]:null);
    const fr=Object.keys(S).map(D.freshness).filter(Boolean);D.mode=fr.length&&fr.every(x=>x.level==='stale')?'stale':'live';
  }catch(e){
    S={};D.mode='error';D.error=e&&e.message?e.message:'Market data is unavailable.';D.asOf=null;D.generatedAt=null;D.sources=[];
  }finally{D.loaded=true;}
})();
})();
