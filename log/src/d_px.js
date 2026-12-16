/* ---------- pixels: words are drawn as cells, as in Temple ---------- */
const glyphs=new Map();
function raster(text,f,rows){
  const key=`${f.n}|${f.w}|${rows}|${text}`;if(glyphs.has(key))return glyphs.get(key);
  const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true}),font=s=>`${f.w} ${s}px "${f.n}", system-ui, sans-serif`;
  g.font=font(40);const capH=g.measureText('H').actualBoundingBoxAscent||28,fs=40*rows/capH,track=f.n==='Silkscreen'?0:Math.max(.6,rows/8);
  const setup=()=>{g.font=font(fs);try{g.letterSpacing=track+'px'}catch(e){}};setup();
  const W=Math.max(4,Math.ceil(g.measureText(text).width+track*text.length)+4),H=rows+Math.max(3,Math.ceil(rows*.34));c.width=W;c.height=H;setup();
  g.fillStyle='#000';g.textBaseline='alphabetic';g.fillText(text,1,rows+1);
  const d=g.getImageData(0,0,W,H).data,cells=[];let maxX=0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>96){cells.push(x,y);if(x>maxX)maxX=x}
  const out={w:maxX+2,h:H,cells};if(document.fonts.check(font(fs)))glyphs.set(key,out);return out}
function ringGlyph(rows,fill){const key=`ring|${rows}|${fill}`;if(glyphs.has(key))return glyphs.get(key);const r=rows*.5,c=r+.5,cells=[];
  for(let y=0;y<=rows+1;y++)for(let x=0;x<=rows+1;x++){const d=Math.hypot(x-c,y-c+0)-0;if(fill?d<=r+.2:Math.abs(d-r)<.62)cells.push(x,y+1)}
  const out={w:rows+2,h:rows+3,cells};glyphs.set(key,out);return out}

/* each way of arriving: where a new cell starts, how long it takes, what it throws off (Temple's seven) */
const FX=['fog','spark','burst','splash','chisel','glitch','coalesce'];
const FX_COL={fog:'#8C99A5',spark:'#E2A422',burst:'#D9381E',splash:'#2E78B7',chisel:'#8A7660',glitch:'#7A52D1',coalesce:'#2F9475'};
const rnd=(a,b)=>a+Math.random()*(b-a);
const GEN={
  fog:(c,w)=>({dx:rnd(-5,5),dy:rnd(-7,3),delay:rnd(0,420),dur:rnd(520,900),ease:'soft',flick:true}),
  spark:(c,w)=>({dx:0,dy:0,delay:(c.x/Math.max(1,w.w))*240,dur:160,ease:'step',flash:true,emit:Math.random()<.18?'spark':null}),
  burst:(c,w)=>{const a=Math.atan2(c.y-w.h/2,c.x-w.w/2),r=rnd(2,9);return{dx:-Math.cos(a)*r*.3,dy:-Math.sin(a)*r*.3,delay:rnd(0,40),dur:rnd(240,380),ease:'over',emit:Math.random()<.12?'burst':null}},
  splash:(c,w)=>({dx:rnd(-2,2),dy:-rnd(10,22),delay:(c.x/Math.max(1,w.w))*160+rnd(0,60),dur:rnd(300,420),ease:'bounce',emit:c.y>=w.h-4&&Math.random()<.4?'drop':null}),
  chisel:(c,w)=>({dx:0,dy:-1,delay:Math.floor(c.x/3)*85+(c.y<w.h/2?0:22),dur:70,ease:'step',flash:true,emit:Math.random()<.34?'chip':null}),
  glitch:(c,w)=>{const row=(c.y*7919)%5;return{dx:row<2?rnd(-6,6):0,dy:0,delay:rnd(0,90),dur:rnd(150,260),ease:'jit',split:true}},
  coalesce:(c,w)=>({dx:rnd(-38,38),dy:rnd(-26,26),delay:rnd(0,80),dur:rnd(460,720),ease:'soft',flash:true})};
const EASE={soft:p=>1-Math.pow(1-p,3),step:p=>Math.min(1,Math.floor(p*4)/3),over:p=>{const q=p-1;return 1+2.6*q*q*q+1.6*q*q},bounce:p=>{if(p<.72)return p/.72*p/.72;const q=(p-.86)/.14;return 1-.08*(1-q*q)},jit:p=>p<.85?Math.round(p*6)/6:1};
const pickFx=()=>prefs.fx==='each'?FX[Math.floor(Math.random()*FX.length)]:prefs.fx;
const ROWS=[6,8,10,13];
const PX={cell:4,rows:8,W:0,H:0,items:new Map(),parts:[],ghost:null,raf:0,typedAt:0,blinkT:0,focus:false};
/* the block being written: its words are already in the record, stamped; the partial word is not yet */
const ACT={b:nid('b'),ids:[],partial:'',ind:0};
/* in prose, unless Enter was the last thing pressed, new words carry on the last paragraph, even days later */
function proseResume(){if(!proseOn()||ACT.ids.length||ACT.partial)return;const st=S;for(let i=st.bo.length-1;i>=0;i--){const B=st.B.get(st.bo[i]);if(B&&B.ws.length){if(B.id!==prefs.lastLaid){ACT.b=B.id;ACT.ind=B.ind||0;ACT.nl=B.nl||0;if(editorOn())ACT.ids=[...B.ws]}return}}}
/* back to lines: a paragraph that already has words in the text is left whole, and the writing line starts a new block (a word half typed goes with it) */
function proseLeave(){const B=S.B.get(ACT.b);if(B&&B.ws.length>ACT.ids.length){ACT.ids=[];ACT.b=nid('b');ACT.ind=0;ACT.nl=0}}
function pxRows(){return ROWS[clamp(prefs.size|0,0,ROWS.length-1)]}
function animate(item,g,prevCells){const t=performance.now();item.anim=[];
  for(let k=0;k<g.cells.length;k+=2){const c={x:g.cells[k],y:g.cells[k+1]};
    if(reduced||!prefs.arrive||prevCells&&prevCells.has(c.x+','+c.y))c.done=true;else{Object.assign(c,GEN[item.fx](c,{w:g.w,h:g.h}));c.t0=t+c.delay;c.done=false}
    item.anim.push(c)}}
function setPartial(text){
  const old=PX.items.get('~'),f=pxFont(),rows=PX.rows;
  if(!text){PX.items.delete('~');pxGo();return}
  const g=text==='/x'?ringGlyph(rows,false):raster(text,f,rows),keep=old&&text.startsWith(old.t),prev=new Set();
  if(keep&&old.g!==g)for(let k=0;k<old.g.cells.length;k+=2)prev.add(old.g.cells[k]+','+old.g.cells[k+1]);
  if(old&&old.g===g)return;
  const item={t:text,g,fx:keep?old.fx:pickFx()};animate(item,g,keep?prev:null);
  if(keep){const was=new Map(old.anim.map(c=>[c.x+','+c.y,c]));item.anim=item.anim.map(c=>was.get(c.x+','+c.y)||c)}
  PX.items.set('~',item);pxGo()}
function itemFor(id){let it=PX.items.get(id);const w=S.W.get(id);if(!w)return null;const rows=PX.rows,txt=w.x?(w.ck&&w.ck.v?'/x●':'/x'):(w.cr?w.cr.t:w.t);
  if(it&&it.t===txt)return it;const g=w.x?ringGlyph(rows,!!(w.ck&&w.ck.v)):raster(txt,pxFont(),rows);
  if(!it){it={t:txt,g,fx:pickFx()};animate(it,g,null);it.anim.forEach(c=>c.done=true);PX.items.set(id,it)}
  else{const prev=new Set();for(let k=0;k<it.g.cells.length;k+=2)prev.add(it.g.cells[k]+','+it.g.cells[k+1]);it.g=g;it.t=txt;animate(it,g,prev)}
  return it}
function pxLayout(){const cv=$('#cv'),r=cv.getBoundingClientRect(),cw=cv.clientWidth,ch=cv.clientHeight;if(!cw)return false;
  const st=$('#compose');PX.cell=Math.max(2,Math.round(Math.min(st.clientWidth*.92,820)/190));PX.W=Math.floor(cw/PX.cell);PX.H=Math.floor(ch/PX.cell);
  if(cv.width!==PX.W||cv.height!==PX.H){cv.width=PX.W;cv.height=PX.H}const rows=pxRows();if(rows!==PX.rows){PX.rows=rows;PX.items.clear()}return true}
function emitP(kind,x,y,c){const P=pal(),n=kind==='burst'?4:kind==='drop'?3:kind==='chip'?3:2;
  for(let i=0;i<n;i++)PX.parts.push(kind==='spark'?{x,y,vx:rnd(-.3,.3),vy:rnd(-1.4,-.5),life:rnd(14,30),c}
    :kind==='burst'?{x,y,vx:rnd(-1.6,1.6),vy:rnd(-1.6,1.6),life:rnd(10,22),c:Math.random()<.5?c:P.ink3}
    :kind==='drop'?{x,y,vx:rnd(-1.2,1.2),vy:rnd(-1.6,-.6),g:.12,life:rnd(14,24),c:P.ink3}
    :kind==='chip'?{x,y,vx:rnd(-1.9,1.9),vy:rnd(-2.1,-.5),g:.16,life:rnd(16,30),c:Math.random()<.7?P.ink3:P.ink}
    :{x,y,vx:rnd(-.25,.25),vy:rnd(.2,.7),g:.04,life:rnd(18,34),c:P.ink3})}
function pxGo(){if(prefs.type==='clean'){if(!CD.raf)CD.raf=requestAnimationFrame(domDraw);return}if(!PX.raf)PX.raf=requestAnimationFrame(pxDraw)}
/* the clean page: the same append-only writing, set in real type; each word element is kept, so its arrival plays once */
const CD={els:new Map(),raf:0,caret:null};
const inlineMode=()=>prefs.depth==='flat'&&prefs.type==='clean'&&!PB.on;
function domDraw(){CD.raf=0;if(PB.on)return;const inl=inlineMode(),box=inl?$('#live'):$('#cdom'),off=inl?1:0;if(!CD.caret)CD.caret=h('i',{class:'cc'});if(!CD.sp)CD.sp=new Map();
  if(inl){box.style.setProperty('--ind',ACT.ind);box.style.paddingLeft=''}else box.style.paddingLeft=(ACT.ind*1.4)+'em';
  const seq=[...(editorOn()&&inl?[]:ACT.ids),...(ACT.partial?['~']:[])],keep=new Set(seq),wall=Date.now(),grace=prefs.grace*1000;let next=Infinity;
  for(const[id,el]of CD.els)if(!keep.has(id)){el.remove();CD.els.delete(id)}for(const[id,t]of CD.sp)if(!keep.has(id)||id==='~'){t.remove();CD.sp.delete(id)}
  const nodes=[];
  for(const id of seq){let el=CD.els.get(id);const w=id==='~'?null:S.W.get(id);if(id!=='~'&&!w)continue;
    if(!el){el=h('span',{class:'cw'});const fx=prefs.arrive&&!reduced&&!editorOn()?pickFx():null;if(fx){el.classList.add('a-'+fx);setTimeout(()=>el.classList.remove('a-'+fx),1000)}CD.els.set(id,el)}
    const isCk=!!(w&&w.x),txt=w?(w.x?'':(w.cr?w.cr.t:w.t)):ACT.partial;
    if(isCk){const on=!!(w.ck&&w.ck.v);if(el.dataset.k!==String(on)){el.dataset.k=String(on);el.dataset.t='';el.innerHTML=`<i class="ck${on?' on':''}"></i>`}}
    else if(el.dataset.t!==txt){el.dataset.t=txt;const fz=el.querySelector('.fz');el.textContent=txt;if(fz)el.append(fz)}
    el.classList.toggle('st',!!(w&&w.st));el.classList.toggle('p',!w);
    /* wet ink: stamped, still inside the grace; it dries to plain ink when the fuse runs out */
    const live=w&&!w.st&&grace>0&&wall-w.at<grace,fz=el.querySelector('.fz');el.classList.toggle('wet',!!live);if(live)next=Math.min(next,w.at+grace-wall);
    if(live&&!fz){const f=h('b',{class:'fz'});f.style.animationDuration=grace+'ms';f.style.animationDelay=-(wall-w.at)+'ms';el.append(f)}else if(!live&&fz&&(!w||wall-w.at>=grace+200))fz.remove();
    nodes.push(el);if(id!=='~'){let t=CD.sp.get(id);if(!t){t=document.createTextNode(' ');CD.sp.set(id,t)}nodes.push(t)}}
  nodes.push(CD.caret);
  for(let i=0;i<nodes.length;i++){const at=box.childNodes[i+off];if(at!==nodes[i])box.insertBefore(nodes[i],at||null)}
  while(box.lastChild&&box.lastChild!==CD.caret)box.lastChild.remove();
  box.classList.toggle('blank',!seq.length);
  clearTimeout(CD.dryT);if(next<Infinity)CD.dryT=setTimeout(pxGo,next+30);
  if(inl){liveUI();if(V.follow){V.follow=false;const log=$('#log');log.scrollTop=log.scrollHeight}if(PX.focus)keepLive();mmLive();mmGo()}}
/* the writing line inside the log: the day and the silence before it, as any block would have */
function liveUI(){const st=S,lastAt=V.lastAt,today=dayKey(Date.now()),dh=$('#liveday'),gp=$('#livegap'),lv=$('#live');
  const needDay=!proseOn()&&V.lastDay!==today;dh.hidden=!needDay;if(needDay)dh.textContent=dayName(Date.now());
  const gap=!needDay&&!proseOn()&&prefs.gaps&&lastAt&&Date.now()-lastAt>20*6e4;gp.hidden=!gap;if(gap)gp.textContent=span(Date.now()-lastAt);
  lv.dataset.cue=learnt('write')||editorOn()?'write':'write · space stamps a word · enter sets it in the log';
  nowUI()
  if(V.resp)lv.classList.add('resp');else lv.classList.remove('resp')}
/* the writing line's margin label: "now", or tapped, the clock itself, ticking */
function nowUI(){const bt=$('#live .bt');if(!bt)return;bt.textContent=prefs.nowClock?hms(Date.now()).slice(0,8):'now';bt.title=prefs.nowClock?'show now':'show the time';bt.setAttribute('aria-label',bt.title);
  clearTimeout(nowUI.t);if(prefs.nowClock&&inlineMode())nowUI.t=setTimeout(nowUI,1000-Date.now()%1000+5)}
$('#live .bt').addEventListener('click',e=>{e.stopPropagation();prefs.nowClock=!prefs.nowClock;savePrefs();nowUI();focusIn()});
function domLift(){const box=$('#cdom');if(!CD.els.size)return;
  if(!reduced&&!inlineMode()){const g=h('div',{class:'cghost'});for(const el of box.querySelectorAll('.cw')){const c=el.cloneNode(true);c.className='cw'+(el.classList.contains('st')?' st':'');c.querySelector('.fz')?.remove();g.append(c)}
    g.style.paddingLeft=box.style.paddingLeft;$('#plane').append(g);g.addEventListener('animationend',()=>g.remove())}
  for(const el of CD.els.values())el.remove();CD.els.clear();if(CD.sp){for(const t of CD.sp.values())t.remove();CD.sp.clear()}}
function pxDraw(){
  PX.raf=0;if(PB.on||!pxLayout())return;const cv=$('#cv'),g=cv.getContext('2d'),P=pal(),t=performance.now(),W=PX.W,H=PX.H,rows=PX.rows;
  g.clearRect(0,0,W,H);let busy=false;
  const sp=Math.max(2,Math.round(rows*.45)),lh=rows+Math.max(4,Math.round(rows*.6)),left=2+ACT.ind*rows*2,cols=W-2;
  const seq=[...ACT.ids,...(PX.items.has('~')?['~']:[])],lay=[];let x=left,line=0;
  for(const id of seq){const it=id==='~'?PX.items.get('~'):itemFor(id);if(!it)continue;if(x>left&&x+it.g.w>cols){x=left;line++}lay.push({id,it,x,line});x+=it.g.w+sp}
  const nL=line+1,bot=H-rows-5,yOf=l=>bot-(nL-1-l)*lh,grace=prefs.grace*1000,wall=Date.now();
  /* the last page, lifting away after Enter */
  if(PX.ghost){const q=(t-PX.ghost.t0)/560;if(q>=1)PX.ghost=null;else{const e=1-Math.pow(1-q,3);g.globalAlpha=1-e;g.fillStyle=P.ink;const dy=Math.round(e*H*.55);for(const c of PX.ghost.cells)g.fillRect(c[0],c[1]-dy,1,1);g.globalAlpha=1;busy=true}}
  for(const L of lay){const{it,id}=L,y0=yOf(L.line),w=id==='~'?null:S.W.get(id),fc=FX_COL[it.fx]||P.acc,ink=w&&w.st?P.ink3:P.ink;
    for(const c of it.anim){let X=L.x+c.x,Y=y0+c.y,col=ink,al=1;
      if(!c.done){const p=(t-c.t0)/c.dur;if(p<0){busy=true;if(it.fx==='coalesce'||it.fx==='glitch'){X+=Math.round(c.dx);Y+=Math.round(c.dy);al=.18}else continue}
        else if(p>=1){c.done=true;if(c.emit)emitP(c.emit,X,Y,fc)}
        else{busy=true;const e=(EASE[c.ease]||EASE.soft)(p);X+=Math.round(c.dx*(1-e));Y+=Math.round(c.dy*(1-e));if(c.flash&&p<.55)col=fc;if(c.flick)al=Math.min(1,.25+e)*(Math.random()<.12?.5:1);
          if(c.split&&p<.8){g.fillStyle=fc;g.globalAlpha=.55;g.fillRect(X+2,Y,1,1)}}}
      g.globalAlpha=al;g.fillStyle=col;g.fillRect(X,Y,1,1)}
    g.globalAlpha=1;
    if(w&&w.st){g.fillStyle=P.ink;g.fillRect(L.x-1,y0+Math.round(rows*.55),it.g.w+1,1)}
    /* the grace fuse: a thin line under a just-stamped word, burning down until the word is kept for good */
    if(w&&!w.st&&grace>0){const age=wall-w.at;if(age<grace){const len=Math.round((it.g.w-1)*(1-age/grace));g.fillStyle=P.acc;g.fillRect(L.x,y0+rows+2,Math.max(1,len),1);busy=true}
      if(age<240){g.fillStyle=P.acc;g.fillRect(L.x-2,y0+rows+2,1,1)}}}
  /* caret: right after the partial word, or one space past the last word */
  const last=lay[lay.length-1];let cx=left,cl=nL-1;if(last){cx=last.x+last.it.g.w+(last.id==='~'?0:sp);cl=last.line;if(cx>cols-1){cx=left;cl++}}
  const on=PX.focus&&((t-PX.typedAt)<600||Math.floor((t-PX.typedAt-600)/530)%2===0);
  if(on&&!V.dim){g.fillStyle=P.acc;g.fillRect(cx,yOf(cl)+1,Math.max(1,Math.round(rows/7)),rows+1)}
  for(let i=PX.parts.length-1;i>=0;i--){const q=PX.parts[i];q.x+=q.vx;q.y+=q.vy;q.vy+=q.g||0;q.life--;if(q.life<=0){PX.parts.splice(i,1);continue}g.fillStyle=q.c;g.globalAlpha=Math.min(1,q.life/12);g.fillRect(Math.round(q.x),Math.round(q.y),1,1);busy=true}
  g.globalAlpha=1;PX.lay=lay;PX.yOf=yOf;
  if(busy)pxGo();else{clearTimeout(PX.blinkT);if(PX.focus)PX.blinkT=setTimeout(pxGo,180)}
}

/* ---------- writing: append only. Space stamps a word; Enter lays the block in the log ---------- */
const inp=$('#in');
/* what new words inherit: tags set to inherit, and by default every tag the filter asks for or that is picked, unless dismissed for now */
V.noInh=new Set();
function inheritList(){if(MOBILE&&prefs.capture)return[];/* capture: every word goes in as a floater */
  const out=new Map(),add=(T,src)=>{if(T&&!T.del&&!T.def&&!out.has(T.id))out.set(T.id,{T,src,off:src!=='lock'&&V.noInh.has(T.id)})};
  for(const T of liveTags())if(T.lock)add(T,'lock');
  if(prefs.autoInherit!==false&&!PB.on){const qn=queryNames(V.q);for(const n of qn.pos)if(!qn.neg.has(n))add(tagByName(n),'filter');for(const n of V.msel)add(tagByName(n),'picked')}
  return[...out.values()]}
const lockedTags=()=>inheritList().filter(x=>!x.off).map(x=>x.T.id);
function mirror(){const tail=ACT.ids.slice(-3).map(id=>{const w=S.W.get(id);return w?(w.x?'':w.t):''}).filter(Boolean).join(' ');const v=(tail?tail+' ':'')+ACT.partial;if(inp.value!==v){inp.value=v}try{inp.setSelectionRange(v.length,v.length)}catch(e){}}
function typed(){PX.typedAt=performance.now();if(inlineMode())V.follow=true;cueUI();pxGo()}
function seal(){if(!ACT.partial)return;const t=ACT.partial,x=t==='/x',first=!S.B.has(ACT.b)||!ACT.ids.length;
  const ed=editorOn()&&inlineMode(),e=emit('w',{b:ACT.b,t:x?'○':t,x:x?1:undefined,g:lockedTags(),ind:first?ACT.ind:undefined,nl:!S.B.has(ACT.b)&&ACT.nl?ACT.nl:undefined});
  const it=PX.items.get('~');PX.items.delete('~');if(it)PX.items.set(e.i,it);const ce=CD.els.get('~');if(ce){CD.els.delete('~');if(ed)ce.remove();else CD.els.set(e.i,ce)}ACT.ids.push(e.i);ACT.partial='';sound('space');prefs.cue++;
  /* editor: the word is part of the text at once */
  if(ed){if(ED.hold)ED.dirty++;else edSync()}}
function unseal(id){const w=S.W.get(id);if(!w)return;let k=EV.length-1;while(k>=0&&EV[k].i!==id)k--;if(k>=0)EV.splice(k,1);removeWord(S,id);ACT.ids.pop();
  const ce=CD.els.get(id);if(ce){CD.els.delete(id);if(!w.x){ce.dataset.t='';CD.els.set('~',ce)}else ce.remove()}const it=PX.items.get(id);PX.items.delete(id);ACT.partial=w.x?'/x':w.t;if(it){it.t=ACT.partial;PX.items.set('~',it)}else setPartial(ACT.partial);scheduleSave();changed(CH.TAGS);if(editorOn()&&inlineMode())edSync()}
function typeText(str){const ed=editorOn()&&inlineMode();if(ed){ED.hold=1;ED.dirty=0;ED.para=0}let prevCR=false;
  for(const ch of Array.from(str)){if(ch==='\n'&&prevCR){prevCR=false;continue}prevCR=ch==='\r';if(ch==='\n'||ch==='\r'){enter();continue}if(/\s/.test(ch)){seal();continue}ACT.partial+=ch;setPartial(ACT.partial);sound('key')}
  if(ed){ED.hold=0;if(ED.dirty>1||ED.para)changed(CH.LOG);else if(ED.dirty)edSync();else if(ED.para)edPlace()}mirror();typed()}
function back(word){
  if(ACT.partial){const a=Array.from(ACT.partial);ACT.partial=word?'':a.slice(0,-1).join('');setPartial(ACT.partial);sound('key');mirror();typed();return}
  const ed=editorOn()&&inlineMode();if(ed){const B=S.B.get(ACT.b);ACT.ids=B?[...B.ws]:[]}
  const id=ACT.ids[ACT.ids.length-1];if(!id){/* editor: at the start of an empty paragraph, backspace takes the paragraph break back */if(ed&&edJoin()){sound('key');mirror()}typed();return}const w=S.W.get(id),grace=prefs.grace*1000;
  if(w&&!w.st&&Date.now()-w.at<grace){unseal(id);if(word){ACT.partial='';setPartial('')}sound('key');mirror();typed();return}
  for(let i=ACT.ids.length-1;i>=0;i--){const x=S.W.get(ACT.ids[i]);if(x&&!x.st){emit('s',{w:x.id});sound('strike');changed(CH.ACT);break}}
  mirror();typed()}
function enter(){if(editorOn()&&inlineMode()){edEnter();return}seal();if(!ACT.ids.length){/* in prose, Enter on a carried-on paragraph with nothing new yet still begins the next one */if(proseOn()&&S.B.get(ACT.b)){prefs.lastLaid=ACT.b;savePrefs();ACT.b=nid('b');ACT.ind=0;changed(CH.LOG|CH.ACT)}typed();return}
  const b=ACT.b;if(V.resp){const l=nid('l');act('answer linked',[['ln',{l,from:V.resp.ids,to:b}]],[['lnd',{l}]]);V.resp=null}
  /* the page lifts away; the block settles into the log */
  if(prefs.type==='clean')domLift();else if(PX.lay&&!reduced){const cells=[];for(const L of PX.lay){const y0=PX.yOf(L.line);for(const c of L.it.anim)cells.push([L.x+c.x,y0+c.y])}PX.ghost={t0:performance.now(),cells}}
  learn('write');prefs.lastLaid=b;savePrefs();ACT.ids=[];ACT.partial='';ACT.ind=0;ACT.b=nid('b');PX.items.clear();if(prefs.type==='clean'&&inlineMode())V.inked=b;else V.arrive=b;V.scrollEnd=true;sound('enter');savePrefs();changed(CH.LOG|CH.TAGS|CH.ACT);mirror();typed()}
/* ---------- editor layout: typing as in any text editor. A word joins the text the moment it is spaced; Enter is only a paragraph, and an Enter
   on an empty paragraph is a blank line; the fuse under each word still counts its grace. The caret stays at the end: the record is written forward ---------- */
const ED={t:0,mt:0,hold:0,dirty:0,para:0};
function edPlace(){const lw=$('#livew'),cur=$('#logc').querySelector(`.blk[data-b="${ACT.b}"]`);if(cur){if(lw.parentElement!==cur)cur.append(lw);lw.style.removeProperty('--nl')}else{if(lw.parentElement!==$('#logi'))$('#logi').append(lw);lw.style.setProperty('--nl',ACT.nl||0)}}
/* the fuse on words still inside their grace, wherever they now sit in the text */
function edWet(){clearTimeout(ED.t);if(!editorOn()||PB.on)return;const wall=Date.now(),grace=prefs.grace*1000,box=$('#logc');let next=Infinity;
  for(const el of box.querySelectorAll('.w.wet')){const w=S.W.get(el.dataset.w);if(!w||w.st||wall-w.at>=grace){el.classList.remove('wet');const f=el.querySelector('.fz');if(f)f.remove()}}
  if(grace>0)for(let i=S.order.length-1;i>=0;i--){const w=S.W.get(S.order[i]);if(!w)continue;if(wall-w.at>=grace)break;if(w.st||w.x)continue;next=Math.min(next,w.at+grace-wall);
    const el=box.querySelector(`.w[data-w="${w.id}"]`);if(!el||el.querySelector('.fz'))continue;el.classList.add('wet');const f=h('b',{class:'fz'});f.style.animationDuration=grace+'ms';f.style.animationDelay=-(wall-w.at)+'ms';el.append(f)}
  if(next<Infinity)ED.t=setTimeout(edWet,Math.max(40,next+40))}
/* one paragraph redrawn in place, so a word costs a paragraph, not the whole log */
function edSync(){if(!editorOn()||PB.on)return;const st=VIEW(),box=$('#logc'),lw=$('#livew'),set=curSet(st);
  const B=st.B.get(ACT.b),cur=box.querySelector(`.blk[data-b="${ACT.b}"]`);
  /* under a filter the paragraph is redrawn alone only while it stays in view; otherwise the whole log is */
  if(set&&(V.resp||!B||!B.ws.some(id=>set.has(id)))){changed(CH.LOG);return}
  if(B&&B.ws.length){const t=document.createElement('template');t.innerHTML=blockHTML(st,B,set,markCtx(st),false,false);const nb=t.content.firstElementChild;if(cur){if(cur.contains(lw))$('#logi').append(lw);cur.replaceWith(nb)}else{const e=box.querySelector('.empty');if(e)e.remove();box.append(nb)}}
  else if(cur){$('#logi').append(lw);cur.remove()}
  edPlace();edWet();if(!set)$('#qn').textContent=st.order.length?plural(st.order.length,'word'):'';
  clearTimeout(ED.mt);ED.mt=setTimeout(()=>{if(set){changed(CH.LOG);return}mmMeasure();mmGo();drawLinks(VIEW(),null);selDraw()},set?900:260)}
function edEnter(){seal();const B=S.B.get(ACT.b);
  if(B&&B.ws.length){if(V.resp){const l=nid('l');act('answer linked',[['ln',{l,from:V.resp.ids,to:B.id}]],[['lnd',{l}]]);V.resp=null}
    learn('write');prefs.lastLaid=B.id;savePrefs();ACT.ids=[];ACT.b=nid('b');ACT.ind=0;ACT.nl=0}
  else ACT.nl=Math.min(12,(ACT.nl||0)+1);
  sound('key');if(ED.hold)ED.para=1;else{edPlace();edWet()}mirror();typed()}
/* backspace at the start of an empty paragraph: a blank line goes first, then the paragraph break itself */
function edJoin(){if(ACT.nl>0){ACT.nl--;edPlace();return true}
  for(let i=S.bo.length-1;i>=0;i--){const B=S.B.get(S.bo[i]);if(B&&B.ws.length){ACT.b=B.id;ACT.ind=B.ind||0;ACT.nl=B.nl||0;ACT.ids=[...B.ws];prefs.lastLaid=null;savePrefs();edPlace();edWet();return true}}return false}
const edLastWet=()=>{const B=S.B.get(ACT.b),id=B&&B.ws[B.ws.length-1],w=id&&S.W.get(id);return!!(w&&!w.st&&Date.now()-w.at<prefs.grace*1000)};
/* undo, for typing: the word just written comes back out while its fuse still runs; after that, undo is the log's own */
function edTakeBack(){if(!ACT.partial&&!edLastWet())return false;back(true);return true}
function edBackLine(){let n=0;while((ACT.partial||edLastWet())&&n++<400)back(true)}
/* the keys an editor answers that the log can answer too: select all, and moving through the text */
function edKey(e,mod){const log=$('#log'),k=e.key,lh=()=>parseFloat(getComputedStyle($('#logc')).lineHeight)||(prefs.lfs||16)*1.65;
  if(mod){if(k.toLowerCase()==='a'){const r=document.createRange();r.selectNodeContents($('#logc'));const s=getSelection();s.removeAllRanges();s.addRange(r);return true}
    if(k==='Backspace'){if(e.metaKey)edBackLine();else back(true);return true}
    if(k==='ArrowUp'||k==='Home'){log.scrollTo({top:0});return true}if(k==='ArrowDown'||k==='End'){log.scrollTo({top:log.scrollHeight});return true}return false}
  if(k==='ArrowUp'){log.scrollBy({top:-lh()*3});return true}if(k==='ArrowDown'){log.scrollBy({top:lh()*3});return true}
  if(k==='PageUp'){log.scrollBy({top:-log.clientHeight*.85});return true}if(k==='PageDown'){log.scrollBy({top:log.clientHeight*.85});return true}
  return false}
function indent(d){const v=clamp(ACT.ind+d,0,6);if(v===ACT.ind)return;ACT.ind=v;if(ACT.ids.length)emit('ind',{b:ACT.b,v});pxGo()}
inp.addEventListener('keydown',e=>{
  if(PB.on){e.preventDefault();return}
  const ed=editorOn()&&inlineMode();
  if((e.metaKey||e.ctrlKey)&&!e.altKey){const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();if(e.shiftKey)redo();else if(!(ed&&edTakeBack()))undo()}else if(k==='y'){e.preventDefault();redo()}else if(k==='k'){e.preventDefault();qi.focus()}else if(ed&&edKey(e,true))e.preventDefault();return}
  if(e.isComposing)return;
  if(ed&&edKey(e,false)){e.preventDefault();return}
  if(e.key==='Backspace'){e.preventDefault();back(e.altKey);return}
  if(e.key==='Enter'){e.preventDefault();enter();return}
  if(e.key==='Tab'){e.preventDefault();indent(e.shiftKey?-1:1);return}
  if(e.key==='Escape'){if(V.resp){e.preventDefault();endResp()}else inp.blur();return}});
inp.addEventListener('beforeinput',e=>{const t=e.inputType;
  if(PB.on){e.preventDefault();return}
  if(t==='insertText'||t==='insertReplacementText'){e.preventDefault();let d=e.data;if(d==null&&e.dataTransfer)d=e.dataTransfer.getData('text/plain');if(d==null)return;
    if(t==='insertReplacementText'){if(ACT.partial){ACT.partial='';d=d.replace(/\s+$/,'')}else return}typeText(d);return}
  if(t==='insertLineBreak'||t==='insertParagraph'){e.preventDefault();enter();return}
  if(t==='deleteContentBackward'){e.preventDefault();back(false);return}
  if(/^delete(Word|SoftLine|HardLine)Backward$/.test(t)){e.preventDefault();if(editorOn()&&inlineMode()&&!/Word/.test(t))edBackLine();else back(true);return}
  if(t==='insertFromPaste'||t==='insertFromDrop'){e.preventDefault();const d=e.dataTransfer&&e.dataTransfer.getData('text/plain');if(d)typeText(d);return}
  if(t==='historyUndo'){e.preventDefault();undo();return}if(t==='historyRedo'){e.preventDefault();redo();return}
  if(t!=='insertCompositionText')e.preventDefault()});
inp.addEventListener('compositionend',e=>{if(e.data){typeText(e.data)}mirror()});
inp.addEventListener('paste',e=>{const d=e.clipboardData&&e.clipboardData.getData('text/plain');if(d){e.preventDefault();typeText(d)}});
inp.addEventListener('focus',()=>{PX.focus=true;setTimeout(keepLive,60);setTimeout(keepLive,420);$('#compose').classList.add('focus');$('#app').classList.add('writing');PX.typedAt=performance.now();mirror();pxGo();cueUI()});
inp.addEventListener('blur',()=>{PX.focus=false;$('#compose').classList.remove('focus');$('#app').classList.remove('writing');pxGo()});
function focusIn(){if(PB.on)return;try{inp.focus({preventScroll:true})}catch(e){inp.focus()}}
$('#compose').addEventListener('pointerdown',e=>{if(e.target.closest('.chips button'))return;if(e.pointerType==='mouse'){e.preventDefault();focusIn()}});
$('#compose').addEventListener('click',e=>{if(!e.target.closest('.chips button'))focusIn()});
document.addEventListener('keydown',e=>{
  const a=document.activeElement,inField=a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.isContentEditable);
  if(e.key==='Escape'){for(const id of['#tedit','#modal'])$(id).hidden=true;closeInsp();if(!$('#sel').hidden)closeSel(true);if(V.resp&&a!==inp)endResp();if(PB.on&&!inField)stopPlay()}
  if(inField)return;
  if((e.metaKey||e.ctrlKey)&&!e.altKey){const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(k==='y'){e.preventDefault();redo()}else if(k==='k'){e.preventDefault();qi.focus()}return}
  if(PB.on){if(e.key===' '){e.preventDefault();togglePlay()}return}
  const printable=e.key.length===1&&!e.metaKey&&!e.ctrlKey&&!e.altKey;
  if(!$('#sel').hidden){if(printable){const si=$('#sel input');if(si)si.focus()}return}
  if(printable||e.key==='Backspace'||e.key==='Enter')focusIn()});
function chipsUI(){const box=$('#chips'),kids=[];
  if(V.resp){const c=h('span',{class:'ch resp'},h('b',{},'↳ answering '),`“${V.resp.text.length>90?V.resp.text.slice(0,90)+'…':V.resp.text}”`),x=h('button',{class:'ghost',type:'button'},'cancel');x.addEventListener('click',endResp);kids.push(c,x)}
  const ih=inheritList();if(ih.length)kids.push(h('span',{class:'ch'},'new words take',...ih.map(({T,src,off})=>{const lab=src==='lock'?`release ${T.n}`:off?`give new words ${T.n} again`:`leave ${T.n} off new words`;
    const b=h('button',{class:'chip ih'+(off?' off':''),type:'button',style:`--c:${tagCol(T)}`,'aria-label':lab,title:src==='lock'?'inherited · tap to release':src==='filter'?(off?'from the filter · tap to give it again':'from the filter · tap to leave it off'):(off?'picked · tap to give it again':'picked · tap to leave it off')},
      h('i',{class:'sw',style:`--c:${tagCol(T)}`}),T.n,src==='lock'?(()=>{const sp=h('span',{class:'src','aria-hidden':'true'});sp.innerHTML=LOCK;return sp})():null,h('span',{class:'x'},off?'+':'×'));
    b.addEventListener('click',()=>{if(src==='lock')setTag(T.id,{lock:0},'released · '+T.n);else{if(off)V.noInh.delete(T.id);else V.noInh.add(T.id);chipsUI()}});return b})));
  if(ACT.ind)kids.push(h('span',{class:'ch'},'indent '+ACT.ind));
  box.replaceChildren(...kids);
  if(box.parentElement.id==='logw'){const a=$('#logw').getBoundingClientRect(),c=$('#logc').getBoundingClientRect();box.style.left=Math.max(8,Math.round(c.left-a.left))+'px'}}
function cueUI(){const c=$('#cue');c.classList.toggle('gone',ACT.ids.length>0||!!ACT.partial);c.classList.toggle('learnt',learnt('write'))}
addEventListener('resize',()=>{pxGo();changed(CH.LOG);requestAnimationFrame(chipsUI)});

/* ---------- the title: LOG in pixels; held, it cycles its ring of names ---------- */
const RING=['LOG','THE RECORD','WHAT WAS SAID','A TRACE'];
const TI={i:0,t:0,cells:null,vis:null};
function title(word){const cv=$('#title'),g=raster(word,pxFont(),14);
  cv.width=g.w;cv.height=g.h;cv.style.width=g.w+'px';cv.style.height=g.h+'px';const x=cv.getContext('2d');x.clearRect(0,0,g.w,g.h);x.fillStyle=pal().ink;
  const order=[...Array(g.cells.length/2).keys()].sort(()=>Math.random()-.5);let k=0;const per=Math.max(4,Math.ceil(order.length/10));
  cancelAnimationFrame(TI.raf);const step=()=>{for(let j=0;j<per&&k<order.length;j++,k++){const i=order[k];x.fillRect(g.cells[2*i],g.cells[2*i+1],1,1)}if(k<order.length)TI.raf=requestAnimationFrame(step)};if(reduced){k=0;for(const i of order)x.fillRect(g.cells[2*i],g.cells[2*i+1],1,1)}else step()}
$('#brand').addEventListener('pointerenter',()=>{clearInterval(TI.t);TI.t=setInterval(()=>{TI.i=(TI.i+1)%RING.length;title(RING[TI.i])},1700)});
$('#brand').addEventListener('pointerleave',()=>{clearInterval(TI.t);if(TI.i){TI.i=0;title(RING[0])}});
