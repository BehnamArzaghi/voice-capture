/* ---------- the map: every line of the log as a bar of its own length; near the view it is drawn large, away from it the record squeezes toward the ends ---------- */
const MM={live:[],lines:[],days:[],els:[],maxW:1,lh:26,hover:null,raf:0,lastM:0,drag:null,word:null,pick:null,wl:new Map(),M:null,LX:3};
const ampm=t=>{const d=new Date(t),hh=d.getHours();return`${hh%12||12}:${pad(d.getMinutes())}${hh<12?'am':'pm'}`};
const exactAt=t=>(dayKey(t)!==dayKey(Date.now())?shortDay(t)+' · ':'')+hms(t);
const mmCtx=document.createElement('canvas').getContext('2d'),mmW=new Map();
function mmWidth(t,font){const k=font+'|'+t;let w=mmW.get(k);if(w==null){mmCtx.font=font;w=mmCtx.measureText(t).width;if(mmW.size>40000)mmW.clear();mmW.set(k,w)}return w}
const MMC=new WeakMap();
function mmMeasure(){
  if(PB.on&&performance.now()-MM.lastM<300)return;MM.lastM=performance.now();
  const st=VIEW(),logi=$('#logi'),base=logi.offsetTop+$('#logc').offsetTop,blks=$$('#logc .blk');MM.lines=[];MM.days=[];MM.els=[];MM.maxW=1;MM.wl=new Map();
  if(!blks.length)return;const cs=getComputedStyle(blks[0]),font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.65,sp=mmWidth(' ',font),cw=Math.max(80,blks[0].parentElement.clientWidth);MM.lh=lh;
  MM.dayLab=[];for(const el of $$('#logc .day')){MM.days.push(base+el.offsetTop);MM.dayLab.push({y:base+el.offsetTop,at:+el.dataset.at||0})}
  for(const el of $$('#logc .el'))MM.els.push({y:base+el.offsetTop,h:el.offsetHeight});
  for(const b of blks){const y0=base+b.offsetTop,bh=b.offsetHeight,cwB=b.clientWidth||cw,ck=MMC.get(b);
    /* a paragraph whose element, width and height are unchanged keeps the line layout worked out last time, moved to where it now sits */
    if(ck&&ck.cw===cwB&&ck.h===bh&&ck.font===font&&!b.querySelector('#livew')){for(const r of ck.rel){const l={y:y0+r.dy,x0:r.x0,segs:r.segs};MM.maxW=Math.max(MM.maxW,r.mx);MM.lines.push(l);for(const sg of l.segs)MM.wl.set(sg.id,{l,sg})}continue}
    const ind=parseFloat(getComputedStyle(b).paddingLeft)||0,width=Math.max(40,cwB-ind);
    const items=[...b.querySelectorAll('[data-w]')].filter(e=>!e.closest('#livew')).map(e=>{const w=st.W.get(e.dataset.w);return w?{id:w.id,wd:w.x?lh*.5:mmWidth(w.cr?w.cr.t:w.t,font)}:null}).filter(Boolean);
    let x=0,line={y:y0,x0:ind,segs:[]};const lines=[line];
    for(const it of items){if(x>0&&x+it.wd>width){x=0;line={y:y0+lines.length*lh,x0:ind,segs:[]};lines.push(line)}line.segs.push({x:ind+x,w:it.wd,id:it.id});x+=it.wd+sp}
    const n=Math.max(1,Math.round(b.offsetHeight/lh));if(lines.length!==n){const step=b.offsetHeight/Math.max(1,lines.length);lines.forEach((l,i)=>l.y=y0+i*step)}
    const rel=[];for(const l of lines){if(!l.segs.length)continue;const last=l.segs[l.segs.length-1],mx=last.x+last.w;MM.maxW=Math.max(MM.maxW,mx);MM.lines.push(l);rel.push({dy:l.y-y0,x0:l.x0,segs:l.segs,mx});for(const sg of l.segs)MM.wl.set(sg.id,{l,sg})}
    MMC.set(b,{cw:cwB,h:bh,font,rel})}
  if(proseOn()){MM.days=[];MM.dayLab=[];let pk=null;for(const l of MM.lines)for(const sg of l.segs){const w=st.W.get(sg.id);if(!w)continue;const dk=dayKey(w.at);if(dk!==pk){MM.days.push(l.y);MM.dayLab.push({y:l.y,at:w.at});pk=dk}}}
  MM.font=font;MM.sp=sp;mmLive()}
function mmLive(){MM.live=[];const lv=$('#live');if(!inlineMode()||!lv||!lv.getClientRects().length||!MM.font)return;const st=S,lh=MM.lh,logi=$('#logi'),host=lv.closest('#logc .blk')||lv,vr=lv.getClientRects()[0],hr=host.getBoundingClientRect(),y0=logi.offsetTop+(vr.top-logi.getBoundingClientRect().top),width=Math.max(40,host.clientWidth);let x=host===lv?0:Math.max(0,vr.left-hr.left),line={y:y0,segs:[],live:1};const ls=[line];
  for(const id of[...ACT.ids,...(ACT.partial?['~']:[])]){const w=id==='~'?null:st.W.get(id),wd=w&&w.x?lh*.5:mmWidth(w?(w.cr?w.cr.t:w.t):ACT.partial,MM.font);if(x>0&&x+wd>width){x=0;line={y:y0+ls.length*lh,segs:[],live:1};ls.push(line)}line.segs.push({x,w:wd,id});x+=wd+MM.sp}
  for(const l of ls)if(l.segs.length)MM.live.push(l)}
function mmMapper(H){const log=$('#log'),st=log.scrollTop,ch=log.clientHeight,D=log.scrollHeight;
  if(D<=ch*1.35){const k=Math.min(H/D,.75*H/ch);return{f:y=>y*k,st,ch,D}}
  const Hv=H*.46,sv=Hv/ch,A=st,B=Math.max(0,D-st-ch),la=Math.log1p(A/ch),lb=Math.log1p(B/ch);
  let Ha=la+lb>0?(H-Hv)*la/(la+lb):0,Hb=H-Hv-Ha;Ha=Math.min(Ha,A*sv);Hb=Math.min(Hb,B*sv);
  const spare=H-Hv-Ha-Hb,off=B<2?spare:A<2?0:spare/2,s=ch*.9,comp=(d,Dt,Hs)=>Dt<=0?0:Hs*(d/(d+s))/(Dt/(Dt+s));
  return{f:y=>y<st?off+Ha-comp(st-y,A,Ha):y<=st+ch?off+Ha+(y-st)*sv:off+Ha+Hv+comp(y-st-ch,B,Hb),st,ch,D}}
function mmHighlight(st){const out=new Map(),add=(name)=>{const lo=String(name).toLowerCase();if(SYS[lo]){const set=sysSet(st,lo);for(const id of set)if(!out.has(id))out.set(id,pal().acc);return}
    const T=tagByName(lo,st);if(!T)return;const c=tagCol(T,st);for(const id of tagSet(st,T,new Set()))if(!out.has(id))out.set(id,c)};
  if(MM.hover)add(MM.hover);for(const n of queryNames(V.q).pos)add(n);
  if(!out.size&&V.node){const set=curSet(st);if(set&&set.size<st.order.length)for(const id of set)out.set(id,pal().acc)}
  return out}
function mmGo(){if(!MM.raf)MM.raf=requestAnimationFrame(mmDraw)}
function mmDraw(){MM.raf=0;const cv=$('#mini');if(!cv||!cv.clientHeight)return;const dpr=Math.min(2,devicePixelRatio||1),W=Math.round(cv.clientWidth*dpr),H=Math.round(cv.clientHeight*dpr);
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}const g=cv.getContext('2d'),P=pal(),st=VIEW();g.clearRect(0,0,W,H);if(!MM.lines.length)return;
  const M=mmMapper(H),hl=mmHighlight(st),has=hl.size>0,x0=9*dpr,sx=(W-x0-2*dpr)/MM.maxW;MM.M=M;MM.geo={x0,sx,dpr,W,H};
  /* the folded stretches of a filter, as dotted hairlines */
  g.fillStyle=P.ink3;for(const e of MM.els){const y=M.f(e.y+e.h/2);if(y<0||y>H)continue;for(let x=x0;x<W-2*dpr;x+=3*dpr)g.fillRect(x,Math.round(y),dpr,dpr)}
  for(const l of MM.lines.concat(MM.live)){const ya=M.f(l.y+MM.lh*.2),yb=M.f(l.y+MM.lh*.8);if(yb<-2||ya>H+2)continue;let hh=yb-ya,al=1;if(hh<dpr){al=Math.max(.12,hh/dpr);hh=dpr}
    const near=M.f(l.y)>=M.f(M.st)-1&&M.f(l.y)<=M.f(M.st+M.ch)+1;
    if(l.live){g.globalAlpha=al;g.fillStyle=P.acc;const a=l.segs[0].x,b=l.segs[l.segs.length-1].x+l.segs[l.segs.length-1].w;g.fillRect(Math.round(x0+a*sx),Math.round(ya),Math.max(dpr,Math.round((b-a)*sx)),Math.max(dpr,Math.round(hh)));continue}
    /* runs of one colour along the line */
    let run=null;const flush=()=>{if(!run)return;g.globalAlpha=al*(run.c?1:has?.28:near?.62:.42);g.fillStyle=run.c||P.ink;g.fillRect(Math.round(x0+run.a*sx),Math.round(ya),Math.max(dpr,Math.round((run.b-run.a)*sx)),Math.max(dpr,Math.round(hh)));run=null};
    for(const s of l.segs){const c=has?hl.get(s.id)||null:null;if(run&&run.c===c){run.b=s.x+s.w}else{flush();run={a:s.x,b:s.x+s.w,c}}}flush()}
  g.globalAlpha=1;
  /* the side line: the whole record as one vermilion hairline, the stretch in view drawn heavier with square ends, a small bump wherever a day begins.
     In the clock view the line runs to the very top and turns right there, into the spiral */
  const LX=3*dpr,first=MM.lines[0],last=MM.lines[MM.lines.length-1],clock=typeof crookOn==='function'&&crookOn();
  const yA=clock?0:clamp(Math.round(M.f(first.y)),0,H),yB=clamp(Math.round(M.f(last.y+MM.lh)),0,H);
  g.fillStyle=P.acc;g.globalAlpha=.55;g.fillRect(LX,yA,dpr,Math.max(dpr,yB-yA));if(clock)g.fillRect(LX,0,W-LX,dpr);g.globalAlpha=1;
  for(const y of MM.days){const m=Math.round(M.f(y));if(m>=0&&m<=H)g.fillRect(0,m-dpr,LX+dpr,3*dpr)}
  const v0=Math.round(M.f(M.st)),v1=Math.round(M.f(M.st+M.ch));g.fillRect(LX,v0,2*dpr,Math.max(2*dpr,v1-v0));g.fillRect(LX,v0,5*dpr,dpr);g.fillRect(LX,v1-dpr,5*dpr,dpr);
  /* a word being hovered in the log, or a place being hovered here: a tic on the line, a thread to the word, the time beside it */
  let tip=null;const mark=(id,exact)=>{const r=MM.wl.get(id);if(!r)return;const y=Math.round(M.f(r.l.y+MM.lh*.5)),xa=Math.round(x0+r.sg.x*sx),xb=Math.max(xa+dpr,Math.round(x0+(r.sg.x+r.sg.w)*sx));
    g.fillStyle=P.acc;g.fillRect(LX,y-dpr,5*dpr,2*dpr);g.globalAlpha=.6;for(let x=LX+6*dpr;x<xa-dpr;x+=2*dpr)g.fillRect(x,y,dpr,dpr);g.globalAlpha=1;g.fillRect(xa,Math.round(M.f(r.l.y+MM.lh*.2)),xb-xa,Math.max(2*dpr,Math.round(M.f(r.l.y+MM.lh*.8)-M.f(r.l.y+MM.lh*.2))));
    const w=st.W.get(id);if(w)tip={y:y/dpr,cy:r.l.y,t:exact?hms(w.at):ampm(w.at),d:exact?(dayKey(w.at)===dayKey(Date.now())?'today':shortDay(w.at)):null,exact}};
  if(MM.word&&!MM.drag)mark(MM.word,true);else if(MM.pick)mark(MM.pick,false);
  /* the day lives beside its own mark: only the latest one above the place pointed at is named */
  let dt=null;if(tip&&MM.dayLab&&MM.dayLab.length){let dl=null;for(const d of MM.dayLab){if(d.y<=tip.cy+1)dl=d;else break}if(dl&&dl.at){const my=Math.round(M.f(dl.y))/dpr,lab=dayKey(dl.at)===dayKey(Date.now())?'today':shortDay(dl.at);if(Math.abs(my-tip.y)<20){if(!tip.d)tip.d=lab}else dt={y:my,t:lab}}}
  mmTip(tip);mmTip(dt,'mday')}
/* the label that rides beside the side line */
function mmTip(tp,id){id=id||'mtip';let el=$('#'+id);if(!el){el=h('div',{id,'aria-hidden':'true'});$('#logw').append(el)}if(!tp){el.classList.remove('on');return}
  const cv=$('#mini'),lw=$('#logw'),right=cv.offsetLeft>lw.clientWidth/2;el.replaceChildren(...[h('b',{},tp.t),tp.d?h('small',{},tp.d):null].filter(Boolean));el.classList.toggle('exact',!!tp.exact);el.classList.toggle('r',right);el.classList.add('on');
  el.style.top=Math.round(cv.offsetTop+tp.y)+'px';
  if(right){el.style.left='auto';el.style.right=Math.round(lw.clientWidth-cv.offsetLeft+4)+'px';return}
  /* the label keeps to the gutter between the line and the writing: if the gutter is narrow it slides back over the map, never onto the words */
  const lr=lw.getBoundingClientRect(),blk=$('#logc .blk'),txt=blk?blk.getBoundingClientRect().left-lr.left-16:1e9,w=el.offsetWidth,want=cv.offsetLeft+cv.offsetWidth+4;
  el.style.right='auto';el.style.left=Math.round(Math.max(cv.offsetLeft+6,Math.min(want,txt-w)))+'px';el.classList.toggle('over',Math.min(want,txt-w)<want-1)}
/* which word sits under a point on the map */
function mmPickAt(clientX,clientY){const cv=$('#mini'),M=MM.M,G=MM.geo;if(!M||!G||!MM.lines.length)return null;const r=cv.getBoundingClientRect(),m=(clientY-r.top)*G.dpr,px=(clientX-r.left)*G.dpr;
  let lo=0,hi=M.D;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(M.f(mid)<m)lo=mid;else hi=mid}const y=lo;
  let best=null,bd=Infinity;for(const l of MM.lines){const d=Math.abs(l.y+MM.lh*.5-y);if(d<bd){bd=d;best=l}else if(l.y>y+MM.lh*2)break}if(!best)return null;
  const lx=(px-G.x0)/G.sx;let sg=best.segs[0];for(const s2 of best.segs){if(s2.x<=lx)sg=s2;else break}return sg.id}
{const cv=$('#mini'),log=$('#log');
  const toY=(M,m,H)=>{let lo=0,hi=M.D;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(M.f(mid)<m)lo=mid;else hi=mid}return lo};
  const go=e=>{const r=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),m=(e.clientY-r.top)*dpr,y=toY(MM.drag,m);log.scrollTop=y-log.clientHeight/2};
  cv.addEventListener('pointerdown',e=>{const H=Math.round(cv.clientHeight*Math.min(2,devicePixelRatio||1));MM.drag=mmMapper(H);cv.setPointerCapture(e.pointerId);go(e)});
  cv.addEventListener('pointermove',e=>{if(MM.drag){go(e);return}if(e.pointerType!=='mouse')return;const id=mmPickAt(e.clientX,e.clientY);if(id!==MM.pick){MM.pick=id;mmGo()}});
  cv.addEventListener('pointerleave',()=>{if(MM.pick){MM.pick=null;mmGo()}});
  const end=()=>{MM.drag=null};cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
  log.addEventListener('scroll',mmGo,{passive:true});
  cv.addEventListener('wheel',e=>{log.scrollTop+=e.deltaY;e.preventDefault()},{passive:false})}
