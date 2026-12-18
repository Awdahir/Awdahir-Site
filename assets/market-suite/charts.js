/* IE charts: dependency-free SVG charts with crosshair tooltips. Colors use CSS variables, so themes switch without redraw. */
(function(){
const IE=window.IE=window.IE||{};const C=IE.charts={};
const fin=x=>typeof x==='number'&&isFinite(x);
const TOK=/^(s[1-8]|good|warn|bad|info|brass|ink|ink2|ink3|line|line2)$/;
const col=c=>!c?'var(--s1)':TOK.test(c)?`var(--${c})`:c;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
function niceTicks(lo,hi,n=5){
  if(hi===lo){hi=lo+1;}
  const span=hi-lo,raw=span/(n-1),mag=Math.pow(10,Math.floor(Math.log10(raw))),norm=raw/mag;
  const step=(norm<1.5?1:norm<3?2:norm<7?5:10)*mag;
  const t=[];for(let v=Math.ceil(lo/step)*step;v<=hi+step*1e-6;v+=step)t.push(+v.toFixed(10));return t;
}
function logTicks(lo,hi){const t=[];const a=Math.floor(Math.log10(lo)),b=Math.ceil(Math.log10(hi));for(let e=a;e<=b;e++)for(const m of[1,2,5]){const v=m*Math.pow(10,e);if(v>=lo&&v<=hi)t.push(v);}return t;}

/* line(host, opts) -> {update(opts), destroy()}
 opts: x[], series[{name,values[],color,width,dash,area,step,label,fmt}], bands[{from,to,color,label,opacity}],
       regions[{x0,x1,color,label,opacity}] (x indexes), refs[{y,label,color}], yFormat, xFormat, yScale:'linear'|'log',
       yMin,yMax, height, tip(i)->html, legend(bool), xTicks(n), directLabels(bool) */
C.line=function(host,opts){
  let o=opts,ro=null,lastW=0;
  const draw=()=>{
    const W=Math.max(280,host.clientWidth||600),H=o.height||300;lastW=W;
    const x=o.x,n=x.length;if(!n){host.innerHTML='<div class="empty">No data</div>';return;}
    const dl=o.directLabels;const m={l:o.margin&&o.margin.l||58,r:(o.margin&&o.margin.r)||(dl?92:16),t:12,b:o.xTitle?44:28};
    const log=o.yScale==='log';
    let lo=Infinity,hi=-Infinity;
    for(const s of o.series)for(const v of s.values)if(fin(v)&&(!log||v>0)){if(v<lo)lo=v;if(v>hi)hi=v;}
    for(const b of(o.bands||[])){if(fin(b.from)&&(!log||b.from>0))lo=Math.min(lo,b.from);if(fin(b.to))hi=Math.max(hi,b.to);}
    for(const r of(o.refs||[])){if(fin(r.y)&&(!log||r.y>0)){lo=Math.min(lo,r.y);hi=Math.max(hi,r.y);}}
    if(!fin(lo)){host.innerHTML='<div class="empty">No data</div>';return;}
    if(fin(o.yMin))lo=o.yMin;if(fin(o.yMax))hi=o.yMax;
    if(!fin(o.yMin)&&!fin(o.yMax)){if(log){lo/=1.12;hi*=1.12;}else{const p=(hi-lo)*.06||1;lo-=p;hi+=p;}}
    const yf=o.yFormat||(v=>String(+v.toFixed(2)));
    const X=i=>m.l+(W-m.l-m.r)*(n===1?.5:i/(n-1));
    const Y=v=>{const t=log?(Math.log(v)-Math.log(lo))/(Math.log(hi)-Math.log(lo)):(v-lo)/(hi-lo);return m.t+(H-m.t-m.b)*(1-t);};
    let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria||'chart')}">`;
    // regions
    for(const r of(o.regions||[])){const x0=X(r.x0)-(W-m.l-m.r)/(n-1)/2,x1=X(r.x1)+(W-m.l-m.r)/(n-1)/2;s+=`<rect x="${Math.max(m.l,x0).toFixed(1)}" y="${m.t}" width="${Math.max(0,Math.min(W-m.r,x1)-Math.max(m.l,x0)).toFixed(1)}" height="${H-m.t-m.b}" style="fill:${col(r.color)}" opacity="${r.opacity||.1}"/>`;}
    // bands
    const bl=[];
    for(const b of(o.bands||[])){const y1=Y(Math.min(hi,b.to)),y0=Y(Math.max(lo,b.from));if(y0>y1){s+=`<rect x="${m.l}" y="${y1.toFixed(1)}" width="${W-m.l-m.r}" height="${(y0-y1).toFixed(1)}" style="fill:${col(b.color)}" opacity="${b.opacity||.1}"/>`;if(b.label)bl.push({t:b.label,y:y1});}}
    // grid + y labels
    const ticks=log?logTicks(lo,hi):niceTicks(lo,hi,Math.max(3,Math.round((H-40)/60)));
    for(const t of ticks){if(t<lo||t>hi)continue;s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}" style="stroke:var(--line)"/><text x="${m.l-8}" y="${(Y(t)+4).toFixed(1)}" text-anchor="end" font-size="11" style="fill:var(--ink3)" font-family="var(--mono)">${esc(yf(t))}</text>`;}
    // x labels: up to xTicks (6), but only as many as fit without touching, so a narrow phone shows 3 or 2 instead of a smear
    const xf=o.xFormat||(v=>String(v));
    const xAt=c=>{const a=[];for(let k=0;k<c;k++)a.push(Math.round((n-1)*k/Math.max(1,c-1)));return a;};
    const xFit=c=>{const a=xAt(c);let edge=-1e9;for(let k=0;k<a.length;k++){const w=String(xf(x[a[k]],a[k])).length*6.5,cx=X(a[k]),l=k===0?cx:k===a.length-1?cx-w:cx-w/2;if(l<edge+8)return false;edge=l+w;}return true;};
    let nx=Math.min(o.xTicks||6,n);while(nx>2&&!xFit(nx))nx--;
    xAt(nx).forEach((i,k)=>{s+=`<text x="${X(i).toFixed(1)}" y="${H-(o.xTitle?24:9)}" text-anchor="${k===0?'start':k===nx-1?'end':'middle'}" font-size="11" style="fill:var(--ink3)">${esc(xf(x[i],i))}</text>`;});
    if(o.xTitle)s+=`<text x="${(m.l+W-m.r)/2}" y="${H-4}" text-anchor="middle" font-size="11" style="fill:var(--ink3)">${esc(o.xTitle)}</text>`;
    // refs
    for(const r of(o.refs||[])){if(!fin(r.y))continue;s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(r.y).toFixed(1)}" y2="${Y(r.y).toFixed(1)}" style="stroke:${col(r.color||'ink3')}" stroke-dasharray="3 4" opacity=".8"/>`+(r.label?`<text x="${W-m.r-4}" y="${(Y(r.y)-5).toFixed(1)}" text-anchor="end" font-size="10.5" style="fill:var(--ink3)">${esc(r.label)}</text>`:'');}
    // series
    const stride=Math.max(1,Math.ceil(n/1400));
    const ends=[],polys=[];
    o.series.forEach((sr,si)=>{
      let d='',pen=false,prev=null,lastI=-1,first=-1;const pl=[];
      for(let i=0;i<n;i+=stride){
        const idx=(i+stride>=n&&i!==n-1)?i:i;const v=sr.values[idx];
        if(!fin(v)||(log&&v<=0)){pen=false;pl.push(NaN,NaN);continue;}
        const px=X(idx).toFixed(1),py=Y(v).toFixed(1);
        if(pen&&sr.step)pl.push(+px,Y(prev));pl.push(+px,+py);
        if(!pen){d+=`M${px} ${py}`;pen=true;if(first<0)first=idx;}
        else if(sr.step)d+=`L${px} ${Y(prev).toFixed(1)}L${px} ${py}`;else d+=`L${px} ${py}`;
        prev=v;lastI=idx;
      }
      if(stride>1&&fin(sr.values[n-1])&&lastI!==n-1){d+=`L${X(n-1).toFixed(1)} ${Y(sr.values[n-1]).toFixed(1)}`;lastI=n-1;pl.push(X(n-1),Y(sr.values[n-1]));}
      polys.push(pl);
      if(sr.area&&d){s+=`<path d="${d}L${X(lastI).toFixed(1)} ${Y(log?lo:Math.max(lo,Math.min(0,hi))).toFixed(1)}L${X(first).toFixed(1)} ${Y(log?lo:Math.max(lo,Math.min(0,hi))).toFixed(1)}Z" style="fill:${col(sr.color)}" opacity=".12"/>`;}
      s+=`<path d="${d}" fill="none" style="stroke:${col(sr.color)}" stroke-width="${sr.width||2}" ${sr.dash?`stroke-dasharray="${sr.dash}"`:''} stroke-linejoin="round" stroke-linecap="round"/>`;
      if(dl||sr.label){let li=n-1;while(li>0&&!fin(sr.values[li]))li--;if(fin(sr.values[li]))ends.push({y:Y(sr.values[li]),name:sr.short||sr.name,color:sr.color});}
    });
    if(ends.length){ends.sort((a,b)=>a.y-b.y);for(let k=1;k<ends.length;k++)if(ends[k].y-ends[k-1].y<13)ends[k].y=ends[k-1].y+13;for(const e of ends)s+=`<text x="${W-m.r+7}" y="${(e.y+4).toFixed(1)}" font-size="11.5" font-weight="600" style="fill:${col(e.color)}">${esc(e.name)}</text>`;}
    // band labels: top left of their band; if the line runs through that spot they hop to the right end, and they sit above the line so they stay readable
    const lw=t=>String(t).length*5.8+10,bandBoxes=[];
    const cuts=(ax,ay,cx,cy,x0,y0,x1,y1)=>{let t0=0,t1=1;const dx=cx-ax,dy=cy-ay;for(const[p,q]of[[-dx,ax-x0],[dx,x1-ax],[-dy,ay-y0],[dy,y1-ay]]){if(p===0){if(q<0)return false;}else{const r=q/p;if(p<0){if(r>t1)return false;if(r>t0)t0=r;}else{if(r<t0)return false;if(r<t1)t1=r;}}}return true;};
    const busy=(x0,y0,x1,y1)=>polys.some(pl=>{for(let q=2;q<pl.length;q+=2)if(fin(pl[q-2])&&fin(pl[q-1])&&fin(pl[q])&&fin(pl[q+1])&&cuts(pl[q-2],pl[q-1],pl[q],pl[q+1],x0,y0,x1,y1))return true;return false;});
    const refBoxes=(o.refs||[]).filter(r=>fin(r.y)&&r.label).map(r=>{const yy=Y(r.y);return[W-m.r-4-lw(r.label),yy-19,W-m.r,yy+1];});
    for(const b of bl){
      const w=lw(b.t)-4,L=[m.l+4,b.y+2,m.l+8+w,b.y+17],R=[W-m.r-8-w,b.y+2,W-m.r-4,b.y+17];
      const hop=busy(...L)&&!busy(...R)&&!refBoxes.some(r=>r[0]<R[2]&&r[2]>R[0]&&r[1]<R[3]&&r[3]>R[1]);
      const bx=hop?R:L;bandBoxes.push([bx[0]-2,b.y+1,bx[2],b.y+18]);
      s+=`<text x="${hop?W-m.r-6:m.l+6}" y="${(b.y+13).toFixed(1)}"${hop?' text-anchor="end"':''} font-size="10.5" style="fill:var(--ink3);paint-order:stroke;stroke:var(--surface);stroke-width:3px;stroke-linejoin:round">${esc(b.t)}</text>`;
    }
    s+=`<line class="xh" y1="${m.t}" y2="${H-m.b}" style="stroke:var(--ink3)" visibility="hidden"/><g class="dots"></g><rect class="hit" x="${m.l}" y="0" width="${W-m.l-m.r}" height="${H}" fill="transparent"/></svg><div class="tip"></div>`;
    host.innerHTML=s;
    const svg=host.querySelector('svg'),xh=host.querySelector('.xh'),tip=host.querySelector('.tip'),hit=host.querySelector('.hit'),dots=host.querySelector('.dots');
    if(window.IEMark&&!o.noMark){
      /* the logo and domain, in the emptiest corner of the plot; band and reference labels count as data and stay clear */
      const boxes=[...bandBoxes];
      for(const r of(o.refs||[])){if(fin(r.y)&&r.label){const yy=Y(r.y);boxes.push([W-m.r-4-lw(r.label),yy-19,W-m.r,yy+1]);}}
      for(const e of ends)boxes.push([W-m.r+3,e.y-12,W-m.r+7+String(e.name).length*7+4,e.y+6]);
      IEMark.mount(svg,{W,plot:{x0:m.l,y0:m.t,x1:W-m.r,y1:H-m.b},reach:{x1:W-4},lines:polys,boxes,before:'.xh',tone:'theme'});
    }
    const move=ev=>{
      const pt=ev.touches?ev.touches[0]:ev,rc=svg.getBoundingClientRect(),sx=W/rc.width;
      let i=Math.round(((pt.clientX-rc.left)*sx-m.l)/(W-m.l-m.r)*(n-1));i=Math.max(0,Math.min(n-1,i));
      xh.setAttribute('x1',X(i));xh.setAttribute('x2',X(i));xh.setAttribute('visibility','visible');
      dots.innerHTML=o.series.map(sr=>fin(sr.values[i])&&(!log||sr.values[i]>0)?`<circle cx="${X(i).toFixed(1)}" cy="${Y(sr.values[i]).toFixed(1)}" r="3.8" style="fill:${col(sr.color)};stroke:var(--surface);stroke-width:2"/>`:'').join('');
      tip.innerHTML=o.tip?o.tip(i):`<b>${esc(xf(x[i],i))}</b><br>`+o.series.filter(sr=>fin(sr.values[i])).map(sr=>`<span class="sw" style="background:${col(sr.color)}"></span>${esc(sr.name)}: <b>${esc((sr.fmt||yf)(sr.values[i]))}</b>`).join('<br>');
      tip.style.display='block';const tw=tip.offsetWidth;let tx=X(i)/sx+14;if(tx+tw>rc.width-4)tx=X(i)/sx-tw-14;tip.style.left=Math.max(4,tx)+'px';
    };
    const out=()=>{xh.setAttribute('visibility','hidden');tip.style.display='none';dots.innerHTML='';};
    hit.addEventListener('mousemove',move);hit.addEventListener('mouseleave',out);
    hit.addEventListener('touchstart',move,{passive:true});hit.addEventListener('touchmove',move,{passive:true});hit.addEventListener('touchend',out);
  };
  draw();
  if(typeof ResizeObserver!=='undefined'){ro=new ResizeObserver(()=>{if(Math.abs((host.clientWidth||0)-lastW)>4)draw();});ro.observe(host);}
  return{update(no){o=Object.assign({},o,no);draw();},destroy(){ro&&ro.disconnect();host.innerHTML='';}};
};

/* bars(host, opts): opts {labels[], series[{name,values[],color}], stacked, horizontal, yFormat, height, tip(i,j), min, max, valueLabels} */
C.bars=function(host,opts){
  let o=opts,ro=null,lastW=0;
  const draw=()=>{
    const W=Math.max(280,host.clientWidth||600);const L=o.labels,n=L.length;
    const horiz=!!o.horizontal;const H=o.height||(horiz?Math.max(120,n*32+30):260);lastW=W;
    const yf=o.yFormat||(v=>String(+v.toFixed(2)));
    const m=horiz?{l:o.labelWidth||130,r:48,t:8,b:20}:{l:54,r:12,t:12,b:34};
    let lo=fin(o.min)?o.min:0,hi=fin(o.max)?o.max:-Infinity;
    if(!fin(o.max)){for(let i=0;i<n;i++){if(o.stacked){let p=0,q=0;o.series.forEach(s=>{const v=s.values[i]||0;v>=0?p+=v:q+=v;});hi=Math.max(hi,p);lo=Math.min(lo,q);}else o.series.forEach(s=>{const v=s.values[i];if(fin(v)){hi=Math.max(hi,v);lo=Math.min(lo,v);}});}}
    if(hi<=lo)hi=lo+1;
    const A=horiz?W-m.l-m.r:H-m.t-m.b;const P=v=>(v-lo)/(hi-lo)*A;
    let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria||'bar chart')}">`;
    const ticks=niceTicks(lo,hi,5);
    for(const t of ticks){if(t<lo||t>hi)continue;if(horiz){const x=m.l+P(t);s+=`<line x1="${x}" x2="${x}" y1="${m.t}" y2="${H-m.b}" style="stroke:var(--line)"/><text x="${x}" y="${H-5}" text-anchor="middle" font-size="11" style="fill:var(--ink3)" font-family="var(--mono)">${esc(yf(t))}</text>`;}else{const y=H-m.b-P(t);s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${y}" y2="${y}" style="stroke:var(--line)"/><text x="${m.l-8}" y="${y+4}" text-anchor="end" font-size="11" style="fill:var(--ink3)" font-family="var(--mono)">${esc(yf(t))}</text>`;}}
    const k=o.series.length,band=(horiz?H-m.t-m.b:W-m.l-m.r)/n,gap=Math.min(10,band*.2),bw=o.stacked?band-gap:(band-gap)/k;
    for(let i=0;i<n;i++){
      let pos=0,neg=0;
      o.series.forEach((sr,j)=>{
        const v=sr.values[i];if(!fin(v))return;const c=col(sr.colors?sr.colors[i]:sr.color||('s'+(j+1)));
        let a0,a1;if(o.stacked){if(v>=0){a0=pos;pos+=v;a1=pos;}else{a1=neg;neg+=v;a0=neg;}}else{a0=Math.min(0,v);a1=Math.max(0,v);}
        const len=Math.max(1,P(a1)-P(a0));
        if(horiz){const y=m.t+i*band+gap/2+(o.stacked?0:j*bw);s+=`<rect data-i="${i}" data-j="${j}" x="${(m.l+P(a0)).toFixed(1)}" y="${y.toFixed(1)}" width="${len.toFixed(1)}" height="${Math.max(2,bw-(o.stacked?0:2)).toFixed(1)}" rx="3" style="fill:${c}" class="bar"/>`;if(o.valueLabels&&!o.stacked)s+=`<text x="${(m.l+P(a1)+6).toFixed(1)}" y="${(y+bw/2+4).toFixed(1)}" font-size="11.5" style="fill:var(--ink2)" font-family="var(--mono)">${esc(yf(v))}</text>`;}
        else{const xx=m.l+i*band+gap/2+(o.stacked?0:j*bw);s+=`<rect data-i="${i}" data-j="${j}" x="${xx.toFixed(1)}" y="${(H-m.b-P(a1)).toFixed(1)}" width="${Math.max(2,bw-(o.stacked?0:2)).toFixed(1)}" height="${len.toFixed(1)}" rx="3" style="fill:${c}" class="bar"/>`;}
      });
      if(horiz)s+=`<text x="${m.l-8}" y="${(m.t+i*band+band/2+4).toFixed(1)}" text-anchor="end" font-size="12" style="fill:var(--ink2)">${esc(L[i])}</text>`;
      else if(n<=14||i%Math.ceil(n/12)===0)s+=`<text x="${(m.l+i*band+band/2).toFixed(1)}" y="${H-10}" text-anchor="middle" font-size="11" style="fill:var(--ink3)">${esc(L[i])}</text>`;
    }
    if(lo<0)s+=horiz?`<line x1="${m.l+P(0)}" x2="${m.l+P(0)}" y1="${m.t}" y2="${H-m.b}" style="stroke:var(--ink3)"/>`:`<line x1="${m.l}" x2="${W-m.r}" y1="${H-m.b-P(0)}" y2="${H-m.b-P(0)}" style="stroke:var(--ink3)"/>`;
    s+=`</svg><div class="tip"></div>`;host.innerHTML=s;
    const tip=host.querySelector('.tip');
    host.querySelectorAll('.bar').forEach(r=>{
      r.addEventListener('mousemove',e=>{const i=+r.dataset.i,j=+r.dataset.j,rc=host.getBoundingClientRect();
        tip.innerHTML=o.tip?o.tip(i,j):`<b>${esc(L[i])}</b><br>`+o.series.map(sr=>`<span class="sw" style="background:${col(sr.color)}"></span>${esc(sr.name)}: <b>${esc(yf(sr.values[i]))}</b>`).join('<br>');
        tip.style.display='block';let tx=e.clientX-rc.left+14;if(tx+tip.offsetWidth>rc.width-4)tx=e.clientX-rc.left-tip.offsetWidth-14;tip.style.left=Math.max(4,tx)+'px';tip.style.top=Math.max(4,e.clientY-rc.top-30)+'px';});
      r.addEventListener('mouseleave',()=>{tip.style.display='none';});
    });
  };
  draw();
  if(typeof ResizeObserver!=='undefined'){ro=new ResizeObserver(()=>{if(Math.abs((host.clientWidth||0)-lastW)>4)draw();});ro.observe(host);}
  return{update(no){o=Object.assign({},o,no);draw();},destroy(){ro&&ro.disconnect();host.innerHTML='';}};
};

/* spark(host,{values,color,height,width}) */
C.spark=function(host,o){
  const W=o.width||120,H=o.height||34,v=o.values.filter(fin);if(v.length<2){host.innerHTML='';return;}
  const lo=Math.min(...v),hi=Math.max(...v),X=i=>i/(v.length-1)*(W-2)+1,Y=x=>H-3-(x-lo)/((hi-lo)||1)*(H-6);
  const d=v.map((x,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(x).toFixed(1)).join('');
  host.innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}" fill="none" style="stroke:${col(o.color||'s1')}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
};
})();
