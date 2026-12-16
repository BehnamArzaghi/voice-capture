/* ---------- view state ---------- */
const V={q:'',node:null,bad:false,resp:null,arrive:null,pinW:null,selW:[],flash:null};
const VIEW=()=>PB.on?PB.S:S;
function recomputeQ(){try{V.node=parse(lex(V.q));V.bad=false}catch(e){V.node=null;V.bad=!!V.q.trim()}$('#qf').classList.toggle('bad',V.bad);$('#qf').classList.toggle('on',!!V.q.trim())}
function setQ(q,fromField){V.q=normQ(q);if(!fromField){const i=$('#q');i.value=V.q}recomputeQ();{const qn=queryNames(V.q);for(const g of[...V.noInh]){const T=S.T.get(g);if(!T||!qn.pos.has(T.n.toLowerCase())&&!V.msel.has(T.n.toLowerCase()))V.noInh.delete(g)}}V.scrollEnd=true;changed(CH.LOG|CH.TAGS);mkUI()}
function curSet(st){if(V.resp)return new Set(V.resp.ids);if(!V.node)return null;try{return evalN(st,V.node)}catch(e){return null}}

/* ---------- the log: blocks of words, flat and readable ---------- */
function markCtx(st){const mode=V.pvMark||prefs.mark,cs=new Map();const c=T=>{let v=cs.get(T.id);if(!v){v=tagCol(T,st);cs.set(T.id,v)}return v};return{mode,c}}
const wordTags=(st,w)=>{const out=[];for(const g of w.g){const T=st.T.get(g);if(T&&!T.del&&!T.hid)out.push(T)}return out.sort((a,b)=>a.ix-b.ix)};
/* marks. Up to the bundle size each tag keeps its own line; past it they fold into one striped mark whose weight grows toward a limit, never without end */
const bundleN=()=>clamp(prefs.bundle|0||3,2,8);
const fatK=n=>1-bundleN()/Math.max(n,bundleN()+1e-9);
function underBg(cs){return cs.map((c,k)=>`linear-gradient(${c},${c}) 0 calc(100% - ${k*3}px)/100% 1.5px no-repeat`).join(',')}
const underPad=n=>n*3+1;
function stripes(cs,w,deg){return `repeating-linear-gradient(${deg}deg,${cs.map((c,i)=>`${c} ${i*w}px ${(i+1)*w}px`).join(',')})`}
function underFat(cs){const t=(3+5*fatK(cs.length)).toFixed(1);return{bg:`${stripes(cs,3,90)} 0 100%/100% ${t}px no-repeat`,pad:+t+2}}
function washBg(cs){const n=cs.length;return cs.map((c,k)=>`linear-gradient(${rgba(c,.24)},${rgba(c,.24)}) 0 ${n>1?k/(n-1)*100:0}%/100% ${100/n}% no-repeat`).join(',')}
function washFat(cs){return stripes(cs.map(c=>rgba(c,.3)),3,135)}
/* the mark style for a set of colours: thin while few, bundled past the bundle size, with the full spread kept for hover */
/* a bundle reads as an ellipsis: one pixel per tag, ordered along the gentlest path through colour, then a plain line in the colour that path implies next */
function toLab(hx){const[r,g,b]=hexRGB(hx).map(linC),l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]}
function fromLab([L,a,b]){const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3,enc=x=>255*(x<=.0031308?12.92*x:1.055*Math.pow(Math.max(x,0),1/2.4)-.055);
  return toHex([4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(v=>enc(clamp(v,0,1))))}
const bundleMemo=new Map();
function bundleLook(cs){const key=cs.join(',')+'|'+pal().paper;if(bundleMemo.has(key))return bundleMemo.get(key);
  const n=cs.length,P=cs.map(toLab),D=(i,j)=>Math.hypot(P[i][0]-P[j][0],P[i][1]-P[j][1],P[i][2]-P[j][2]);let best=null,bl=Infinity;
  for(let s0=0;s0<n;s0++){const used=new Set([s0]),path=[s0];while(path.length<n){const l=path[path.length-1];let bj=-1,bd=Infinity;for(let j=0;j<n;j++)if(!used.has(j)&&D(l,j)<bd){bd=D(l,j);bj=j}used.add(bj);path.push(bj)}
    for(let pass=0,imp=true;imp&&pass<20;pass++){imp=false;for(let i=0;i<n-2;i++)for(let k=i+2;k<n;k++){const A=path[i],B=path[i+1],C=path[k],E=k+1<n?path[k+1]:null,bef=D(A,B)+(E!=null?D(C,E):0),aft=D(A,C)+(E!=null?D(B,E):0);if(aft<bef-1e-9){path.splice(i+1,k-i,...path.slice(i+1,k+1).reverse());imp=true}}}
    const len=path.slice(1).reduce((t,j,i)=>t+D(path[i],j),0);if(len<bl-1e-9){bl=len;best=path}}
  const dark=lumHex(pal().paper)<.25;let seq=best.map(i=>cs[i]);const Ls=seq.map(c=>toLab(c)[0]);if(dark?Ls[0]>Ls[n-1]:Ls[0]<Ls[n-1])seq.reverse();
  const Q=seq.map(toLab),step=[0,1,2].map(k=>(Q[n-1][k]-Q[0][k])/Math.max(1,n-1)),nx=[0,1,2].map(k=>Q[n-1][k]+step[k]);let next=fromLab(nx);
  for(let i=0;i<24&&contrastHex(next,pal().paper)<3.2;i++){nx[0]+=dark?.03:-.03;next=fromLab(nx)}
  const k=fatK(n),t=Math.round(2+2*k),g=t>=3?2:1,L=Math.max(1.5,Math.round(t*.6*2)/2),r={seq,next,t,g,L,dotsW:n*t+(n-1)*g};bundleMemo.set(key,r);return r}
function dotsHTML(B){return `<i class="dots" aria-hidden="true" style="--t:${B.t}px;--g:${B.g}px">${B.seq.map(c=>`<b style="--d:${c}"></b>`).join('')}</i>`}
function fitBundle(B,widthPx){if(!widthPx||B.dotsW<=widthPx-4)return B;const n=B.seq.length;let t=B.t,g=B.g;while((n*t+(n-1)*g)>widthPx-4&&(t>2||g>1)){if(g>1)g--;else t--}return Object.assign({},B,{t,g,dotsW:n*t+(n-1)*g})}
/* first: the stretch's first word, which carries the dots */
function markStyle(mode,cs,first,fitW){const n=cs.length;if(!n)return{style:'',fat:false,dots:''};const fat=n>bundleN();
  if(!fat){if(mode==='underline')return{style:`background:${underBg(cs)};padding-bottom:${underPad(n)}px;`,fat,dots:''};if(mode==='wash')return{style:`background:${washBg(cs)};`,fat,dots:''};if(mode==='ink')return{style:`color:${cs[0]};`,fat,dots:''};return{style:'',fat,dots:''}}
  let B=bundleLook(cs);if(first)B=fitBundle(B,fitW);const x0=first?B.dotsW+3:0,yo=((B.t-B.L)/2).toFixed(1),dots=first?dotsHTML(B):'',full=`--full:${(mode==='wash'?washBg:underBg)(B.seq)};--fp:${underPad(n)}px;`;
  if(mode==='underline')return{style:`--fat:linear-gradient(${B.next},${B.next}) ${x0}px calc(100% - ${yo}px)/100% ${B.L}px no-repeat;--fatp:${B.t+1}px;${full}`,fat,dots};
  if(mode==='wash')return{style:`--fat:linear-gradient(${rgba(B.next,.26)},${rgba(B.next,.26)});--fatp:${first?B.t+1:0}px;${full}`,fat,dots};
  if(mode==='ink'){const per=n*30;return{style:`--ink:${B.next};--wt:${Math.round(500+250*fatK(n))};--fatp:${first?B.t+1:0}px;--grad:repeating-linear-gradient(90deg,${B.seq.map((c,i)=>`${c} ${i*30}px`).join(',')},${B.seq[0]} ${per}px);--per:${per}px;`,fat,dots}}
  return{style:'',fat:false,dots:''}}
function spaceHTML(st,a,b,mk,run){let style='';
  if(prefs.space==='dilate'&&!proseOn()){const d=Math.max(0,b.at-a.at),x=clamp(Math.log2(Math.max(1,d/260))*.32,0,3.2);if(x>.02)style+=`padding-left:${x.toFixed(2)}em;`}
  let cls='sp';if(mk.mode==='underline'||mk.mode==='wash'){const sh=wordTags(st,a).filter(T=>b.g.has(T.id));if(sh.length){const m=markStyle(mk.mode,sh.map(mk.c),false);style+=m.style;if(m.fat)cls+=' fat'}}
  return `<span class="${cls}"${run?` data-run="${run}"`:''}${style?` style="${style}"`:''}> </span>`}
/* bookends: the opening is a column of the dots, the closing a corner in the implied next colour */
function bkFat(cs,side,run){const B=bundleLook(cs),n=cs.length;
  if(side==='s'){const t=2,g=1,rows=Math.max(1,Math.min(n,Math.floor(13/(t+g))));return `<i class="bk fat s" data-run="${run}" style="--t:${t}px;--g:${g}px;--rows:${rows}"><span class="dg">${B.seq.map(c=>`<b style="--d:${c}"></b>`).join('')}</span></i>`}
  return `<i class="bk fat e" data-run="${run}" style="--c:${B.next};--bt:${(1.5+2*fatK(n)).toFixed(1)}px"></i>`}
const wfont=()=>`400 ${prefs.lfs}px "${(themeNow()&&themeNow().font)||'Inter'}", system-ui, sans-serif`;
function blockHTML(st,B,set,mk,arrive,respIn){
  const ws=B.ws,out=[],vis=id=>!set||set.has(id),pbT=PB.on?PB.T:0,fadeW=PB.on?700*PB.sp:0,BN=bundleN(),fatOf=x=>!!x&&!x.x&&wordTags(st,x).length>BN;let prev=null,n=0,run=null,rk=0;
  for(let j=0;j<ws.length;j++){const id=ws[j];
    if(!vis(id)){let r=j;while(r<ws.length&&!vis(ws[r]))r++;
      if(r<ws.length){const lead=ws.slice(Math.max(j,r-3),r).map(x=>{const w=st.W.get(x);return w.x?'○':esc(w.cr?w.cr.t:w.t)});out.push(`<span class="ell">${n?' … ':'… '}</span><span class="lead">${lead.join(' ')}</span> `)}
      else out.push('<span class="ell"> …</span>');
      prev=null;j=r-1;continue}
    const w=st.W.get(id),tags=wordTags(st,w),pw=j>0&&vis(ws[j-1])?st.W.get(ws[j-1]):null,nw=j<ws.length-1&&vis(ws[j+1])?st.W.get(ws[j+1]):null;
    /* a bundled stretch: consecutive words each carrying more tags than the bundle size; hovering any of them spreads it out */
    const fat=fatOf(w),pfat=fat&&fatOf(pw),nfat=fat&&fatOf(nw);if(fat&&!pfat){run=`r${B.id}-${j}`;rk=0}const myRun=fat?run:null;
    if(prev)out.push(spaceHTML(st,prev,w,mk,fat&&pfat?myRun:null));
    let pre='',post='',style='',cls=w.x?'ck':'w';
    if(mk.mode==='bookend'){const ix=fat?` ix" data-run="${myRun}`:'';for(const T of tags){if(!pw||!pw.g.has(T.id))pre+=`<i class="bk s${ix}" style="--c:${mk.c(T)}"></i>`;if(!nw||!nw.g.has(T.id))post=`<i class="bk e${ix}" style="--c:${mk.c(T)}"></i>`+post}
      if(fat){const cs=tags.map(mk.c);if(!pfat)pre=bkFat(cs,'s',myRun)+pre;if(!nfat)post+=bkFat(cs,'e',myRun)}}
    let dots='';if(mk.mode!=='bookend'&&tags.length&&!w.x){const first=fat&&!pfat,m=markStyle(mk.mode,tags.map(mk.c),first,first&&!nfat?mmWidth(w.cr?w.cr.t:w.t,wfont()):0);style+=m.style;if(m.fat)cls+=' fat';if(m.dots){cls+=' r0';dots=m.dots}}
    if(fat)style+=`--k:${rk++};`;
    if(arrive)style+=`--i:${Math.min(n,60)};`;
    if(w.st)cls+=' st';if(w.it)cls+=' it';if(w.cr&&!w.x)cls+=' cr';
    if(PB.on&&pbT-w.at<fadeW){cls+=' nw';style+=`opacity:${clamp((pbT-w.at)/fadeW,.15,1).toFixed(2)};`}
    if(V.pinW===id)cls+=' ins';
    const sa=style?` style="${style}"`:'';
    const ra=myRun?` data-run="${myRun}"`:'';
    if(w.td&&!w.x){const on=w.ck&&w.ck.v;pre=`<button class="ck td${on?' on':''}" data-w="${id}" type="button" aria-pressed="${on?'true':'false'}" aria-label="${on?'done':'open'} to-do"></button>`+pre}
    if(w.x){const on=w.ck&&w.ck.v;out.push(pre+`<button class="${cls}${on?' on':''}" data-w="${id}"${ra} type="button" aria-pressed="${on?'true':'false'}" aria-label="${on?'done':'open'} task"${sa}></button>`+post)}
    else out.push(pre+`<span class="${cls}" data-w="${id}"${ra}${sa}>${esc(w.cr?w.cr.t:w.t)}${dots}</span>`+post);
    prev=w;n++}
  return `<div class="blk${B.hd?' hd':''}${st.bo.length>160&&!set?' big':''}${arrive?' arrive':''}${respIn?' resp':''}${V.flash===B.id?' flash':''}${V.inked===B.id?' inked':''}" data-b="${B.id}" style="--ind:${B.ind||0};--nl:${B.nl||0}"><span class="bt">${hm(B.at)}</span>${out.join('')}</div>`}
/* the log is redrawn by parts: each paragraph, day line, gap and fold keeps its element while its markup is unchanged,
   so a long log only rebuilds what moved. parts is a flat list: key, markup, key, markup… */
const LPK=new Map();
function patchLog(box,parts){const want=[],seen=new Set(),tpl=document.createElement('template');
  for(let i=0;i<parts.length;i+=2){const k=parts[i],html=parts[i+1];if(seen.has(k))continue;seen.add(k);const old=LPK.get(k);
    if(old&&old.h===html&&old.el.parentElement===box&&!old.el.querySelector('.fz')){want.push(old.el);continue}
    tpl.innerHTML=html;const el=tpl.content.firstElementChild;if(!el)continue;el.dataset.k=k;LPK.set(k,{h:html,el});want.push(el)}
  for(const k of [...LPK.keys()])if(!seen.has(k))LPK.delete(k);
  let cur=box.firstElementChild;
  for(const el of want){if(cur===el){cur=cur.nextElementSibling;continue}box.insertBefore(el,cur)}
  while(cur){const nx=cur.nextElementSibling;cur.remove();cur=nx}
  /* anything else inside the box (text nodes, strays) goes */
  for(const n of [...box.childNodes])if(n.nodeType!==1)n.remove()}
function renderLog(){
  const st=VIEW(),box=$('#logc'),log=$('#log'),atEnd=V.scrollEnd||log.scrollHeight-log.scrollTop-log.clientHeight<60,prose=proseOn();V.scrollEnd=false;
  {const lw=$('#livew');if(lw&&lw.parentElement!==$('#logi'))$('#logi').append(lw)}
  const set=curSet(st),mk=markCtx(st),parts=[],respTo=new Set([...st.L.values()].filter(L=>!L.del).map(L=>L.to));
  if(SAMPLE&&!PB.on)parts.push('ban',`<div class="banner">sample log, made from the LOG feature list · the sample is not kept, but what you write here waits and comes with you <button class="ghost" type="button" data-act="own">start your own</button></div>`);
  let lastDay=null,lastAt=null,om=[],omB=0,shown=0,blocks=0,folded=0,elN=0;
  const flushOm=()=>{if(!om.length)return;folded+=om.length;const L=clamp(Math.ceil(om.length/60),1,4);parts.push('e'+(++elN),`<div class="el" style="--l:${L}" role="button" tabindex="0" aria-label="${om.length} words folded"><div class="el-t">${esc(om.slice(0,420).join(' '))}${om.length>420?' …':''}</div><span class="el-n">${plural(om.length,'word')} folded${omB>1?' · '+omB+' blocks':''}</span></div>`);om=[];omB=0};
  /* on a phone the log is for capture: only the last three days are drawn; the rest shows on a computer */
  const since=MOBILE&&!SAMPLE?Date.now()-3*864e5:0;if(since&&st.bo.some(b=>{const B=st.B.get(b);return B&&B.ws.length&&B.at<since}))parts.push('old','<div class="banner">the last three days · older writing shows on a computer</div>');
  for(const bid of st.bo){
    if(!PB.on&&bid===ACT.b&&!prose)continue;let B=st.B.get(bid);if(!B||!B.ws.length)continue;if(since&&B.at<since&&bid!==ACT.b)continue;if(prose&&!PB.on&&bid===ACT.b&&!editorOn())B=Object.assign({},B,{ws:B.ws.filter(id=>!ACT.ids.includes(id))});
    const vis=set?B.ws.filter(id=>set.has(id)):B.ws;
    if(!vis.length&&!(prose&&bid===ACT.b)){for(const id of B.ws){const w=st.W.get(id);om.push(w.x?'○':(w.cr?w.cr.t:w.t))}omB++;continue}
    flushOm();
    const dk=dayKey(B.at);if(dk!==lastDay){if(!prose)parts.push('d'+dk,`<div class="day" data-at="${B.at}">${esc(dayName(B.at))}</div>`);lastDay=dk}
    else if(!prose&&prefs.gaps&&!set&&lastAt&&B.at-lastAt>20*6e4)parts.push('g'+bid,`<div class="gap">${span(B.at-lastAt)}</div>`);
    if(B.ws.length)lastAt=st.W.get(B.ws[B.ws.length-1]).at;
    parts.push('b'+bid,blockHTML(st,B,set,mk,V.arrive===bid,respTo.has(bid)));shown+=vis.length;blocks++}
  flushOm();
  if(!blocks&&!folded)parts.push('empty',set?`<p class="empty">nothing in the log answers this filter.</p>`:`<p class="empty">the log is empty. the page below is waiting.</p>`);
  box.className='mk-'+mk.mode;V.xpRun=null;patchLog(box,parts);
  if(prose&&!PB.on){const cur=box.querySelector(`.blk[data-b="${ACT.b}"]`);if(cur)cur.append($('#livew'));if(editorOn()){edPlace();edWet()}}V.arrive=null;V.flash=null;V.inked=null;V.lastDay=lastDay;V.lastAt=lastAt;if(inlineMode())pxGo();
  $('#qn').textContent=set?`${plural(shown,'word')}${blocks?' · '+plural(blocks,'block'):''}`:(st.order.length?plural(st.order.length,'word'):'');
  drawLinks(st,set);restoreSel();selDraw();mmMeasure();mmGo();
  if(atEnd)log.scrollTop=log.scrollHeight;
}
function drawLinks(st,set){
  const svg=$('#links'),hh=$('#logc').offsetHeight;svg.setAttribute('height',hh);svg.style.height=hh+'px';
  const Ls=[...st.L.values()].filter(L=>!L.del),qn=(V.q.match(/^↳(\d+)$/)||[])[1];let k=0;const out=[];const top0=$('#logi').getBoundingClientRect().top;
  for(const L of Ls){
    const src=L.from.map(id=>$(`#logc [data-w="${id}"]`)).find(Boolean),dst=$(`#logc .blk[data-b="${L.to}"]`);if(!src&&!dst)continue;
    const yOf=el0=>{const el=el0.closest('.blk.big')||el0,r=el.getBoundingClientRect();return el.classList.contains('blk')?r.top-top0+13:r.top-top0+r.height/2};
    const x=Math.max(4,26-(k%4)*6),edge=33;k++;let d,lab;
    if(src&&dst){const y1=yOf(src),y2=yOf(dst);d=`M${edge} ${y1}H${x}V${y2}H${edge}`;lab=`<text x="${x-3}" y="${(y1+y2)/2}" text-anchor="end" dominant-baseline="middle">${L.n}</text>`}
    else if(src){const y=yOf(src);d=`M${edge} ${y}H${x}V${y+12}`;lab=`<circle cx="${x}" cy="${y+14}" r="1.5" fill="currentColor"/>`}
    else{const y=yOf(dst);d=`M${x} ${y-12}V${y}H${edge}`;lab=''}
    out.push(`<g data-l="${L.n}" class="${qn==L.n?'on':''}"><path class="hit" d="${d}"/><path d="${d}"/>${lab}</g>`)}
  svg.innerHTML=out.join('');
}
$('#links').addEventListener('click',e=>{const g=e.target.closest('g[data-l]');if(g)setQ(V.q==='↳'+g.dataset.l?'':'↳'+g.dataset.l)});
$('#logc').addEventListener('click',e=>{
  const a=e.target.closest('[data-act]');if(a&&a.dataset.act==='own'){leaveSample();return}
  const el=e.target.closest('.el');if(el){el.classList.toggle('open');return}
  const ck=e.target.closest('.ck');if(ck&&!PB.on){const w=S.W.get(ck.dataset.w);if(!w)return;const v=w.ck&&w.ck.v?0:1,prev=w.ck?w.ck.v:0;act(v?'done':'open again',[['x',{w:w.id,v}]],[['x',{w:w.id,v:prev}]]);sound('tick');return}
  const sp=e.target.closest('.w');if(sp&&getSelection().isCollapsed&&!PB.on){const id=sp.dataset.w;if(V.selClick&&!$('#sel').hidden&&V.selW.length===1&&V.selW[0]===id){closeSel();return}
    /* one word opens the same menu as many: its record on top, the same row of actions below */
    closeInsp();V.selBase=null;openSel([id],sp);V.selClick=true;selDraw()}
});
$('#logc').addEventListener('keydown',e=>{const el=e.target.closest('.el');if(el&&(e.key==='Enter'||e.key===' ')){e.preventDefault();el.classList.toggle('open')}});
/* spreading a bundle: every element of the hovered stretch takes the expanded look together */
function spread(r){if(r===V.xpRun)return;if(V.xpRun)$$(`#logc [data-run="${V.xpRun}"]`).forEach(x=>x.classList.remove('xp'));V.xpRun=r||null;if(r)$$(`#logc [data-run="${r}"]`).forEach(x=>x.classList.add('xp'))}
$('#logc').addEventListener('pointerover',e=>{const el=e.target.closest&&e.target.closest('[data-run]');spread(el?el.dataset.run:null)});
$('#logc').addEventListener('pointerleave',()=>spread(null));
/* hovering a word no longer opens a card: its time goes to the side line and its tags light in the sidebar. A click still opens the full card */
$('#log').addEventListener('scroll',()=>{if(!$('#insp').hidden&&!V.pinW)closeInsp()},{passive:true});
/* hovering a word, before any click: its place and time on the side line, and its tags lit in the same wash the word takes */
V.hw=null;let echoT=0;
function hoverEcho(id){clearTimeout(echoT);if(id===V.hw)return;V.hw=id;MM.word=id;mmGo();echoTags()}
function echoTags(){const id=V.hw,st=VIEW(),w=id&&st.W.get(id);$$('.side .tc.hv,.side .tc.hvv').forEach(c=>c.classList.remove('hv','hvv'));$('#tags').classList.toggle('echo',!!w);if(!w){echoPeek(false);return}
  const via=new Set();for(const T of liveTags(st))if(!w.g.has(T.id)&&(T.def||T.grp||(T.sub||[]).length)&&tagSet(st,T,new Set()).has(w.id))via.add(T.id);
  for(const c of $$('.side .tc[data-g]')){const g=c.dataset.g;if(w.g.has(g))c.classList.add('hv');else if(via.has(g))c.classList.add('hvv')}
  for(const c of $$('#sets .tc[data-sys]')){const set=sysSet(st,c.dataset.n.toLowerCase());if(set&&set.has(w.id))c.classList.add('hvv')}
  echoPeek(true)}
/* when lit tags cannot be seen (the tags panel shut, their section folded, or scrolled out of view), only those tags come forward,
   in a small strip where the panel is; nothing else in the panel opens or moves */
const PK={on:false,t:0};
function echoPeek(active){clearTimeout(PK.t);if(!active){PK.t=setTimeout(peekEnd,380);return}
  const st=VIEW(),side=$('#tags'),closed=$('#app').dataset.tags==='closed',lit=$$('#pinned .tc.hv,#pinned .tc.hvv,#tlist .tc.hv,#tlist .tc.hvv');
  const sr=side.getBoundingClientRect();let below=0,above=0;
  const unseen=closed?lit:lit.filter(c=>{const d=c.closest('details');if(d&&!d.open){below++;return true}const r=c.getBoundingClientRect();if(r.top>sr.bottom-6){below++;return true}if(r.bottom<sr.top+6){above++;return true}return false});
  if(!unseen.length){peekEnd();return}
  let el=$('#peek');if(!el){el=h('div',{id:'peek','aria-hidden':'true'});$('.body').append(el)}
  const items=unseen.map(c=>({T:st.T.get(c.dataset.g),hv:c.classList.contains('hv')})).filter(x=>x.T).sort((a,b)=>b.hv-a.hv);
  el.replaceChildren(h('b',{class:'pkh'},closed?'on this word':above>below?'also on this word, above':'also on this word, below'),...items.map(({T,hv})=>h('div',{class:'pkc '+(hv?'hv':'hvv'),style:`--c:${tagCol(T,st)}`},h('i',{class:'sq'}),h('span',{},T.n),h('small',{},String(tagSet(st,T,new Set()).size)))));
  const br=$('.body').getBoundingClientRect();el.classList.toggle('closed',closed);
  if(closed){const m=$('#mini'),mr=m&&m.getBoundingClientRect();el.style.left=(mr&&mr.left-br.left<120?Math.round(mr.right-br.left+12):8)+'px';el.style.top='calc(12px + var(--below,0px))';el.style.bottom='auto';el.style.width='auto'}
  else{el.style.left=Math.round(sr.left-br.left+10)+'px';el.style.width=Math.round(side.clientWidth-20)+'px';if(above>below){el.style.top='8px';el.style.bottom='auto'}else{el.style.top='auto';el.style.bottom='8px'}}
  PK.on=true;requestAnimationFrame(()=>el.classList.add('on'))}
function peekEnd(){PK.on=false;const el=$('#peek');if(el)el.classList.remove('on')}
$('#logc').addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const sp=e.target.closest('.w,.ck');if(sp&&sp.dataset.w)hoverEcho(sp.dataset.w)});
$('#logc').addEventListener('pointerout',e=>{if(e.pointerType!=='mouse')return;const to=e.relatedTarget&&e.relatedTarget.closest&&e.relatedTarget.closest('#logc .w,#logc .ck');if(to)return;clearTimeout(echoT);echoT=setTimeout(()=>hoverEcho(null),90)});

/* ---------- a word's own record: shown only when asked for ---------- */
function place(pop,r,below=true){pop.hidden=false;const W=pop.offsetWidth,H=pop.offsetHeight,vw=innerWidth,vh=(visualViewport?visualViewport.height:innerHeight);
  let x=clamp(r.left,10,vw-W-10),y=below?r.bottom+8:r.top-H-8;if(y+H>vh-10)y=r.top-H-8;if(y<10)y=Math.min(vh-H-10,r.bottom+8);pop.style.left=x+'px';pop.style.top=Math.max(10,y)+'px'}
function openInsp(id,anchor,pin){
  const st=VIEW(),w=st.W.get(id);if(!w)return;const pop=$('#insp');V.pinW=pin?id:null;$$('#logc .ins').forEach(x=>x.classList.remove('ins'));if(pin&&anchor)anchor.classList.add('ins');
  const kids=[h('div',{class:'t'},hms(w.at),h('small',{},shortDay(w.at)))];
  if(w.x)kids.push(h('div',{class:'m'},w.ck&&w.ck.v?`done · ${hms(w.ck.at)}`:w.ck?`opened again · ${hms(w.ck.at)}`:'open'));
  if(w.st)kids.push(h('div',{class:'m'},`struck · ${hms(w.sa)}`));
  if(w.cr)kids.push(h('div',{class:'m'},`was “${w.t}” · corrected ${hms(w.cr.at)}`));
  const links=[...st.L.values()].filter(L=>!L.del&&(L.from.includes(id)||L.to===w.b));
  if(links.length)kids.push(h('div',{class:'m'},links.map(L=>(L.to===w.b?'answers ':'answered in ')+'↳'+L.n).join(' · ')));
  const tags=wordTags(st,w).concat([...w.g].map(g=>st.T.get(g)).filter(T=>T&&!T.del&&T.hid));
  if(tags.length)kids.push(h('div',{class:'tgs'},tags.map(T=>{const b=h('button',{class:'chip',type:'button',style:`--c:${tagCol(T,st)}`,'aria-label':`remove ${T.n}`},h('i',{class:'sw',style:`--c:${tagCol(T,st)}`}),T.n,PB.on?null:h('span',{class:'x'},'×'));if(!PB.on)b.addEventListener('click',()=>{untagWords(T.id,[id]);openInsp(id,null,true)});return b})));
  else kids.push(h('div',{class:'m'},'no tags · a floater'));
  if(!PB.on&&pin){const acts=h('div',{class:'acts'});
    if(!w.x){const cb=h('button',{class:'ghost',type:'button'},'correct');cb.addEventListener('click',()=>{const f=h('div',{class:'field'},h('input',{value:w.cr?w.cr.t:w.t,'aria-label':'corrected word',maxlength:'80'}));acts.replaceWith(f);const inp=f.firstChild;inp.focus();inp.select();
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){const v=inp.value.trim().replace(/\s+/g,'');if(v&&v!==(w.cr?w.cr.t:w.t)){const prev=w.cr?w.cr.t:null;act('corrected · '+v,[['c',{w:id,t:v===w.t?null:v}]],[['c',{w:id,t:prev}]])}closeInsp()}if(e.key==='Escape')closeInsp()})});acts.append(cb)}
    const sb=h('button',{class:'ghost',type:'button'},w.st?'unstrike':'strike');sb.addEventListener('click',()=>{if(w.st)act('unstruck',[['us',{w:id}]],[['s',{w:id}]]);else act('struck',[['s',{w:id}]],[['us',{w:id}]]);closeInsp()});acts.append(sb);
    const tb=h('button',{class:'ghost',type:'button'},'tag');tb.addEventListener('click',()=>{closeInsp();openSel([id],anchor||$(`#logc [data-w="${id}"]`))});acts.append(tb);
    kids.push(acts)}
  pop.replaceChildren(...kids);const a=anchor||$(`#logc [data-w="${id}"]`);if(a)place(pop,a.getBoundingClientRect());assignedUI();
}
function closeInsp(){$('#insp').hidden=true;V.pinW=null;setTimeout(assignedUI,0);$$('#logc .ins').forEach(x=>x.classList.remove('ins'))}
$('#insp').addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&!V.pinW)hovT=setTimeout(closeInsp,220)});
$('#insp').addEventListener('pointerenter',()=>clearTimeout(hovT));

/* ---------- selecting words: tag them, strike them, answer them ---------- */
function selWords(){const s=getSelection();if(!s.rangeCount||s.isCollapsed)return[];const r=s.getRangeAt(0),box=$('#logc');if(!box.contains(r.commonAncestorContainer))return[];
  const a=(r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement).closest('.blk'),b=(r.endContainer.nodeType===1?r.endContainer:r.endContainer.parentElement).closest('.blk');
  const blks=$$('.blk',box);let i0=a?blks.indexOf(a):0,i1=b?blks.indexOf(b):blks.length-1;if(i0<0)i0=0;if(i1<0)i1=blks.length-1;
  const out=[];for(let i=i0;i<=i1;i++)for(const el of blks[i].querySelectorAll('[data-w]'))if(r.intersectsNode(el))out.push(el.dataset.w)
  return out}
/* ⌘⇧ (or ctrl+shift) adds another stretch to what is already held, so words far apart can be tagged together */
const caretAt=(x,y)=>{if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(x,y);return r&&{n:r.startContainer,o:r.startOffset}}if(document.caretPositionFromPoint){const p=document.caretPositionFromPoint(x,y);return p&&{n:p.offsetNode,o:p.offset}}return null};
let addSel=null;
$('#logc').addEventListener('mousedown',e=>{if(e.button)return;if(!((e.metaKey||e.ctrlKey)&&e.shiftKey)){V.selBase=null;return}e.preventDefault();
  const live=selWords(),held=!$('#sel').hidden?V.selW:[];V.selBase=sortIds([...held,...live]);const a=caretAt(e.clientX,e.clientY);addSel={a,x:e.clientX,y:e.clientY,moved:false};getSelection().removeAllRanges();selDraw()});
document.addEventListener('mousemove',e=>{if(!addSel||!addSel.a)return;if(Math.hypot(e.clientX-addSel.x,e.clientY-addSel.y)>3)addSel.moved=true;const b=caretAt(e.clientX,e.clientY);if(b)try{getSelection().setBaseAndExtent(addSel.a.n,addSel.a.o,b.n,b.o)}catch(_){}});
document.addEventListener('mouseup',e=>{if(!addSel)return;const s0=addSel;addSel=null;if(s0.moved)return;const w=e.target.closest&&e.target.closest('#logc [data-w]');if(!w)return;const id=w.dataset.w,base=V.selBase||[];
  V.selBase=base.includes(id)?base.filter(x=>x!==id):sortIds([...base,id]);if(V.selBase.length){closeInsp();openSel(V.selBase,w)}else closeSel();selDraw()});
/* while ⌘⇧ is held the word menu steps aside, so the text under it can be reached */
const addKeys=e=>{const on=(e.metaKey||e.ctrlKey)&&e.shiftKey;document.body.classList.toggle('adding',on)};
document.addEventListener('keydown',addKeys);document.addEventListener('keyup',addKeys);addEventListener('blur',()=>document.body.classList.remove('adding'));
const heldNow=()=>V.selBase?sortIds([...V.selBase,...selWords()]):selWords();
let selT=0;
document.addEventListener('selectionchange',()=>{selDraw();clearTimeout(selT);selT=setTimeout(()=>{if(PB.on)return;const pop=$('#sel');if(pop.contains(document.activeElement))return;const ids=heldNow();
  if(ids.length){V.selClick=false;closeInsp();const sel=getSelection(),r=sel.rangeCount&&!sel.isCollapsed?sel.getRangeAt(0).getBoundingClientRect():($(`#logc [data-w="${ids[ids.length-1]}"]`)||$('#logc')).getBoundingClientRect();openSel(ids,null,r)}else if(!pop.hidden&&!pop.matches(':hover')&&!V.selClick)closeSel()},140)});
function restoreSel(){if($('#sel').hidden||!V.selW.length||V.selBase||V.selClick||$('#sel').contains(document.activeElement))return;const a=$(`#logc [data-w="${V.selW[0]}"]`),b=$(`#logc [data-w="${V.selW[V.selW.length-1]}"]`);if(!a||!b)return;try{const r=document.createRange();r.setStartBefore(a);r.setEndAfter(b);const s=getSelection();V.restoring=true;s.removeAllRanges();s.addRange(r)}catch(e){}}
function openSel(ids,anchor,rect){
  V.selW=ids;V.selSet=new Set(ids);const st=S,pop=$('#sel'),ws=ids.map(id=>st.W.get(id)).filter(Boolean);if(!ws.length)return;
  const t0=Math.min(...ws.map(w=>w.at)),t1=Math.max(...ws.map(w=>w.at));
  const one=ws.length===1?ws[0]:null,head=one?h('div',{class:'t'},hms(one.at),h('small',{},shortDay(one.at))):h('div',{class:'t'},plural(ws.length,'word'),h('small',{},t0===t1?hms(t0):`${hm(t0)} → ${hm(t1)}${dayKey(t0)!==dayKey(t1)?' · '+shortDay(t1):''}`));
  const rec=[];if(one){const w=one;if(w.x)rec.push(w.ck&&w.ck.v?`done · ${hms(w.ck.at)}`:w.ck?`opened again · ${hms(w.ck.at)}`:'open');if(w.st)rec.push(`struck · ${hms(w.sa)}`);if(w.cr)rec.push(`was “${w.t}” · corrected ${hms(w.cr.at)}`);
    const links=[...st.L.values()].filter(L=>!L.del&&(L.from.includes(w.id)||L.to===w.b));if(links.length)rec.push(links.map(L=>(L.to===w.b?'answers ':'answered in ')+'↳'+L.n).join(' · '));if(!w.g.size)rec.push('no tags · a floater')}
  const inp=h('input',{placeholder:'tag these…','aria-label':'Tag name',autocomplete:'off',autocapitalize:'off',spellcheck:'false',maxlength:'40'}),sug=h('div',{class:'sug',role:'listbox'});
  const have=new Map();for(const w of ws)for(const g of w.g)have.set(g,(have.get(g)||0)+1);
  const pool=[...new Set([...have.keys(),...liveTags().filter(T=>T.pin).sort(byOrd).map(T=>T.id),...recentTags()])].map(g=>st.T.get(g)).filter(T=>T&&!T.del&&!T.def).slice(0,12);
  const chips=h('div',{class:'tgs'},pool.map(T=>{const n=have.get(T.id)||0,b=h('button',{class:'chip',type:'button',style:`--c:${tagCol(T)}`,'aria-pressed':n===ws.length?'true':n?'mixed':'false'},h('i',{class:'sw',style:`--c:${tagCol(T)}`}),T.n);
    b.addEventListener('click',()=>{if(n===ws.length)untagWords(T.id,ids);else tagWords(T.id,ids);sound('tick');reopenSel()});return b}));
  /* the field searches every tag: name start, then the start of any hyphen-part, then anywhere, then letters in order (rlm finds realms-of-etymon).
     Empty, it lists them all: the ones these words carry, then recent ones, then the rest by name */
  let si=0;const tagScore=(n,v)=>{n=n.toLowerCase();if(!v)return 1;if(n===v)return 100;if(n.startsWith(v))return 90-n.length/100;
    const parts=n.split(/[-_.\s]/);if(parts.some(p=>p.startsWith(v)))return 70-n.length/100;const k=n.indexOf(v);if(k>=0)return 50-k/10;
    let j=0,gap=0,last=-1;for(let i=0;i<n.length&&j<v.length;i++)if(n[i]===v[j]){if(last>=0)gap+=i-last-1;last=i;j++}return j===v.length?Math.max(1,30-gap):0};
  const recT=recentTags();
  const opts=()=>{const v=inp.value.trim().toLowerCase(),all=liveTags().filter(T=>!T.def);
    const rank=T=>(have.has(T.id)?2:0)+(recT.includes(T.id)?1:0);
    const ls=all.map(T=>({T,sc:tagScore(T.n,v)})).filter(o=>o.sc>0).sort((a,b)=>v?(b.sc-a.sc)||(rank(b.T)-rank(a.T))||a.T.n.localeCompare(b.T.n):(rank(b.T)-rank(a.T))||a.T.n.localeCompare(b.T.n)).slice(0,200);
    const out=ls.map(o=>({T:o.T,n:o.T.n}));if(v&&!tagByName(v)&&!SYS[v])out.push({nw:cleanName(inp.value),n:cleanName(inp.value)});return out};
  /* a tag held in several groups shows the narrowest one */
  const parentOf=T=>{let best=null;for(const P of liveTags())if(P.sub&&P.sub.includes&&P.sub.includes(T.id)&&(!best||P.sub.length<best.sub.length))best=P;return best};
  const sizeOf=T=>T.sub&&T.sub.length?tagSet(S,T).size:T.m.size;
  const drawSug=()=>{const os=opts();si=clamp(si,0,Math.max(0,os.length-1));if(!sug.dataset.open&&!inp.value.trim()){sug.replaceChildren();return}
    sug.replaceChildren(...os.map((o,i)=>{const n=o.T?have.get(o.T.id)||0:0,P=o.T&&parentOf(o.T),b=h('button',{type:'button',class:i===si?'on':'','aria-pressed':o.T?(n===ws.length?'true':n?'mixed':'false'):'false'},o.T?h('i',{class:'sw',style:`--c:${tagCol(o.T)}`}):h('i',{class:'sw',style:'--c:var(--ink3)'}),h('span',{class:'nm'},o.n),P?h('em',{},P.n):null,h('small',{},o.T?(n===ws.length?'✓ ':n?'– ':'')+String(sizeOf(o.T)):'new'));b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>pick(o));return b}));
    const on=sug.children[si];if(on)on.scrollIntoView({block:'nearest'})};
  /* picking a tag every word already carries takes it off, as the chips do */
  const pick=o=>{if(!o)return;if(o.T&&(have.get(o.T.id)||0)===ws.length){untagWords(o.T.id,ids);sound('tick');inp.value='';reopenSel(true);return}let g=o.T?o.T.id:makeTag(o.nw);if(!g)return;tagWords(g,ids);sound('tick');inp.value='';reopenSel(true)};
  inp.addEventListener('focus',()=>{sug.dataset.open='1';si=0;drawSug()});
  inp.addEventListener('blur',()=>{delete sug.dataset.open;setTimeout(()=>{if(document.activeElement!==inp)drawSug()},120)});
  inp.addEventListener('input',()=>{si=0;drawSug()});
  inp.addEventListener('keydown',e=>{const os=opts();if(e.key==='ArrowDown'){si++;drawSug();e.preventDefault()}else if(e.key==='ArrowUp'){si--;drawSug();e.preventDefault()}else if(e.key==='Tab'&&os[si]&&inp.value.trim()){e.preventDefault();inp.value=os[si].n;si=0;drawSug()}else if(e.key==='Enter'){e.preventDefault();if(/^(\/x|todo|to-do)$/i.test(inp.value.trim())){const b=acts.querySelector('[data-k="todo"]');if(b){b.click();return}}pick(os[si]||os[0])}else if(e.key==='Escape'){closeSel()}});
  /* the actions, drawn rather than named; the name and what it does show underneath while the pointer is on one */
  const acts=h('div',{class:'acts icons'});const say=()=>{};
  const ab=(k,lab,desc,ico,fn)=>{const b=h('button',{class:'ib ib-'+k,type:'button','data-k':k,'aria-label':`${lab}: ${desc}`,'data-tip':`${lab}\n\n${desc}`});b.innerHTML=ico;b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',e=>{tipHide();fn(e)});acts.append(b);return b};
  const unst=ws.filter(w=>!w.st).map(w=>w.id);
  /* correcting belongs to one word: the row gives way to a field holding it */
  if(one&&!one.x)ab('correct','correct','changes the word; the first spelling stays in the record',ICO.correct,()=>{const w=one,f=h('div',{class:'field'},h('input',{value:w.cr?w.cr.t:w.t,'aria-label':'corrected word',maxlength:'80'}));tipHide();acts.replaceWith(f);const inp2=f.firstChild;inp2.focus();inp2.select();
    inp2.addEventListener('keydown',e=>{if(e.key==='Enter'){const v=inp2.value.trim().replace(/\s+/g,'');if(v&&v!==(w.cr?w.cr.t:w.t)){const prev=w.cr?w.cr.t:null;act('corrected · '+v,[['c',{w:w.id,t:v===w.t?null:v}]],[['c',{w:w.id,t:prev}]])}closeSel(true)}if(e.key==='Escape')closeSel(true)})});
  /* a to-do from words already written: the circle goes before the first, the span runs to the last selected */
  const tdHead=ws.find(w=>w.td&&!w.x),tw=ws.filter(w=>!w.x).map(w=>w.id);
  if(tdHead)ab('untodo','not a to-do','takes the circle away; the words stay',ICO.untodo,()=>{const span=[tdHead.id,tdHead.td.to];act('not a to-do',[['td',{ws:span,v:0}]],[['td',{ws:span,v:1}]]);closeSel(true)});
  else if(tw.length)ab('todo','to-do','puts an open circle before these words, to check when done',ICO.todo,()=>{const span=[tw[0],tw[tw.length-1]];act('to-do · '+plural(tw.length,'word'),[['td',{ws:span,v:1}]],[['td',{ws:span,v:0}]]);sound('tick');closeSel(true)});
  if(unst.length)ab('strike','strike','crosses the words out; they stay in the record',ICO.strike,()=>{act('struck · '+plural(unst.length,'word'),unst.map(w=>['s',{w}]),unst.map(w=>['us',{w}]));sound('strike');closeSel(true)});
  else ab('unstrike','unstrike','takes the line back off',ICO.unstrike,()=>{act('unstruck · '+plural(ids.length,'word'),ids.map(w=>['us',{w}]),ids.map(w=>['s',{w}]));closeSel(true)});
  /* italic for the words; heading for the whole paragraphs they sit in */
  {const tw2=ws.filter(w=>!w.x),allIt=tw2.length&&tw2.every(w=>w.it),bs=[...new Set(ws.map(w=>w.b))].filter(b=>S.B.has(b)),allHd=bs.length&&bs.every(b=>S.B.get(b).hd);
    if(tw2.length)ab(allIt?'unitalic':'italic',allIt?'upright':'italic',allIt?'sets the words upright again':'slants the words, for a title, a term, or a voice',allIt?ICO.unitalic:ICO.italic,()=>{const xs=tw2.map(w=>w.id);act((allIt?'upright · ':'italic · ')+plural(xs.length,'word'),[['it',{ws:xs,v:allIt?0:1}]],[['it',{ws:xs.filter(id=>!S.W.get(id).it),v:0}],['it',{ws:xs.filter(id=>S.W.get(id).it),v:1}]]);closeSel(true)});
    if(bs.length)ab(allHd?'unheading':'heading',allHd?'not a heading':'heading',allHd?'returns the paragraph to body text':'sets the whole paragraph as a heading',allHd?ICO.unheading:ICO.heading,()=>{act(allHd?'not a heading':'heading · '+plural(bs.length,'paragraph'),[['hd',{bs,v:allHd?0:1}]],[['hd',{bs,v:allHd?1:0}]]);closeSel(true)})}
  ab('answer','answer','starts a new block, linked back to these words',ICO.answer,()=>{startResp(ids);closeSel(true)});
  /* untag all lives among the tags: a blank tag with a cross; pointing at it marks every tag on these words for removal */
  if(have.size){const ut=h('button',{class:'chip untag',type:'button','aria-label':'untag all: takes every tag off these words'},h('i',{class:'sw'}),h('span',{class:'x'},'×'));
    ut.addEventListener('pointerdown',e=>e.preventDefault());
    ut.dataset.tip='untag all\n\ntakes every tag shown off these words';for(const ev of['pointerenter','focus'])ut.addEventListener(ev,()=>chips.classList.add('rmall'));
    for(const ev of['pointerleave','blur'])ut.addEventListener(ev,()=>chips.classList.remove('rmall'));
    ut.addEventListener('click',()=>{const fwd=[],inv=[];for(const g of have.keys()){const T=S.T.get(g);if(!T||T.def)continue;const rm=ids.filter(id=>T.m.has(id));if(rm.length){fwd.push(['tr',{g,ws:rm}]);inv.push(['ta',{g,ws:rm}])}}if(fwd.length)act('untagged · '+plural(ids.length,'word'),fwd,inv);sound('strike');reopenSel()});chips.append(ut)}
  ab('copy','copy','copies the words as plain text',ICO.copy,()=>{const txt=ws.map(w=>w.x?(w.ck&&w.ck.v?'●':'○'):(w.cr?w.cr.t:w.t)).join(' ');navigator.clipboard&&navigator.clipboard.writeText(txt).then(()=>toast('copied'),()=>toast('copy refused'))});
  pop.replaceChildren(head,...rec.map(t=>h('div',{class:'m'},t)),h('div',{class:'field',style:'margin-top:6px'},inp),sug,chips,acts);
  const r=rect||(anchor&&anchor.getBoundingClientRect());if(r)place(pop,r);assignedUI();V.selFocus&&(inp.focus(),V.selFocus=false);
}
function reopenSel(focus){if(!V.selW.length)return;V.selFocus=!!focus;const pop=$('#sel'),r={left:parseFloat(pop.style.left)||0,top:parseFloat(pop.style.top)-8,bottom:parseFloat(pop.style.top)-8};requestAnimationFrame(()=>{renderLog();openSel(V.selW,null,{left:r.left,top:r.top,bottom:r.bottom})})}
function closeSel(clear){$('#sel').hidden=true;V.selClick=false;V.selW=[];V.selSet=null;V.selBase=null;selDraw();assignedUI();if(clear){const s=getSelection();s.removeAllRanges()}}
/* the selection, drawn in Temple's marks: one band per line, whole words only, since words are what get tagged */
const SV={pool:[],on:false,timer:0,raf:0};
function drawSel(){SV.raf=0;const box=$('#selv'),logi=$('#logi');logi.dataset.hl=V.pvHl||prefs.hl||'ember';
  $$('#logc .sl').forEach(e=>e.classList.remove('sl'));
  let ids=PB.on?[]:heldNow();if(!ids.length&&!PB.on&&!$('#sel').hidden)ids=V.selW;if(!ids.length&&V.pvSel)ids=V.pvSel;ids=sortIds(ids);const oi=ordIdx(S);let pv=-9;
  if(!ids.length){if(SV.on){SV.on=false;box.classList.remove('on','fresh');clearInterval(SV.timer)}return}
  const L=logi.getBoundingClientRect(),lines=[],map=ids.length>120?new Map($$('#logc [data-w]').map(e=>[e.dataset.w,e])):null;
  ids.forEach((id,k)=>{const el=map?map.get(id):$(`#logc [data-w="${id}"]`);if(!el)return;el.classList.add('sl');el.style.setProperty('--k',k%13);
    const ix=oi.get(id),cont=ix===pv+1;pv=ix;
    for(const r of el.getClientRects()){if(r.width<1||r.height<4)continue;const cy=(r.top+r.bottom)/2,ln=lines[lines.length-1];
      if(ln&&cont&&Math.abs(ln.cy-cy)<r.height*.5){ln.l=Math.min(ln.l,r.left);ln.r=Math.max(ln.r,r.right);ln.t=Math.min(ln.t,r.top);ln.b=Math.max(ln.b,r.bottom)}else lines.push({cy,l:r.left,r:r.right,t:r.top,b:r.bottom})}});
  while(SV.pool.length<lines.length){const d=h('div',{class:'band'});box.prepend(d);SV.pool.push(d)}
  SV.pool.forEach((d,i)=>{const ln=lines[i];if(!ln){d.classList.remove('u');return}d.classList.add('u');const x=Math.floor(ln.l-L.left-3),y=Math.floor(ln.t-L.top-2);
    d.style.left=x+'px';d.style.top=y+'px';d.style.width=(Math.ceil(ln.r-L.left+3)-x)+'px';d.style.height=(Math.ceil(ln.b-L.top+2)-y)+'px'});
  if(!SV.on){SV.on=true;box.classList.add('on','fresh');setTimeout(()=>box.classList.remove('fresh'),320);clearInterval(SV.timer);SV.timer=setInterval(spark,240)}}
function selDraw(){if(!SV.raf)SV.raf=requestAnimationFrame(drawSel)}
function spark(){const hl=V.pvHl||prefs.hl||'ember';if(reduced||!SV.on||(hl!=='ember'&&hl!=='drift'))return;if(Math.random()>(hl==='ember'?.55:.3)||$$('#selv .spk').length>14)return;
  const bs=SV.pool.filter(d=>d.classList.contains('u'));if(!bs.length)return;const d=bs[Math.floor(Math.random()*bs.length)];
  const s=h('i',{class:'spk'+(hl==='drift'?' dr':''),style:`left:${Math.round(d.offsetLeft+Math.random()*d.offsetWidth)}px;top:${Math.round(d.offsetTop+1+Math.random()*4)}px`});s.addEventListener('animationend',()=>s.remove());$('#selv').append(s)}
const recentTags=()=>{const out=[];for(let i=EV.length-1;i>=0&&out.length<8;i--){const e=EV[i];if(e.k==='ta'&&!out.includes(e.g))out.push(e.g)}return out};
const byOrd=(a,b)=>(a.ord??1e9)-(b.ord??1e9)||a.ix-b.ix;

/* ---------- answering: an earlier stretch of text, held open while the reply is written ---------- */
function startResp(ids){V.resp={ids,text:ids.map(id=>{const w=S.W.get(id);return w?(w.x?'○':(w.cr?w.cr.t:w.t)):''}).join(' ')};V.scrollEnd=true;changed(CH.LOG|CH.ACT);focusIn()}
function endResp(){V.resp=null;V.scrollEnd=true;changed(CH.LOG|CH.ACT)}

/* ---------- the left panel: pinned tags, all tags, sets, links ---------- */
function pieSVG(n,d){if(!n)return null;const s=14,r=6,c=7,ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('width',s);svg.setAttribute('height',s);svg.setAttribute('viewBox',`0 0 ${s} ${s}`);svg.classList.add('pie');
  const P=pal();let html=`<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${P.ink3}" stroke-width="1"/>`;
  if(n<=16){for(let i=0;i<n;i++){const a0=-Math.PI/2+i/n*Math.PI*2,a1=-Math.PI/2+(i+1)/n*Math.PI*2;if(i<d){const lg=a1-a0>Math.PI?1:0;html+=n===1?`<circle cx="${c}" cy="${c}" r="${r}" fill="${P.ink}"/>`:`<path d="M${c} ${c}L${c+r*Math.cos(a0)} ${c+r*Math.sin(a0)}A${r} ${r} 0 ${lg} 1 ${c+r*Math.cos(a1)} ${c+r*Math.sin(a1)}Z" fill="${P.ink}"/>`}
    if(n>1)html+=`<line x1="${c}" y1="${c}" x2="${c+r*Math.cos(a0)}" y2="${c+r*Math.sin(a0)}" stroke="${P.paper}" stroke-width="1"/>`}}
  else{const f=d/n,a1=-Math.PI/2+f*Math.PI*2;if(f>=1)html+=`<circle cx="${c}" cy="${c}" r="${r}" fill="${P.ink}"/>`;else if(f>0)html+=`<path d="M${c} ${c}L${c} ${c-r}A${r} ${r} 0 ${f>.5?1:0} 1 ${c+r*Math.cos(a1)} ${c+r*Math.sin(a1)}Z" fill="${P.ink}"/>`}
  svg.innerHTML=html;const t=document.createElementNS(ns,'title');t.textContent=`${d} of ${n} done`;svg.prepend(t);return svg}
function taskCount(st,set){const own=tasks(st).own,cs=new Set();for(const id of set){const c=own.get(id);if(c)cs.add(c)}let d=0;for(const c of cs){const w=st.W.get(c);if(w.ck&&w.ck.v)d++}return[cs.size,d]}
const LOCK='<svg class="tg-lk" viewBox="0 0 9 10" aria-hidden="true"><rect x="1" y="4" width="7" height="6" fill="currentColor"/><path d="M2.5 4V2.6a2 2 0 0 1 4 0V4" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
/* every tag is a card, as in the builder: colour square, name, count, its share of the log, what it holds */
V.msel=new Set();
function tagCard(st,T,qn,sys){
  const name=sys?T:T.n,lo=name.toLowerCase(),set=sys?sysSet(st,lo):tagSet(st,T,new Set()),c=sys?pal().ink2:tagCol(T,st),N=Math.max(1,st.order.length);
  const q=qn.neg.has(lo)?'neg':qn.or.has(lo)?'or':qn.pos.has(lo)?'on':'';
  const el=h('div',{class:'bc tc'+(q?' q-'+q:'')+(!sys&&T.hid?' hid':'')+(!sys&&T.def?' def':'')+(V.msel.has(lo)?' msel':''),'data-n':name,'data-g':sys?null:T.id,'data-sys':sys?'':null,style:`--c:${c};--pxb:${pxEdge(c)}`,role:'button',tabindex:'0','aria-label':`${name}, ${plural(set.size,'word')}`});
  const ctl=h('span',{class:'bctl'});
  if(q)ctl.append(h('b',{class:'qb',title:q==='neg'?'in the filter as not':q==='or'?'in the filter as any of':'in the filter'},q==='neg'?'¬':q==='or'?'∪':'∩'));
  if(!sys&&T.lock)ctl.insertAdjacentHTML('beforeend',LOCK);
  const subsN=!sys?liveSubs(T,st).length+(T.grp?defLeaves(T.grp):0):0,complex=!sys&&!!(T.def||subsN),open=complex&&GR.g===T.id;
  if(complex){const nEl=T.def?defLeaves(T.def):0,x=h('button',{class:'tg-x',type:'button','aria-expanded':String(!!open),'aria-label':`show what ${name} is made of`,title:'hover to open · tap to keep open'},open?'▾':'▸',h('small',{},String(nEl+subsN)));
    x.addEventListener('click',e=>{e.stopPropagation();grToggle(el,T.id)});ctl.append(x)}
  if(!sys){const m=h('button',{class:'tg-m',type:'button','aria-label':`edit ${name}`,title:'edit'},'···');m.addEventListener('click',e=>{e.stopPropagation();openTagEdit(T.id,el)});ctl.append(m)}
  const[n,d]=sys?[0,0]:taskCount(st,set),pie=pieSVG(n,d);if(pie)pie.addEventListener('click',e=>{e.stopPropagation();setQ(`${name} ∩ (open ∪ done)`)});
  const draft=!sys&&V.draft===T.id;if(draft)el.classList.add('draft');if(!sys&&V.fresh===T.id)el.classList.add('fresh');
  if(pie)ctl.prepend(pie);if(complex){el.classList.add('cxg');el.append(cornerGlyph(st,T))}
  el.append(draft?draftInput(T):h('span',{class:'bn'},sys?`${SYS[lo]} ${name}`:name),ctl,h('span',{class:'bct','aria-hidden':'true',title:plural(set.size,'word')},String(set.size)));
  el.append(dzEl());
  /* delete, from the card itself: a cross on hover, then a plain question before anything goes */
  if(!sys&&!draft&&!PB.on){const x=h('button',{class:'tdel',type:'button','aria-label':`delete ${name}`,title:'delete this tag'},'×');
    x.addEventListener('click',e=>{e.stopPropagation();if(el.querySelector('.tconf'))return;const yes=h('button',{type:'button',class:'y'},'delete'),no=h('button',{type:'button',class:'n'},'keep');
      const conf=h('div',{class:'tconf',role:'alertdialog','aria-label':`delete ${name}?`},h('span',{title:`delete ${name}?`},'delete ',h('b',{},name),'?',h('small',{},T.def?'its parts stay · undo brings it back':'its words stay · undo brings it back')),h('span',{class:'yn'},yes,no));
      conf.addEventListener('pointerdown',e=>e.stopPropagation());conf.addEventListener('click',e=>e.stopPropagation());
      yes.addEventListener('click',()=>{if(GR.g===T.id)grClose(true);delTag(T.id);sound('strike')});no.addEventListener('click',()=>{conf.remove();el.classList.remove('confirming')});
      el.classList.add('confirming');el.append(conf);no.focus()});el.append(x)}
  el.addEventListener('pointerdown',e=>{if(e.target.closest('button,.pie,.subs,.cin,.tconf'))return;if((e.metaKey||e.ctrlKey)&&e.shiftKey)return;
    const many=V.msel.has(lo)&&V.msel.size>1,els=many?$$('.side .tc.msel'):[el];
    const list=els.map(x=>({v:x.dataset.n,g:x.dataset.g||null,c:x.style.getPropertyValue('--c'),sys:x.hasAttribute('data-sys')}));
    dgArm(e,{k:'tags',list,els},{el,hold:true,onHold:()=>qToggle(name,'not')})});
  el.addEventListener('click',e=>{if(eaten()||e.target.closest('button,.pie,.subs,.cin,.tconf'))return;if((e.metaKey||e.ctrlKey)&&e.shiftKey){msToggle(lo,el);return}qToggle(name,e.altKey?'not':e.shiftKey?'or':'and')});
  el.addEventListener('keydown',e=>{if(e.target!==el)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();qToggle(name,'and')}});
  el.addEventListener('contextmenu',e=>{e.preventDefault();if(e.target.closest('.cin'))return;if(!DG.on)qToggle(name,'not')});
  el.addEventListener('pointerenter',e=>{if(e.pointerType!=='mouse')return;MM.hover=name;mmGo();litLater(set,c);if(!sys){superHint(T.id);if(complex)subHint(T.id)}if(!complex&&GR.g&&GR.card!==el&&!GR.pinned&&!DG.on)grLater(140)});
  if(complex)el.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')grArm(el,T.id,e)});
  el.addEventListener('pointerleave',e=>{litLater(null);if(MM.hover===name){MM.hover=null;mmGo()}if(!sys){superHint(null);subHint(null)}if(el.querySelector('.tconf')&&!el.contains(e.relatedTarget)){}if(complex)grDisarm(el,e)});
  return el}
/* how many parts a made tag lists */
function defLeaves(def){try{let n=0;const walk=b=>{if(!b)return;if(b.t==='l')n++;else b.kids.forEach(walk)};walk(bNorm(toB(parse(lex(normQ(def))))));return n}catch(e){return 0}}
function dzEl(){return h('span',{class:'dz','aria-hidden':'true'},h('span',{class:'o'},h('b',{},'∪'),'any'),h('span',{class:'s'},h('b',{},'⊂'),'inside'),h('span',{class:'a'},h('b',{},'∩'),'all'))}
function msToggle(lo,el){if(V.msel.has(lo))V.msel.delete(lo);else V.msel.add(lo);$$(`.side .tc`).forEach(x=>x.classList.toggle('msel',V.msel.has(x.dataset.n.toLowerCase())));legendUI();chipsUI()}
function msClear(){if(!V.msel.size)return;V.msel.clear();$$('.side .tc.msel').forEach(x=>x.classList.remove('msel'));legendUI();chipsUI()}
/* while words are held, the cards of the tags they already carry light up: solid when every held word has the tag, dashed when some do */
function assignedUI(){const ids=!$('#sel').hidden&&V.selW.length?V.selW:V.pinW?[V.pinW]:[],st=VIEW(),cnt=new Map(),via=new Map();
  const ws0=ids.map(id=>st.W.get(id)).filter(Boolean);if(ws0.length){const ws=ws0,n=ws.length;for(const w of ws)for(const g of w.g)cnt.set(g,(cnt.get(g)||0)+1);
    for(const T of liveTags(st))if((T.def||T.grp||(T.sub||[]).length)&&!cnt.has(T.id)){const set=tagSet(st,T,new Set());let k=0;for(const w of ws)if(set.has(w.id))k++;if(k)via.set(T.id,k)}
    $('#tags').classList.add('holding');$$('.side .tc[data-g]').forEach(c=>{const k=cnt.get(c.dataset.g)||0,v=via.get(c.dataset.g)||0;c.classList.toggle('as-all',k===n||v===n);c.classList.toggle('as-some',(k>0&&k<n)||(v>0&&v<n));c.classList.toggle('as-via',!k&&v>0)})}
  else{$('#tags').classList.remove('holding');$$('.side .tc.as-all,.side .tc.as-some').forEach(c=>c.classList.remove('as-all','as-some','as-via'))}}
/* the how-to line stays out of the way: shown when asked for, or while several tags are picked */
function legendUI(){const l=$('#legend');if(!l)return;l.textContent=V.msel.size?`${V.msel.size} picked · drag any one to carry them all · esc lets go`:'select words to tag them · tap a tag to filter (∩), shift for any (∪), alt or hold for not (¬) · ⌘⇧ picks several · drop one tag on another to make a set · esc lets go';l.classList.toggle('on',V.msel.size>0);l.hidden=!V.msel.size}
$('#tags').addEventListener('pointerdown',e=>{if(!e.target.closest('.tc')&&!e.target.closest('.pop'))msClear()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')msClear()});
function qToggle(name,mode){
  const toks=lex(V.q),lo=name.toLowerCase(),idx=toks.findIndex(t=>t.t==='name'&&t.v.toLowerCase()===lo);let q=V.q;
  if(idx>=0){let a=toks[idx].at,b=a+toks[idx].v.length+(q[a]==='#'?1:0);if(idx>0&&toks[idx-1].t==='¬')a=toks[idx-1].at;
    const before=q.slice(0,a).replace(/\s*[∩∪]?\s*$/,''),after=q.slice(b).replace(/^\s*/,'');q=(before&&after&&!/^[∩∪)]/.test(after)?before+' ∩ '+after:before+' '+after).trim().replace(/^[∩∪]\s*/,'').replace(/\s*[∩∪]$/,'')}
  else{const tok=(mode==='not'?'¬':'')+name,t=q.trim(),op=mode==='or'?'∪':'∩',other=op==='∪'?'∩':'∪',wrap=t.includes(other)&&!(t.startsWith('(')&&t.endsWith(')'))?`(${t})`:t;q=t?`${wrap} ${op} ${tok}`:tok}
  q=q.replace(/\s+\)/g,')').replace(/\(\s+/g,'(').replace(/\(([^()\s∩∪]+)\)/gu,'$1').replace(/\s{2,}/g,' ').trim();setQ(q)}
function renderTags(){
  const st=VIEW(),qn=queryNames(V.q),ls=liveTags(st),ae=document.activeElement,hadF=!!(ae&&ae.classList&&ae.classList.contains('bni')),caret=hadF?ae.selectionStart:null;
  if(V.draft){const D=st.T.get(V.draft);if(!D||D.del||PB.on)V.draft=null}
  const pins=ls.filter(T=>T.pin).sort(byOrd);
  $('#pinned').replaceChildren(...(pins.length?pins.map(T=>tagCard(st,T,qn)):[h('p',{class:'hint keep'},'drop a tag here to pin it')]));$('details[data-sec="pinned"]').classList.toggle('empty',!pins.length);
  const f=$('#tnew').value.trim().toLowerCase(),rest=ls.filter(T=>!T.pin&&T.id!==V.draft&&(!f||T.n.toLowerCase().includes(f))).sort((a,b)=>a.n.localeCompare(b.n));if(V.draft){const D=st.T.get(V.draft);if(D&&!D.pin)rest.unshift(D)}
  const kids=rest.map(T=>tagCard(st,T,qn));if(f&&!tagByName(f,st)&&!SYS[f])kids.push(h('p',{class:'hint keep'},`enter makes “${cleanName(f)}”`));

  $('#tlist').replaceChildren(...kids);
  $('#sets').replaceChildren(...Object.keys(SYS).map(n=>tagCard(st,n,qn,true)));legendUI();assignedUI();echoTags();V.fresh=null;
  if(hadF){const i=$('.tc.draft .bni');if(i){i.focus({preventScroll:true});try{i.setSelectionRange(caret,caret)}catch(_){}}}
  lnRefresh();grRefresh();requestAnimationFrame(activeUI);infoize($('#tags'));qView();
  const Ls=[...st.L.values()].filter(L=>!L.del);
  $('#links-l').replaceChildren(...(Ls.length?Ls.map(L=>{const a=L.from.map(id=>st.W.get(id)).filter(Boolean).map(w=>w.x?'○':(w.cr?w.cr.t:w.t)).join(' '),B=st.B.get(L.to),b=B?B.ws.slice(0,6).map(id=>{const w=st.W.get(id);return w.x?'○':(w.cr?w.cr.t:w.t)}).join(' '):'';
    const x=h('button',{class:'lnk',type:'button','data-tip':`${a} → ${b}`},h('b',{},'↳'+L.n),h('span',{},a));x.addEventListener('click',()=>setQ(V.q==='↳'+L.n?'':'↳'+L.n));
    x.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')litLater(new Set([...L.from,...(B?B.ws:[])]),'var(--acc)')});x.addEventListener('pointerleave',()=>litLater(null));return x}):[h('p',{class:'hint'},'select words and choose answer to link a new block to them.')]));
  $('details[data-sec="links"]').classList.toggle('empty',!Ls.length);
}
$('#tnew').addEventListener('input',()=>renderTags());
$('#tnew').addEventListener('keydown',e=>{if(e.key==='Enter'){const v=e.target.value.trim();if(!v)return;const ex=tagByName(v);if(ex){qToggle(ex.n,'and')}else if(!SYS[v.toLowerCase()]){const g=makeTag(v);if(g)toast('made · '+S.T.get(g).n)}e.target.value='';renderTags()}if(e.key==='Escape'){e.target.value='';renderTags()}});

/* ---------- a tag's own settings ---------- */
function openTagEdit(g,anchor){
  const T=S.T.get(g);if(!T)return;const pop=$('#tedit');
  const name=h('input',{value:T.n,'aria-label':'tag name',maxlength:'40',autocomplete:'off',autocapitalize:'off',spellcheck:'false'});
  name.addEventListener('change',()=>{const n=cleanName(name.value);if(!n||n===T.n){name.value=T.n;return}if(tagByName(n)||SYS[n.toLowerCase()]){toast(n+' is taken');name.value=T.n;return}const old=T.n;setTag(g,{n},'renamed · '+n);if(V.q)setQ(V.q.replace(new RegExp(`(^|[\\s(¬∩∪])${old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?=$|[\\s)∩∪])`,'giu'),`$1${n}`))});
  const tog=(lab,key,on,off)=>{const b=h('button',{type:'button','aria-pressed':String(!!T[key])},T[key]?on:off);b.addEventListener('click',()=>{setTag(g,{[key]:T[key]?0:1},`${T[key]?off:on} · ${T.n}`);openTagEdit(g,anchor)});return b};
  const pos=tagPos(T),sw=h('i',{class:'sw',style:`--c:${tagCol(T)};width:14px;height:14px`});
  const r=h('input',{type:'range',min:'0',max:'359',step:'1',value:String(Math.round(pos*360)),'aria-label':'colour on the wheel'});
  r.addEventListener('input',()=>sw.style.setProperty('--c',wheelCol(+r.value/360)));
  r.addEventListener('change',()=>{setTag(g,{pos:+r.value/360},'colour fixed · '+T.n);drawWheel()});
  const kids=[h('div',{class:'field'},name),
    h('div',{class:'opts',style:'margin-top:6px'},tog('pin','pin','pinned','pin'),T.def?null:tog('lock','lock','inherited','inherit'),tog('hid','hid','marks hidden','hide marks')),
    h('div',{class:'hint'},T.def?'a made tag is a filter, so new words cannot carry it; they take the tags it is made from when those are in the filter.':T.lock?'new words take this tag as they are written, whatever the filter.':'inherit: new words take this tag whatever the filter, until released. tags in the filter are given to new words anyway, unless turned off in tools.'),
    h('div',{class:'rng',style:'margin-top:8px'},sw,r,T.pos!=null?(()=>{const b=h('button',{class:'ghost',type:'button',style:'min-height:24px;font-size:12px'},'free');b.addEventListener('click',()=>{setTag(g,{pos:null},'colour freed · '+T.n);openTagEdit(g,anchor);drawWheel()});return b})():h('span',{class:'hint',style:'margin:0'},'auto'))];
  if(T.def){const dv=h('input',{value:T.def,'aria-label':'definition',autocomplete:'off',spellcheck:'false'});dv.addEventListener('input',()=>{const v=normQ(dv.value);if(v!==dv.value){const p=dv.selectionStart-(dv.value.length-v.length);dv.value=v;dv.setSelectionRange(p,p)}});
    dv.addEventListener('change',()=>{try{parse(lex(normQ(dv.value)));setTag(g,{def:normQ(dv.value)},'redefined · '+T.n)}catch(e){toast('that definition does not parse');dv.value=T.def}});
    kids.push(h('div',{class:'hint',style:'margin-top:8px'},'made from'),h('div',{class:'field'},dv))}
  if(T.pin){const mv=d=>{const pins=liveTags().filter(x=>x.pin).sort(byOrd).map(x=>x.id),i=pins.indexOf(g),j=clamp(i+d,0,pins.length-1);if(i===j)return;pins.splice(i,1);pins.splice(j,0,g);
      const fwd=[],inv=[];pins.forEach((x,k)=>{const X=S.T.get(x);if(X.ord!==k){fwd.push(['tg',{g:x,set:{ord:k}}]);inv.push(['tg',{g:x,set:{ord:X.ord??null}}])}});if(fwd.length)act('pinned order',fwd,inv);openTagEdit(g,$(`.side .tc[data-g="${g}"]`)||anchor)};
    const e1=h('button',{type:'button'},'‹ earlier'),e2=h('button',{type:'button'},'later ›');e1.addEventListener('click',()=>mv(-1));e2.addEventListener('click',()=>mv(1));kids.push(h('div',{class:'opts',style:'margin-top:4px'},e1,e2))}
  {const subs=(T.sub||[]).map(x=>S.T.get(x)).filter(x=>x&&!x.del);if(subs.length){const box=h('div',{class:'tgs'});subs.forEach(X=>{const b=h('button',{class:'chip',type:'button',style:`--c:${tagCol(X)}`,'aria-label':`take ${X.n} out`},h('i',{class:'sw',style:`--c:${tagCol(X)}`}),X.n,h('span',{class:'x'},'×'));b.addEventListener('click',()=>{removeSub(g,X.id);openTagEdit(g,anchor)});box.append(b)});kids.push(h('div',{class:'hint',style:'margin-top:8px'},`holds · its words count as ${T.n}`),box)}}
  const del=h('button',{class:'ghost',type:'button'},'delete');let armed=false;del.addEventListener('click',()=>{if(!armed){armed=true;del.textContent='delete? words stay. tap again';return}delTag(g);pop.hidden=true});
  const show=h('button',{class:'ghost',type:'button'},`show ${plural((T.def?tagSet(S,T,new Set()):T.m).size,'word')}`);show.addEventListener('click',()=>{setQ(T.n);pop.hidden=true});
  const bb=T.def?h('button',{class:'ghost',type:'button'},'open in build'):null;if(bb)bb.addEventListener('click',()=>{V.editDef=g;const d=$('details[data-sec="build"]');d.open=true;setQ(T.def);pop.hidden=true;d.scrollIntoView({block:'nearest'})});
  kids.push(h('div',{class:'acts'},show,bb,del));
  pop.replaceChildren(...kids);place(pop,anchor.getBoundingClientRect());
}
document.addEventListener('pointerdown',e=>{
  for(const id of['#tedit','#insp','#sel','#modal']){const p=$(id);if(!p.hidden&&!p.contains(e.target)&&!e.target.closest('.tg-m')){if(id==='#insp'&&e.target.closest('#logc .w'))continue;if(id==='#sel'&&e.target.closest('#logc')){if(V.selClick&&!e.target.closest('#logc .w,#logc .ck'))closeSel();continue}if(id==='#insp')closeInsp();else if(id==='#sel')closeSel();else p.hidden=true}}
  if(!$('#qs').hidden&&!e.target.closest('.qwrap'))$('#qs').hidden=true;
},true);

/* ---------- the filter line ---------- */
const qi=$('#q');let qT=0,qsi=0;
function qTok(){const v=qi.value,p=qi.selectionStart??v.length,m=v.slice(0,p).match(/#?[\p{L}\p{N}_\-.]*$/u);return{tok:m?m[0].replace(/^#/,''):'',a:m?p-m[0].length:p,p}}
function qSug(){const{tok}=qTok(),lo=tok.toLowerCase(),box=$('#qs');if(!lo||document.activeElement!==qi){box.hidden=true;return[]}
  const all=[...liveTags().map(T=>({n:T.n,c:tagCol(T),k:T.m.size,def:!!T.def})),...Object.keys(SYS).map(n=>({n,sys:SYS[n]}))],os=all.filter(o=>o.n.toLowerCase().includes(lo)&&o.n.toLowerCase()!==lo).sort((a,b)=>(b.n.toLowerCase().startsWith(lo))-(a.n.toLowerCase().startsWith(lo))||a.n.localeCompare(b.n)).slice(0,7);
  if(!os.length){box.hidden=true;return[]}qsi=clamp(qsi,0,os.length-1);
  box.replaceChildren(...os.map((o,i)=>{const b=h('button',{type:'button',class:i===qsi?'on':'',role:'option'},o.sys?h('i',{class:'sw sys'},o.sys):h('i',{class:'sw'+(o.def?' def':''),style:`--c:${o.c}`}),o.n,o.sys?null:h('small',{},String(o.k)));b.addEventListener('pointerdown',e=>e.preventDefault());b.addEventListener('click',()=>qPick(o.n));return b}));box.hidden=false;return os}
function qPick(n){const{a,p}=qTok(),v=qi.value;qi.value=v.slice(0,a)+n+' '+v.slice(p).replace(/^\s*/,'');const c=a+n.length+1;qi.setSelectionRange(c,c);$('#qs').hidden=true;setQ(qi.value,true)}
qi.addEventListener('input',()=>{const v=normQ(qi.value);if(v!==qi.value){const p=qi.selectionStart-(qi.value.length-v.length);qi.value=v;qi.setSelectionRange(p,p)}qsi=0;qSug();clearTimeout(qT);qT=setTimeout(()=>setQ(qi.value,true),110)});
qi.addEventListener('keydown',e=>{const box=$('#qs');if(!box.hidden){const os=qSug();if(e.key==='ArrowDown'){qsi++;qSug();e.preventDefault();return}if(e.key==='ArrowUp'){qsi--;qSug();e.preventDefault();return}if((e.key==='Enter'||e.key==='Tab')&&os[qsi]){e.preventDefault();qPick(os[qsi].n);return}if(e.key==='Escape'){box.hidden=true;e.preventDefault();return}}
  if(e.key==='Escape'){qi.value='';setQ('',true);qi.blur()}if(e.key==='Enter'){clearTimeout(qT);setQ(qi.value,true);$('#qs').hidden=true}});
qi.addEventListener('blur',()=>setTimeout(()=>{$('#qs').hidden=true},120));
/* ---------- the filter as the surface of what is picked: at rest its tags show as small cards, in their colours; focus it to edit the words.
   Its operators keep out of sight until the pointer is on the field; dragging a tag over it opens three places to let go ---------- */
function qView(){const v=$('#qv'),qf=$('#qf');if(!v)return;const show=!!V.q.trim()&&document.activeElement!==qi&&!V.bad;qf.classList.toggle('chipped',show);if(!show){v.replaceChildren();return}
  const st=VIEW(),toks=lex(V.q);v.replaceChildren(...toks.map((t,i)=>{
    if(t.t==='name'){const T=tagByName(t.v,st),lo=t.v.toLowerCase(),sy=SYS[lo],c=T?tagCol(T,st):pal().ink2,set=T?tagSet(st,T,new Set()):sy?sysSet(st,lo):null;
      const x=h('button',{type:'button',class:'qx','aria-label':`take ${t.v} out of the filter`,'data-tip':'take it out of the filter'},'×');
      x.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation()});x.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();litLater(null);tipHide();qToggle(T?T.n:t.v,'and')});
      const b=h('span',{class:'qc',style:`--c:${c};--pxb:${pxEdge(c)}`},h('i',{class:'sq'}),h('span',{},(sy?sy+' ':'')+(T?T.n:t.v)),x);
      if(set){b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){litLater(set,c);MM.hover=T?T.n:t.v;mmGo()}});b.addEventListener('pointerleave',()=>{litLater(null);MM.hover=null;mmGo()})}return b}
    if(t.t==='txt')return h('span',{class:'qw'},`“${t.v}”`);
    if(t.t==='sem'){const set=SEM.state==='ready'?semSet(st,t.v):null,c=pal().acc,b=h('span',{class:'qc qsem',style:`--c:${c};--pxb:${pxEdge(c)}`,'data-tip':SEM.state==='ready'?`close in meaning to “${t.v}”\n\n${plural(set.size,'word')} in the log`:'meaning search\n\nfetching its word list'},h('b',{},'≈'),h('span',{},t.v));
      if(set){b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')litLater(set,c)});b.addEventListener('pointerleave',()=>litLater(null))}return b}
    if(t.t==='link')return h('span',{class:'qw'},'↳'+t.v);
    return h('span',{class:'qo'+(t.t==='¬'?' ng':'')},t.t)}));requestAnimationFrame(qFit)}
function qFit(){const qf=$('#qf'),v=$('#qv'),w=qf.closest('.qwrap');qf.classList.remove('multi');w.classList.remove('wide');const cs=[...v.querySelectorAll('.qc')];cs.forEach(c=>{c.classList.remove('sq1');delete c.dataset.tip});if(!qf.classList.contains('chipped'))return;
  const over=()=>v.scrollWidth>v.clientWidth+1,rows=()=>{const ys=[...v.children].map(c=>c.offsetTop+c.offsetHeight/2).sort((a,b)=>a-b);let n=0,last=-1e9;for(const y of ys)if(y-last>10){n++;last=y}return n};if(!over())return;
  w.classList.add('wide');if(!over())return;
  qf.classList.add('multi');for(let i=0;i<cs.length&&rows()>2;i++){cs[i].classList.add('sq1');cs[i].dataset.tip=cs[i].querySelector(':scope>span').textContent}}
addEventListener('resize',()=>requestAnimationFrame(qFit));
qi.addEventListener('focus',()=>{qView();requestAnimationFrame(()=>{try{qi.setSelectionRange(qi.value.length,qi.value.length)}catch(_){}})});qi.addEventListener('blur',()=>setTimeout(qView,0));
{const ops=[['∩','and','words carrying both'],['∪','or','words carrying either'],['¬','not','words without the next tag'],['“”','words','words matching the text inside'],['≈','meaning','words close in meaning to the word typed after it, such as ≈food']],box=$('#qops');
  box.replaceChildren(...ops.map(([g,n,d])=>{const b=h('button',{type:'button',class:'qop','aria-label':`${n}: ${d}`,'data-tip':`${n}\n\n${d}`},g);
    b.addEventListener('pointerdown',e=>e.preventDefault());
    b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();tipHide();const had=document.activeElement===qi;qi.focus();let v=qi.value,a=had?qi.selectionStart??v.length:v.length,z=had?qi.selectionEnd??a:a;
      const ins=g==='“”'?'“”':g==='¬'||g==='≈'?g:` ${g} `,pre=v.slice(0,a),post=v.slice(z),pad=(g==='¬'||g==='≈')&&pre&&!/\s$/.test(pre)?' ':'';qi.value=(pre+pad+ins+post).replace(/ {2,}/g,' ');const c=(pre+pad).length+(g==='“”'?1:ins.length);qi.setSelectionRange(c,c);setQ(qi.value,true)});return b}))}
/* echo the other way: pointing at a tag, a set, a link or a filter card lights its words in the log and quiets the rest */
const LT={t:0,on:false};
function litWords(set,c){const box=$('#logc');$$('#logc .te').forEach(x=>x.classList.remove('te'));if(!set||!set.size){box.classList.remove('techo');LT.on=false;return}
  box.style.setProperty('--ec',c||'var(--acc)');for(const el of $$('#logc [data-w]'))if(set.has(el.dataset.w))el.classList.add('te');box.classList.add('techo');LT.on=true}
$('#logc').addEventListener('pointerover',()=>{if(LT.on)litLater(null)});
function litLater(set,c){clearTimeout(LT.t);if(DG.on||PB.on){if(LT.on)litWords(null);return}if(!set){LT.t=setTimeout(()=>litWords(null),70);return}LT.t=setTimeout(()=>litWords(set,c),LT.on?0:110)}
function mkUI(){const b=$('#mk'),q=V.q.trim(),single=lex(q).length===1&&lex(q)[0].t==='name'&&(tagByName(q)||SYS[q.toLowerCase()]);b.hidden=!q||V.bad||!!single||PB.on||!!document.querySelector('.qwrap .mkn')}
$('#mk').addEventListener('click',()=>{const b=$('#mk'),inp=h('input',{class:'mkn',placeholder:'name it',maxlength:'40','aria-label':'name for the new tag',style:'font:13px var(--sans);border:0;border-bottom:1px solid var(--acc);background:transparent;width:8em;outline:none;padding:4px 0'});b.hidden=true;b.after(inp);inp.focus();
  const done=()=>{inp.remove();mkUI()};inp.addEventListener('keydown',e=>{if(e.key==='Enter'){const g=makeTag(inp.value,{def:V.q.trim(),pin:1});if(g){const n=S.T.get(g).n;done();setQ(n)}else done()}if(e.key==='Escape')done()});inp.addEventListener('blur',()=>setTimeout(()=>{if(inp.isConnected)done()},150))});
/* the selection's actions, as small pixel drawings in the log's own marks */
const ICO=(()=>{const sv=(w,b)=>`<svg width="${w}" height="16" viewBox="0 0 ${w} 16" shape-rendering="crispEdges" aria-hidden="true">${b}</svg>`,R=(x,y,w,hh,f='currentColor')=>`<rect x="${x}" y="${y}" width="${w}" height="${hh}" fill="${f}"/>`;
  const C=(cx,cy)=>`<circle cx="${cx}" cy="${cy}" r="4.75" fill="none" stroke="currentColor" stroke-width="1.5" shape-rendering="auto"/>`,ring=(cx,cy)=>R(cx-1,cy-4,3,1)+R(cx-1,cy+4,3,1)+R(cx-4,cy-1,1,3)+R(cx+4,cy-1,1,3)+R(cx-3,cy-3,1,1)+R(cx+3,cy-3,1,1)+R(cx-3,cy+3,1,1)+R(cx+3,cy+3,1,1)+R(cx-2,cy-4,1,1)+R(cx+2,cy-4,1,1)+R(cx-2,cy+4,1,1)+R(cx+2,cy+4,1,1)+R(cx-4,cy-2,1,1)+R(cx-4,cy+2,1,1)+R(cx+4,cy-2,1,1)+R(cx+4,cy+2,1,1);
  return{
    todo:sv(26,C(7,8)+R(15,6,10,1.5)+R(15,10,7,1.5)),
    untodo:sv(26,C(7,8)+'<line x1="1.5" y1="14.5" x2="12.5" y2="1.5" stroke="currentColor" stroke-width="1.5" shape-rendering="auto"/>'+R(15,8,10,1.5,'var(--ink3)')),
    strike:`<span class="ic-t st">abc</span>`,
    correct:`<span class="ic-t cr">ab<i></i></span>`,
    unstrike:`<span class="ic-t ust">abc</span>`,
    italic:`<span class="ic-t it">abc</span>`,
    unitalic:`<span class="ic-t uit">abc</span>`,
    heading:`<span class="ic-t hdg">H<small>abc</small></span>`,
    unheading:`<span class="ic-t hdg un">H<small>abc</small></span>`,
    answer:sv(24,R(3,1,1.5,9)+R(3,8.5,8,1.5)+R(13,4.5,1.5,10)+R(13,4.5,4,1.5)+R(18,9,5,1.5,'var(--ink3)')+R(1,1,4,1.5,'var(--ink3)')),
    copy:sv(18,R(2,2,9,1.5)+R(2,2,1.5,9)+R(2,9.5,3,1.5)+R(9.5,2,1.5,3)+R(6,6,10,1.5)+R(6,6,1.5,9)+R(6,13.5,10,1.5)+R(14.5,6,1.5,9))}})();
/* a tag made of others: where its dots sat, a small cluster in the colours of its parts.
   No more than the bundle size; the parts with the most words, or the most parts of their own, come first */
function rankParts(st,T,force,all){const parts=[];
  if(T.def){try{const walk=b=>{if(!b)return;if(b.t==='l'){if(b.k==='name'){const X=tagByName(b.v,st),lo=b.v.toLowerCase();if(X)parts.push({id:X.id,c:tagCol(X,st),w:tagSet(st,X,new Set()).size,s:X.def?defLeaves(X.def)+liveSubs(X,st).length:liveSubs(X,st).length});else if(SYS[lo])parts.push({c:pal().ink2,w:(sysSet(st,lo)||new Set()).size,s:0})}else parts.push({c:pal().ink3,w:0,s:0})}else b.kids.forEach(walk)};walk(toB(parse(lex(normQ(T.def)))))}catch(e){}}
  for(const X of liveSubs(T,st))parts.push({id:X.id,c:tagCol(X,st),w:tagSet(st,X,new Set()).size,s:X.def?defLeaves(X.def)+liveSubs(X,st).length:liveSubs(X,st).length});
  if(T.grp&&!T.def)for(const n of namesIn(T.grp)){const X=tagByName(n,st);if(X&&!parts.some(p=>p.id===X.id))parts.push({id:X.id,c:tagCol(X,st),w:tagSet(st,X,new Set()).size,s:liveSubs(X,st).length})}
  if(!parts.length)return all?[]:null;const mw=Math.max(1,...parts.map(p=>p.w)),ms=Math.max(1,...parts.map(p=>p.s)),N=bundleN();
  const ranked=parts.map(p=>Object.assign(p,{k:p.w/mw+p.s/ms})).sort((a,b)=>b.k-a.k),top=ranked.slice(0,N);
  if(force&&!top.some(p=>p.id===force)){const f=ranked.find(p=>p.id===force);if(f){top[top.length-1]=f;f.fresh=1}}
  if(all)return ranked;const seq=bundleLook(top.map(p=>p.c)).seq,used=new Set();return seq.map(c=>{const k=top.findIndex((q,j)=>q.c===c&&!used.has(j));used.add(k);return top[k]})}
/* the corner of a made tag: a hollow square in its colour around a filled one. On hover the filled middle opens into its parts' colours,
   and any part that is itself made of others shows as the same hollow square, one layer further down */
function cornerGlyph(st,T,force){const ps=rankParts(st,T,force)||[];
  return h('span',{class:'cg'+(force?' open forced':''),style:`--c:${tagCol(T,st)}`,'aria-hidden':'true'},h('span',{class:'cgi'},h('i',{class:'self'}),ps.map(p=>h('i',{class:'p'+(p.s>0?' cx':'')+(p.fresh?' fresh':''),style:`--d:${p.c}`,'data-p':p.id||null}))))}
/* hovering a tag that is part of others: in each of those cards its pixel swells; if it was not among the pixels shown, it is brought in first */
function tagHasPart(st,T,X){if((T.sub||[]).includes(X.id))return true;if(!T.def&&!T.grp)return false;try{return lex(normQ(T.def||T.grp)).some(t=>t.t==='name'&&t.v.toLowerCase()===X.n.toLowerCase())}catch(e){return false}}
function superHint(g){const st=VIEW();
  for(const cg of $$('.side .cg.forced')){const c=cg.closest('.tc'),T=c&&st.T.get(c.dataset.g);if(T)cg.replaceWith(cornerGlyph(st,T))}
  $$('.side .cg.open').forEach(x=>x.classList.remove('open'));$$('.side .cg i.hit,.side .cin .hit').forEach(i=>i.classList.remove('hit'));$$('.side .subghost').forEach(x=>{x.classList.remove('on');setTimeout(()=>x.remove(),180)});
  if(!g)return;const X=st.T.get(g);if(!X)return;
  for(const c of $$('.side .tc[data-g]')){if(c.dataset.g===g)continue;const T=st.T.get(c.dataset.g);if(!T||!isCx(T,st)||!tagHasPart(st,T,X))continue;
    let cg=c.querySelector('.cg'),dot=cg&&cg.querySelector(`i[data-p="${g}"]`);
    if(cg&&!dot){const n=cornerGlyph(st,T,g);cg.replaceWith(n);cg=n;dot=n.querySelector(`i[data-p="${g}"]`)}
    if(cg)cg.classList.add('open');if(dot)requestAnimationFrame(()=>requestAnimationFrame(()=>dot.classList.add('hit')));
    $$(`.cin [data-v="${CSS.escape(X.n)}"]`,c).forEach(p=>p.classList.add('hit'));
    if(!c.classList.contains('grown')&&!c.classList.contains('sq')){const gh=h('i',{class:'subghost','aria-hidden':'true',style:`--sc:${tagCol(X,st)}`});c.append(gh);requestAnimationFrame(()=>requestAnimationFrame(()=>gh.classList.add('on')))}}}
/* hovering a made tag: its own colour runs around the cards of its parts, solid for the parts it names, dashed for the parts of those */
function subHint(g){$$('.side .tc.inS,.side .tc.inS2').forEach(c=>{c.classList.remove('inS','inS2');c.style.removeProperty('--oc')});if(!g)return;const st=VIEW(),T=st.T.get(g);if(!T||!isCx(T,st))return;const col=tagCol(T,st);
  const direct=new Set(rankParts(st,T,null,true).map(p=>p.id).filter(Boolean)),deep=new Set(),seen=new Set([g]),walk=id=>{if(seen.has(id))return;seen.add(id);const X=st.T.get(id);if(!X||!isCx(X,st))return;for(const p of rankParts(st,X,null,true))if(p.id){if(!direct.has(p.id))deep.add(p.id);walk(p.id)}};direct.forEach(walk);
  for(const c of $$('.side .tc[data-g]')){const id=c.dataset.g;if(id===g)continue;if(direct.has(id)){c.classList.add('inS');c.style.setProperty('--oc',col)}else if(deep.has(id)){c.classList.add('inS2');c.style.setProperty('--oc',col)}}}

/* each card's pixel edge drawn in its own tag's colour */
const PXE=new Map();function pxEdge(c){if(!PXE.has(c))PXE.set(c,pxFrame(c,'none'));return PXE.get(c)}
/* the tags in the filter are always in sight: with the tags panel shut they stand at the left edge of the page;
   with it open, any whose card is folded away or scrolled out of view ride in a band along the top of the panel. A tap takes one out */
function activeUI(){const st=VIEW(),qn=queryNames(V.q),names=[...qn.pos,...qn.neg].filter((n,i,a)=>a.indexOf(n)===i),closed=$('#app').dataset.tags==='closed',side=$('#tags');
  const look=n=>{const T=tagByName(n,st);return T?{n:T.n,c:tagCol(T,st)}:SYS[n]?{n,c:pal().ink2,sys:SYS[n]}:null};
  let list=names.map(n=>({lo:n,L:look(n)})).filter(x=>x.L);
  if(!closed){const sr=side.getBoundingClientRect(),band=$('#actband'),bh=band&&!band.hidden?band.offsetHeight:0;
    list=list.filter(({lo})=>{const c=[...$$('.side .tc[data-n]')].find(x=>x.dataset.n.toLowerCase()===lo);if(!c)return true;const d=c.closest('details');if(d&&!d.open)return true;const r=c.getBoundingClientRect();return r.bottom<sr.top+bh+4||r.top>sr.bottom-4})}
  const chip=({lo,L})=>{const q=qn.neg.has(lo)?'neg':qn.or.has(lo)?'or':'on',b=h('button',{type:'button',class:'ach q-'+q,style:`--c:${L.c}`,title:`${L.n} · tap to take it out of the filter`,'aria-label':`take ${L.n} out of the filter`},h('i',{class:'sq'}),h('span',{},L.sys?`${L.sys} ${L.n}`:L.n),h('b',{},q==='neg'?'¬':q==='or'?'∪':'∩'));
    b.addEventListener('click',e=>{e.stopPropagation();qToggle(L.n,q==='neg'?'not':q==='or'?'or':'and')});return b};
  let fl=$('#actfloat');if(!fl){fl=h('div',{id:'actfloat',role:'group','aria-label':'Tags in the filter'});$('.body').append(fl)}
  let band=$('#actband');if(!band){band=h('div',{id:'actband',role:'group','aria-label':'Tags in the filter, out of view'});side.prepend(band)}
  const gut=()=>{const m=$('#mini'),br=$('.body').getBoundingClientRect();if(!m||!m.offsetParent)return 8;const mr=m.getBoundingClientRect();return mr.left-br.left<120?Math.round(mr.right-br.left+12):8};
  if(closed){band.hidden=true;fl.hidden=true}
  else{fl.hidden=true;band.hidden=!list.length;band.replaceChildren(...list.map(chip))}
  const pk=$('#peek');if(pk)pk.style.setProperty('--below',closed&&!fl.hidden?(fl.offsetHeight+10)+'px':'0px')}
{let raf=0;$('#tags').addEventListener('scroll',()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;activeUI()})},{passive:true});
  for(const d of $$('#tags details'))d.addEventListener('toggle',()=>requestAnimationFrame(activeUI));addEventListener('resize',()=>requestAnimationFrame(activeUI))}
