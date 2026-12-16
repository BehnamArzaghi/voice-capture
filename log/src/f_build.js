/* ---------- the builder: the filter line as cards you can stack. Same algebra, a second way in ---------- */
let BID=0,BT=null;
function toB(n){if(!n)return null;
  if(n.op==='¬'){const x=toB(n.a);x.neg=!x.neg;return x}
  if(n.op==='∩'||n.op==='∪'){const kids=[],flat=m=>{if(m.op===n.op){flat(m.a);flat(m.b)}else kids.push(toB(m))};flat(n);return{t:'g',op:n.op,kids,neg:false,id:'b'+(++BID)}}
  return{t:'l',k:n.t,v:n.v,neg:false,id:'b'+(++BID)}}
function bNorm(n){if(!n)return null;if(n.t==='l')return n;
  n.kids=n.kids.map(bNorm).filter(Boolean).flatMap(k=>k.t==='g'&&k.op===n.op&&!k.neg?k.kids:[k]);
  if(!n.kids.length)return null;if(n.kids.length===1){const k=n.kids[0];if(n.neg)k.neg=!k.neg;return k}return n}
function ser(n,inner){if(!n)return'';
  if(n.t==='l'){const s=n.k==='txt'?`"${n.v}"`:n.k==='sem'?`≈"${n.v}"`:n.k==='link'?'↳'+n.v:n.v;return(n.neg?'¬':'')+s}
  const body=n.kids.map(k=>ser(k,true)).join(` ${n.op} `);return n.neg?`¬(${body})`:inner?`(${body})`:body}
function toP(n){if(n.t==='l'){const p={t:n.k,v:n.v};return n.neg?{op:'¬',a:p}:p}let p=toP(n.kids[0]);for(let i=1;i<n.kids.length;i++)p={op:n.op,a:p,b:toP(n.kids[i])};return n.neg?{op:'¬',a:p}:p}
function bFind(n,id,parent=null){if(!n)return null;if(n.id===id)return{n,parent};if(n.t==='g')for(const k of n.kids){const r=bFind(k,id,n);if(r)return r}return null}
function bInside(n,id){if(!n)return false;if(n.id===id)return true;return n.t==='g'&&n.kids.some(k=>bInside(k,id))}
function bDetach(id){const r=bFind(BT,id);if(!r)return null;if(!r.parent){const n=BT;BT=null;return n}r.parent.kids.splice(r.parent.kids.indexOf(r.n),1);return r.n}
function bCommit(){BT=bNorm(BT);const q=BT?ser(BT,false):'';if(!q)V.editDef=null;setQ(q)}
function bCount(st,n){const M=memoFor(st),k='b:'+ser(n,false);if(M.has(k))return M.get(k);let r;try{r=evalN(st,toP(n))}catch(e){r=new Set()}M.set(k,r);return r}
function leafLook(n,st){if(n.k==='sem')return{label:`≈ ${n.v}`,c:pal().acc,kind:'meaning'};if(n.k==='txt')return{label:`“${n.v}”`,c:pal().ink3,kind:'words'};if(n.k==='link')return{label:'↳'+n.v,c:pal().acc,kind:'link'};
  const lo=n.v.toLowerCase();if(SYS[lo])return{label:`${SYS[lo]} ${lo}`,c:pal().ink2,kind:'set'};const T=tagByName(lo,st);return T?{label:T.n,c:tagCol(T,st),kind:T.def?'made':'tag'}:{label:n.v,c:pal().ink3,kind:'words'}}
const OPN={'∪':['any of','none of'],'∩':['all of','not all of']};
function venn(op,neg){const ns='http://www.w3.org/2000/svg',id='vm'+Math.random().toString(36).slice(2,7),a='<circle cx="9" cy="8" r="6"/>',b='<circle cx="17" cy="8" r="6"/>';let fill;
  if(op==='∪'&&!neg)fill=`<g fill="var(--gc)" fill-opacity=".55">${a}${b}</g>`;
  else if(op==='∩'&&!neg)fill=`<clipPath id="${id}">${a}</clipPath><g clip-path="url(#${id})" fill="var(--gc)" fill-opacity=".7">${b}</g>`;
  else if(op==='∪')fill=`<mask id="${id}"><rect width="26" height="16" fill="#fff"/><g fill="#000">${a}${b}</g></mask><rect width="26" height="16" fill="var(--gc)" fill-opacity=".45" mask="url(#${id})"/>`;
  else fill=`<clipPath id="${id}c">${a}</clipPath><mask id="${id}"><rect width="26" height="16" fill="#fff"/><g clip-path="url(#${id}c)" fill="#000">${b}</g></mask><rect width="26" height="16" fill="var(--gc)" fill-opacity=".45" mask="url(#${id})"/>`;
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('class','venn');svg.setAttribute('width','26');svg.setAttribute('height','16');svg.setAttribute('viewBox','0 0 26 16');svg.setAttribute('aria-hidden','true');
  svg.innerHTML=fill+`<g fill="none" stroke="var(--ink2)" stroke-width="1">${a}${b}</g>`;return svg}
function nodeEl(n,st,N){
  const set=bCount(st,n);
  if(n.t==='l'){const L=leafLook(n,st),el=h('div',{class:'bc','data-id':n.id,'data-neg':n.neg?'':null,style:`--c:${L.c}`,title:L.kind},
      h('span',{class:'bn'},L.label),h('span',{class:'bctl'},h('button',{class:'bnot',type:'button','aria-pressed':String(n.neg),'aria-label':`not ${L.label}`,title:'not'},'¬'),h('button',{class:'bx',type:'button','aria-label':`remove ${L.label}`,title:'remove'},'×')),
      h('span',{class:'bm',title:plural(set.size,'word')},h('span',{class:'bk'},String(set.size)),h('span',{class:'bar',style:`--f:${(set.size/N).toFixed(4)}`},h('i'))),
      dzEl());
    const T=n.k==='name'?tagByName(n.v,st):null,cx=isCx(T,st);
    if(cx){el.dataset.g=T.id;const x=h('button',{class:'tg-x',type:'button','aria-expanded':'false',title:'hover to open · tap to keep open'},'▸');x.addEventListener('click',e=>{e.stopPropagation();lnToggle(el,T.id)});el.querySelector('.bctl').prepend(x)}
    if(n.k==='name')el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){MM.hover=n.v;mmGo();if(cx)lnArm(el,T.id)}});el.addEventListener('pointerleave',e=>{MM.hover=null;mmGo();if(cx)lnDisarm(el,e)});
    return el}
  const kids=[];n.kids.forEach((k,i)=>{if(i)kids.push(h('i',{class:'opg','aria-hidden':'true'},n.op));kids.push(nodeEl(k,st,N))});
  return h('div',{class:'bg','data-id':n.id,'data-op':n.op,'data-neg':n.neg?'':null},
    h('div',{class:'bgh'},h('button',{class:'bop',type:'button','aria-label':`switch to ${n.op==='∪'?'all of':'any of'}`},h('b',{},n.neg?'¬'+n.op:n.op),OPN[n.op][n.neg?1:0]),venn(n.op,n.neg),
      h('span',{class:'bk',title:plural(set.size,'word')},String(set.size)),h('button',{class:'bnot',type:'button','aria-pressed':String(n.neg),'aria-label':'not this group'},'¬'),h('button',{class:'bx',type:'button','aria-label':'remove this group'},'×')),
    h('div',{class:'bgk'},kids))}
function renderBld(){if(DG.on)return;const box=$('#bld'),st=VIEW();let tree=null;
  if(V.bad){box.replaceChildren(h('p',{class:'hint'},'the filter line does not parse yet; finish it there and the cards return.'));return}
  try{tree=toB(parse(lex(V.q)))}catch(e){tree=null}BT=bNorm(tree);const N=Math.max(1,st.order.length);
  const zone=h('div',{class:'bz','data-drop':'root'},BT?nodeEl(BT,st,N):null,h('p',{class:'hint'},BT?'on a card: left ∪ any · middle ⊂ inside · right ∩ all. on a panel: join it. drag out to remove.':'drag tags here, or onto each other anywhere. left ∪ any · middle ⊂ inside · right ∩ all.'));
  const kids=[zone];
  if(BT){const set=bCount(st,BT),blocks=new Set();for(const id of set){const w=st.W.get(id);if(w&&w.b!==ACT.b)blocks.add(w.b)}
    const res=h('div',{class:'bres'},h('b',{},plural(set.size,'word')),plural(blocks.size,'block'));
    const ed=V.editDef&&S.T.get(V.editDef);
    if(ed&&!ed.del&&!PB.on){const b=h('button',{class:'ghost',type:'button'},`save to ${ed.n}`);b.addEventListener('click',()=>{try{parse(lex(V.q));setTag(ed.id,{def:V.q},'redefined · '+ed.n)}catch(e){}});res.append(b)}
    const single=BT.t==='l'&&!BT.neg&&BT.k==='name';
    if(!single&&!PB.on){const inp=h('input',{placeholder:'name it to keep it','aria-label':'Name for a tag made from this',maxlength:'40',autocomplete:'off',autocapitalize:'off',spellcheck:'false'});
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){const g=makeTag(inp.value,{def:V.q,pin:1});if(g)setQ(S.T.get(g).n)}});res.append(h('div',{class:'field'},inp))}
    const cl=h('button',{class:'ghost',type:'button'},'clear');cl.addEventListener('click',()=>{V.editDef=null;setQ('')});res.append(cl);kids.push(res)}
  box.replaceChildren(...kids);lnRefresh()}
$('#bld').addEventListener('click',e=>{if(eaten())return;const b=e.target.closest('button');if(!b)return;const host=b.closest('[data-id]');if(!host)return;const r=bFind(BT,host.dataset.id);if(!r)return;
  if(b.classList.contains('bx')){bDetach(host.dataset.id);bCommit()}
  else if(b.classList.contains('bnot')){r.n.neg=!r.n.neg;bCommit()}
  else if(b.classList.contains('bop')){r.n.op=r.n.op==='∪'?'∩':'∪';bCommit()}});
$('#bld').addEventListener('pointerdown',e=>{if(e.target.closest('button,input'))return;const card=e.target.closest('.bc'),gh=e.target.closest('.bgh');const host=card||(gh&&gh.closest('.bg'));if(!host)return;
  const r=bFind(BT,host.dataset.id);if(!r)return;const look=r.n.t==='l'?leafLook(r.n,VIEW()):{label:OPN[r.n.op][r.n.neg?1:0]+' …',c:r.n.op==='∪'?'#3D7FB8':pal().acc};
  dgArm(e,{k:'node',id:r.n.id,v:look.label,c:look.c},{el:host,hold:false})});

/* ---------- dragging, like app icons: lift, carry, and let the cards act out what the drop will do ---------- */
const DG={p:null,on:false,ghost:null,tgt:null,eatUntil:0};
const eaten=()=>performance.now()<DG.eatUntil;
function dgArm(e,payload,o){if(PB.on||e.button>0)return;const p={payload,x:e.clientX,y:e.clientY,id:e.pointerId,el:o.el,mouse:e.pointerType==='mouse',ready:e.pointerType==='mouse'||!o.hold,onHold:o.onHold,held:false};
  clearTimeout(DG.p&&DG.p.timer);DG.p=p;if(!p.ready)p.timer=setTimeout(()=>{p.ready=true;p.held=true;p.el&&p.el.classList.add('lift');try{navigator.vibrate&&navigator.vibrate(8)}catch(_){}},380)}
const dgItems=pl=>pl.k==='tags'?pl.list:[{v:pl.v,c:pl.c}];
function dgBegin(e){const p=DG.p,pl=p.payload;DG.on=true;document.body.classList.add('dragging');document.body.classList.toggle('dgtags',pl.k==='tags');if(typeof litWords==='function')litWords(null);tipHide();$('#bld').classList.add('dragging');(pl.els||[p.el]).forEach(x=>x&&x.classList.add('lift'));getSelection().removeAllRanges();
  /* with the build box open, a lifted tag goes to the build; with it folded away, tags combine straight into new sets on the cards themselves */
  DG.direct=!buildOpen();OUT.drag=true;document.body.classList.toggle('direct',DG.direct);lnClose();
  const items=dgItems(pl);DG.ghost=h('div',{class:'ghostc'+(items.length>1?' many':'')},items.slice(0,3).map((it,i)=>h('div',{class:'bc gc',style:`--c:${it.c||pal().ink3};--k:${i}`},h('span',{class:'bn'},it.v))),
    items.length>1?h('b',{class:'gn'},String(items.length)):null,h('span',{class:'rmt'},'remove'),h('span',{class:'gcap'}));document.body.append(DG.ghost);dgMove(e)}
function dgClear(){$$('.t-or,.t-and,.t-sub,.t-in,.t-root,.t-pin,.t-log,.t-list,.t-q').forEach(x=>x.classList.remove('t-or','t-and','t-sub','t-in','t-root','t-pin','t-log','t-list','t-q'));$$('[data-z3]').forEach(x=>x.removeAttribute('data-z3'));$$('[data-zl]').forEach(x=>x.removeAttribute('data-zl'))}
function srcTag(pl){if(pl.k==='tags')return pl.list.length===1&&pl.list[0].g?S.T.get(pl.list[0].g):null;const r=bFind(BT,pl.id);return r&&r.n.t==='l'&&r.n.k==='name'&&!r.n.neg?tagByName(r.n.v):null}
function cardTarget(card,x,pl){const side=card.classList.contains('tc');let name;if(side)name=card.dataset.n;else{const r=bFind(BT,card.dataset.id);name=r&&r.n.t==='l'&&r.n.k==='name'?r.n.v:null}
  const T=name&&!SYS[name.toLowerCase()]?tagByName(name):null,R=card.getBoundingClientRect(),f=(x-R.left)/R.width;
  let subOK=false;if(T){if(pl.k==='tags')subOK=pl.list.every(it=>it.g&&it.g!==T.id);else{const X=srcTag(pl);subOK=!!X&&X.id!==T.id}}
  return{k:side?'card':'leaf',id:card.dataset.id,name,T,el:card,z3:subOK,op:subOK?(f<1/3?'∪':f>2/3?'∩':'⊂'):(f<.5?'∪':'∩')}}
function dgTarget(x,y){const t=dgTarget0(x,y);t.src=document.elementFromPoint(x,y);return t}
function dgTarget0(x,y){const pl=DG.p.payload,el=document.elementFromPoint(x,y);if(!el)return{k:'none'};
  /* the filter: three places to let go, any of, all of, not */
  const qf=el.closest('#qf');if(qf){if(pl.k!=='tags'||PB.on)return{k:'noop'};const R=qf.getBoundingClientRect(),f=(x-R.left)/R.width;return{k:'q',el:qf,op:DG.alt?'¬':f<1/3?'∪':f<2/3?'∩':'¬'}}const srcN=pl.k==='node'?bFind(BT,pl.id):null,inSrc=id=>srcN&&bInside(srcN.n,id);
  /* inside an opened tag: drop beside a part (any of), onto it (all of), or anywhere in the panel to add to the whole */
  const lp=el.closest('.lp');if(lp){if(pl.k!=='tags'||PB.on)return{k:'noop'};const g=lp.dataset.g;if(pl.list.some(it=>it.g===g))return{k:'noop'};
    const it=el.closest('[data-b],[data-s]');if(it&&it.closest('.lp')===lp&&!it.classList.contains('lp')){const F=pl.from;if(F&&F.g===g&&((F.b&&F.b===it.dataset.b)||(F.s&&F.s===it.dataset.s)))return{k:'noop'};
      const R=it.getBoundingClientRect(),f=(x-R.left)/R.width,nm=it.dataset.t==='name'?it.dataset.v:null,PT=it.dataset.s?S.T.get(it.dataset.s):nm?tagByName(nm):null;
      const subOK=!!PT&&!PT.del&&!SYS[PT.n.toLowerCase()]&&pl.list.every(x=>x.g&&x.g!==PT.id&&!drawsOn(x.g,PT.id));
      return{k:it.dataset.s?'lsub':'lens',g,b:it.dataset.b,s:it.dataset.s,el:it,PT,z3:subOK,kind:lp.dataset.kind,op:subOK?(f<1/3?'∪':f>2/3?'∩':'⊂'):(f<.5?'∪':'∩')}}
    return{k:'lensroot',g,el:lp,kind:lp.dataset.kind}}
  if(el.closest('#lens'))return{k:'noop'};
  const card=el.closest('#bld .bc');if(card&&!inSrc(card.dataset.id))return cardTarget(card,x,pl);
  const grp=el.closest('#bld .bg');if(grp){if(inSrc(grp.dataset.id))return{k:'noop'};return{k:'grp',id:grp.dataset.id,el:grp}}
  const zone=el.closest('#bld .bz');if(zone)return srcN&&!srcN.parent?{k:'noop'}:{k:'root',el:zone};
  if(el.closest('#bld'))return{k:'noop'};
  const tc=el.closest('.side .tc');if(tc){if(pl.k==='tags'&&pl.list.some(it=>it.v.toLowerCase()===tc.dataset.n.toLowerCase()))return{k:'noop'};return cardTarget(tc,x,pl)}
  if(el.closest('details[data-sec="pinned"]')&&pl.k==='tags'&&pl.list.some(it=>it.g))return{k:'pin',el:$('#pinned')};
  if(el.closest('details[data-sec="all"]')&&pl.k==='tags'&&pl.list.length>1)return{k:'list',el:$('#tlist')};
  if(el.closest('#logw')&&pl.k==='tags')return{k:'log',el:$('#logw')};
  return{k:'none'}}
function dgMove(e){const G=DG.ghost;if(!G)return;DG.last={clientX:e.clientX,clientY:e.clientY,altKey:!!e.altKey};DG.alt=!!e.altKey&&DG.p.payload.k==='tags';
  const t=dgTarget(e.clientX,e.clientY);DG.tgt=t;dgClear();let x=e.clientX,y=e.clientY,mode='';
  if(t.k==='lens'||t.k==='lsub'){const R=t.el.getBoundingClientRect(),gw=G.offsetWidth||100,cy=R.top+R.height/2;t.el.dataset.zl=t.op==='∪'?'∪ any of':t.op==='∩'?'∩ all of':'⊂ inside';
    if(t.op==='∪'){x=R.right+8+gw/2;y=cy;mode='snap-or';t.el.classList.add('t-or')}else if(t.op==='∩'){x=R.right-Math.min(R.width*.35,30)+gw/2;y=cy;mode='snap-and';t.el.classList.add('t-and')}else{x=R.left+R.width/2;y=cy+2;mode='snap-sub';t.el.classList.add('t-sub')}}
  else if(t.k==='lensroot')t.el.classList.add('t-in');
  else if(t.k==='list')t.el.classList.add('t-list');
  if(t.k==='leaf'||t.k==='card'){if(t.z3)t.el.dataset.z3='';const R=t.el.getBoundingClientRect(),gw=G.offsetWidth||100,cy=R.top+R.height/2;
    /* any: the two sit side by side, both kept. all: they slide into each other, only the overlap counts. inside: the carried tag shrinks into the other */
    if(t.op==='∪'){const room=R.right+gw+18<innerWidth;x=room?R.right+12+gw/2:R.left-12-gw/2;y=cy;mode='snap-or';t.el.classList.add('t-or');t.el.style.setProperty('--sh',room?'-8px':'8px')}
    else if(t.op==='∩'){x=R.right+gw*.08;y=cy;mode='snap-and';t.el.classList.add('t-and')}
    else{x=R.left+R.width/2;y=cy+2;mode='snap-sub';t.el.classList.add('t-sub')}}
  else if(t.k==='grp')t.el.classList.add('t-in');else if(t.k==='root')t.el.classList.add('t-root');else if(t.k==='pin')t.el.classList.add('t-pin');else if(t.k==='log')t.el.classList.add('t-log');else if(t.k==='q'){t.el.classList.add('t-q');t.el.dataset.z=t.op}
  G.classList.remove('snap-or','snap-and','snap-sub');if(mode)G.classList.add(mode);G.style.left=x+'px';G.style.top=y+'px';G.classList.toggle('rm',t.k==='none'&&(DG.p.payload.k==='node'||!!(DG.p.payload.from&&GR.edit)));
  G.classList.toggle('neg',DG.alt);const cap=G.querySelector('.gcap'),ct=dgCap(t);if(cap){cap.textContent=ct;cap.hidden=!ct}
  dgSpring(t)}
/* says, on the carried card, what letting go will do */
function dgCap(t){const neg=DG.alt,on=n=>n.length>18?n.slice(0,17)+'…':n,tn=g=>on((S.T.get(g)||{}).n||'');
  switch(t.k){
    case'card':case'leaf':if(t.op==='⊂')return'inside '+on(t.name||'');
      if(t.k==='card'&&DG.direct){if(t.T&&V.draft===t.T.id)return(t.op==='∪'?'add · any of':'add · all of');return t.op==='∪'?(neg?'new set · any of, not':'new set · any of'):(neg?'new set · without':'new set · all of')}
      return(t.op==='∪'?'any of':'all of')+(neg?', not':'')+' · build';
    case'lens':case'lsub':if(t.op==='⊂')return'inside '+on(t.PT?t.PT.n:'');return(t.op==='∪'?'group · any of':'group · all of')+(neg?', not':'')+' · in '+tn(t.g);
    case'lensroot':return(t.kind==='hold'?'inside ':'into ')+tn(t.g);
    case'q':return t.op==='∪'?'filter · any of':t.op==='∩'?'filter · all of':'filter · not';
    case'list':return'new set · any of these';case'pin':return'pin';case'log':return neg?'filter · not':'filter';
    case'grp':return'join this group';case'root':return'build';default:return''}}
/* hold a carried tag over a made tag and it opens, like a folder, so the drop can go inside it */
function dgSpring(t){let sp=null;if((t.k==='card'||t.k==='leaf')&&t.T&&isCx(t.T)&&t.op!=='⊂')sp={el:t.el,g:t.T.id,card:true};else if((t.k==='lens'||t.k==='lensroot')&&t.src){const x=t.src.closest('[data-x]');if(x&&x.closest('.lp'))sp={el:x,g:x.dataset.x,card:false}}
  if(!sp||sp.el!==DG.sprEl){clearTimeout(DG.sprT);DG.sprEl=sp&&sp.el;if(sp)DG.sprT=setTimeout(()=>{if(!DG.on)return;if(sp.card){if(sp.el.classList.contains('tc')){grOpen(sp.el,sp.g,false,true)}else if(!(LN.el&&LN.g===sp.g))lnOpen(sp.el,sp.g,false)}else if(sp.el.closest('.cin'))grExpand(sp.el);else lnExpand(sp.el)},sp.card?560:400)}
  if(GR.g&&!GR.pinned){const inG=t.src&&GR.card&&GR.card.contains(t.src);if(inG){clearTimeout(GR.tClose)}else grLater(700)}
  if(LN.el){const inL=t.src&&(LN.el.contains(t.src)||(LN.anchor&&LN.anchor.contains(t.src)));if(inL){clearTimeout(LN.tDrag);LN.tDrag=0}else if(!LN.tDrag)LN.tDrag=setTimeout(()=>{LN.tDrag=0;if(DG.on)lnClose()},700)}}
const leafOf=v=>({t:'l',k:'name',v,neg:false,id:'b'+(++BID)});
function findLeaf(n,name){if(!n)return null;if(n.t==='l')return n.k==='name'&&!n.neg&&n.v.toLowerCase()===name.toLowerCase()?n:null;for(const k of n.kids){const r=findLeaf(k,name);if(r)return r}return null}
function combineAt(id,op,nodes){const r=bFind(BT,id);if(!r)return;const P=r.parent;if(P&&P.op===op&&!P.neg)P.kids.splice(P.kids.indexOf(r.n)+1,0,...nodes);else{const g={t:'g',op,kids:[r.n,...nodes],neg:false,id:'b'+(++BID)};if(!P)BT=g;else P.kids[P.kids.indexOf(r.n)]=g}}
function addRoot(nodes,op){if(!BT){BT=nodes.length===1?nodes[0]:{t:'g',op,kids:nodes,neg:false,id:'b'+(++BID)};return}if(BT.t==='g'&&!BT.neg)BT.kids.push(...nodes);else BT={t:'g',op:'∩',kids:[BT,...nodes],neg:false,id:'b'+(++BID)}}
function pinTags(gs){const pins=liveTags().filter(x=>x.pin).sort(byOrd).map(x=>x.id),add=gs.filter(g=>!pins.includes(g));if(!add.length){toast('already pinned');return}
  act('pinned · '+add.map(g=>S.T.get(g).n).join(', '),add.map((g,i)=>['tg',{g,set:{pin:1,ord:pins.length+i}}]),add.map(g=>{const X=S.T.get(g);return['tg',{g,set:{pin:0,ord:X.ord??null}}]}))}
function dgDrop(){const p=DG.p,t=DG.tgt||{k:'none'},pl=p.payload,neg=DG.alt;dgClear();
  /* a part carried out of a set being reworked, and let go in open space: it leaves that set */
  if(t.k==='none'&&pl.from&&GR.edit){const F=pl.from,T=S.T.get(F.g);if(!T)return;if(F.s){removeSub(F.g,F.s);sound('strike');return}const tree=LN.trees.get(F.panel);if(!tree||!F.b)return;const r=bFind(tree,F.b);const lab=r&&r.n.t==='l'?leafLook(r.n,S).label:'a part',nt=tDetach(tree,F.b),kd=F.panel&&F.panel.dataset?F.panel.dataset.kind:'def';if(!nt&&kd==='def'){toast('a made tag keeps at least one part');return}putTree(F.g,kd,nt,`${lab} out of ${T.n}`);sound('strike');return}
  if(t.k==='noop'||t.k==='none'&&pl.k!=='node')return;
  if(t.k==='pin'){pinTags(pl.list.filter(it=>it.g).map(it=>it.g));return}
  if(t.k==='q'){const have=queryNames(V.q),mode=t.op==='∪'?'or':t.op==='¬'?'not':'and';for(const it of pl.list){const lo=it.v.toLowerCase();if(have.pos.has(lo)||have.neg.has(lo))continue;qToggle(it.v,mode)}sound('tick');msClear();return}
  if((t.k==='leaf'||t.k==='card')&&t.op==='⊂'&&t.T){const kids=pl.k==='tags'?pl.list.map(it=>it.g):[srcTag(pl)&&srcTag(pl).id];addSub(t.T.id,kids);sound('tick');return}
  const mk=()=>pl.list.map(it=>{const n=leafOf(it.v);n.neg=neg;return n});
  /* into an opened tag's recipe, or among what it holds */
  /* among a set's parts: into a part's own tag, or grouped with it (any of / all of), inside this set, as deep as the sets go */
  if(t.k==='lens'||t.k==='lsub'){const P=S.T.get(t.g);if(!P)return;const F=pl.from&&pl.from.g===t.g?pl.from:null,panel=t.el.closest('.lp'),kind=panel?panel.dataset.kind:t.kind;
    if(!F){const bad=pl.list.find(it=>it.g&&drawsOn(it.g,t.g));if(bad){toast(`${bad.v} already draws on ${P.n}`);return}}
    let tree=LN.trees.get(panel)||(kind==='def'?defTree(P):grpTree(P)),sub=(P.sub||[]).filter(g=>{const X=S.T.get(g);return X&&!X.del}),nodes=null;
    const leave=()=>{if(!F)return true;if(F.s){sub=sub.filter(x=>x!==F.s);return true}if(F.b&&tree){const r=bFind(tree,F.b);if(!r||(t.b&&(t.b===F.b||bInside(r.n,t.b))))return false;nodes=[r.n];tree=tDetach(tree,F.b);return true}return false};
    const patch=()=>{const p={};const s0=(P.sub||[]).filter(g=>{const X=S.T.get(g);return X&&!X.del});if(sub.join()!==s0.join())p.sub=sub.length?sub:null;
      const q=tree?ser(bNorm(tree),false):'';if(kind==='def'){if(!q){toast('a made tag keeps at least one part');return null}if(q!==P.def)p.def=q}else if((q||null)!==(P.grp||null))p.grp=q||null;return p};
    if(t.op==='⊂'&&t.PT){const X=t.PT,kids=pl.list.map(it=>it.g).filter(Boolean);if(!kids.length){toast('only a tag can go inside another');return}if(!leave())return;
      const xs=(X.sub||[]).filter(g=>{const Y=S.T.get(g);return Y&&!Y.del}),nx=[...xs,...kids.filter(k=>!xs.includes(k)&&k!==X.id)];const pp=patch();if(!pp)return;
      const evs=[['tg',{g:X.id,set:{sub:nx}}]],inv=[['tg',{g:X.id,set:{sub:X.sub||null}}]];if(Object.keys(pp).length){evs.push(['tg',{g:P.id,set:pp}]);inv.push(['tg',{g:P.id,set:Object.fromEntries(Object.keys(pp).map(k=>[k,P[k]??null]))}])}
      act(`${pl.list.map(i=>i.v).join(', ')} inside ${X.n}`,evs,inv);sound('tick');msClear();return}
    if(!leave())return;if(!nodes){nodes=F&&F.s?[leafOf((S.T.get(F.s)||{}).n||'')]:mk();if(F&&F.s&&neg)nodes[0].neg=true}else if(neg)nodes.forEach(n=>n.neg=!n.neg);
    if(t.k==='lsub'){const Y=S.T.get(t.s);if(!Y)return;sub=sub.filter(x=>x!==t.s);tree=tTop(tree,'∪',[{t:'g',op:t.op,kids:[leafOf(Y.n),...nodes],neg:false,id:'b'+(++BID)}])}
    else tree=tCombine(tree,t.b,t.op,nodes);
    const pp=patch();if(!pp||!Object.keys(pp).length)return;setTag(P.id,pp,`${pl.list.map(i=>i.v).join(', ')} · ${t.op==='∪'?'any of':'all of'} · in ${P.n}`);sound('tick');msClear();return}
  /* moved within the same set: taken from where it was and put where it lands */
  if((t.k==='lens'||t.k==='lensroot')&&pl.from&&pl.from.g===t.g&&pl.from.b&&!(t.k==='lensroot'&&t.kind==='hold')){const T=S.T.get(t.g),panel=t.k==='lens'?t.el.closest('.lp'):t.el,tree=LN.trees.get(panel);if(!T||!tree)return;
    const r=bFind(tree,pl.from.b);if(!r)return;if(t.k==='lens'&&(t.b===pl.from.b||bInside(r.n,t.b)))return;const node=r.n;if(neg)node.neg=!node.neg;let nt=tDetach(tree,pl.from.b);if(!nt)return;
    nt=t.k==='lens'?tCombine(nt,t.b,t.op,[node]):tTop(nt,'∪',[node]);putTree(t.g,panel.dataset.kind,nt,'moved within '+T.n);sound('tick');return}
  if(t.k==='lens'||t.k==='lensroot'){const T=S.T.get(t.g);if(!T)return;const bad=pl.list.find(it=>it.g&&drawsOn(it.g,t.g));if(bad){toast(`${bad.v} already draws on ${T.n}`);return}
    if(t.k==='lensroot'&&t.kind==='hold'){const F=pl.from;if(F&&F.g===t.g&&F.b){/* out of a group, back among the set's own parts */const tree=LN.trees.get(t.el)||grpTree(T),kids=pl.list.map(it=>it.g).filter(Boolean);if(!tree||!kids.length)return;const nt=tDetach(tree,F.b),q=nt?ser(bNorm(nt),false):'',cur=(T.sub||[]).filter(g=>{const X=S.T.get(g);return X&&!X.del});setTag(t.g,{grp:q||null,sub:[...cur,...kids.filter(k=>!cur.includes(k))]},`${pl.list.map(i=>i.v).join(', ')} back in ${T.n}`);sound('tick');return}
      addSub(t.g,pl.list.map(it=>it.g).filter(Boolean));sound('tick');return}
    const panel=t.k==='lens'?t.el.closest('.lp'):t.el,tree=LN.trees.get(panel)||defTree(T),nodes=mk();
    setDef(t.g,t.k==='lens'?tCombine(tree,t.b,t.op,nodes):tTop(tree,'∪',nodes),`${pl.list.map(i=>i.v).join(', ')} into ${T.n}`);sound('tick');msClear();return}
  /* several picked tags let go on the open list: a new set of any of them */
  if(t.k==='list'){const ns=pl.list.map(it=>it.v);newSet(ns.join(' ∪ '),ns.join('-or-'));sound('tick');msClear();return}
  /* the build box folded away: two tags meeting make a new set, waiting to be named; a set still being named takes more */
  if(t.k==='card'&&DG.direct&&pl.k==='tags'){const ns=pl.list.map(it=>it.v);
    if(t.T&&V.draft===t.T.id){const bad=pl.list.find(it=>it.g&&drawsOn(it.g,t.T.id));if(bad){toast(`${bad.v} already draws on ${t.T.n}`);return}setDef(t.T.id,tTop(defTree(t.T),t.op,mk()),`${ns.join(', ')} into ${t.T.n}`);draftFocus(false)}
    else{const def=[t.name,...ns.map(n=>(neg?'¬':'')+n)].join(` ${t.op} `),hint=neg?`${t.name}-without-${ns.join('-')}`:[t.name,...ns].join(t.op==='∪'?'-or-':'-and-');newSet(def,hint)}
    sound('tick');msClear();return}
  let nodes;if(pl.k==='node'){const n=bDetach(pl.id);if(!n)return;nodes=[n]}else nodes=mk();
  if(t.k==='leaf')combineAt(t.id,t.op,nodes);
  else if(t.k==='card'){const lf=findLeaf(BT,t.name);if(lf)combineAt(lf.id,t.op,nodes);else addRoot([{t:'g',op:t.op,kids:[leafOf(t.name),...nodes],neg:false,id:'b'+(++BID)}],'∩')}
  else if(t.k==='grp'){const r=bFind(BT,t.id);if(r)r.n.kids.push(...nodes)}
  else if(t.k==='root'||t.k==='log')addRoot(nodes,nodes.length>1?'∪':'∩');
  sound('tick');bCommit();if(pl.k==='tags')msClear()}
function dgEnd(){const p=DG.p;if(p){clearTimeout(p.timer);(p.payload.els||[p.el]).forEach(x=>x&&x.classList.remove('lift'))}if(DG.ghost){DG.ghost.remove();DG.ghost=null}const was=DG.on;DG.p=null;DG.on=false;DG.tgt=null;DG.alt=false;clearTimeout(DG.sprT);DG.sprEl=null;document.body.classList.remove('dragging','direct','dgtags');$('#bld').classList.remove('dragging');dgClear();
  clearTimeout(LN.tDrag);LN.tDrag=0;if(was&&GR.g&&!GR.pinned)grLater(500);if(was&&LN.el&&!LN.pinned){lnRefresh();if(!LN.el||!LN.el.matches(':hover'))lnLater(500)}}
document.addEventListener('pointermove',e=>{const p=DG.p;if(!p||e.pointerId!==p.id)return;const d=Math.hypot(e.clientX-p.x,e.clientY-p.y);
  if(!DG.on){if(!p.ready){if(d>9){clearTimeout(p.timer);DG.p=null}return}if(d<5)return;dgBegin(e);return}e.preventDefault();dgMove(e)},{passive:false});
document.addEventListener('pointerup',e=>{const p=DG.p;if(!p||e.pointerId!==p.id)return;if(DG.on){DG.eatUntil=performance.now()+250;dgDrop();dgEnd();return}
  if(p.held&&p.onHold){DG.eatUntil=performance.now()+500;p.onHold()}dgEnd()});
document.addEventListener('pointercancel',e=>{if(DG.p&&e.pointerId===DG.p.id)dgEnd()});
document.addEventListener('touchmove',e=>{if(DG.on||DG.p&&DG.p.held)e.preventDefault()},{passive:false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&DG.on){DG.tgt={k:'noop'};dgEnd()}});
/* option / alt while carrying: the carried tags go in as not */
const dgAlt=e=>{if(e.key==='Alt'&&DG.on&&DG.last){DG.last.altKey=e.type==='keydown';dgMove(DG.last)}};document.addEventListener('keydown',dgAlt);document.addEventListener('keyup',dgAlt);

/* ---------- the tags panel can be made wider, so nested sets have room ---------- */
{const gp=$('#tgrip');let d=null;const set=w=>{prefs.tw=Math.round(clamp(w,190,Math.min(640,innerWidth*.55)));applyLook()};
  gp.addEventListener('pointerdown',e=>{d={x:e.clientX,w:$('#tags').offsetWidth};gp.setPointerCapture(e.pointerId);gp.classList.add('on');e.preventDefault()});
  gp.addEventListener('pointermove',e=>{if(d)set(d.w+e.clientX-d.x)});
  const end=()=>{if(!d)return;d=null;gp.classList.remove('on');savePrefs();changed(CH.LOG);pxGo()};gp.addEventListener('pointerup',end);gp.addEventListener('pointercancel',end);
  gp.addEventListener('dblclick',()=>{set(272);savePrefs();changed(CH.LOG)});
  gp.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();set((prefs.tw||272)+(e.key==='ArrowLeft'?-16:16));savePrefs();changed(CH.LOG)}})}
