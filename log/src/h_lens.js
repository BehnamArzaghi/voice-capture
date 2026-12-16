/* ---------- the lens: a made tag, or one that holds others, swells open where it sits.
   any of: the parts sit side by side. all of: the parts overlap and only the shared middle is lit.
   without: a hatched piece bites out of the lit part. A part that is itself made of others opens the same way,
   in the same window, as deep as the record goes ---------- */
const LN={el:null,lin:null,anchor:null,where:'side',g:null,pinned:false,path:[],tOpen:0,tClose:0,tDeep:0,tDrag:0,dwellEl:null,trees:new WeakMap(),lastPT:'mouse'};
const liveSubs=(T,st=S)=>(T&&T.sub||[]).map(g=>st.T.get(g)).filter(X=>X&&!X.del);
const isCx=(T,st=S)=>!!T&&!T.del&&!!(T.def||T.grp||liveSubs(T,st).length);
function grpTree(T){if(!T||!T.grp)return null;try{return bNorm(toB(parse(lex(normQ(T.grp)))))}catch(e){return null}}
/* a set's arrangement is its recipe (made from parts) or, for a set that holds parts, its unnamed groups */
function putTree(g,kind,tree,label){if(kind==='def')return setDef(g,tree,label);const T=S.T.get(g);if(!T)return false;const q=tree?ser(bNorm(tree),false):'';if((q||null)===(T.grp||null))return false;setTag(g,{grp:q||null},label);return true}
/* the separate build box is retired: sets are made and reworked on the cards themselves */
const buildOpen=()=>false;
function defTree(T){if(!T||!T.def)return null;try{return bNorm(toB(parse(lex(normQ(T.def)))))}catch(e){return null}}

/* the same small algebra as the builder, on any tag's recipe */
function tCombine(root,id,op,nodes){const r=bFind(root,id);if(!r)return tTop(root,op,nodes);const P=r.parent;
  if(r.n.t==='g'&&r.n.op===op&&!r.n.neg){r.n.kids.push(...nodes);return root}
  if(P&&P.op===op&&!P.neg){P.kids.splice(P.kids.indexOf(r.n)+1,0,...nodes);return root}
  const g={t:'g',op,kids:[r.n,...nodes],neg:false,id:'b'+(++BID)};if(!P)return g;P.kids[P.kids.indexOf(r.n)]=g;return root}
function tTop(root,op,nodes){if(!root)return nodes.length===1?nodes[0]:{t:'g',op,kids:nodes,neg:false,id:'b'+(++BID)};
  if(root.t==='g'&&root.op===op&&!root.neg){root.kids.push(...nodes);return root}return{t:'g',op,kids:[root,...nodes],neg:false,id:'b'+(++BID)}}
function tDetach(root,id){const r=bFind(root,id);if(!r)return root;if(!r.parent)return null;r.parent.kids.splice(r.parent.kids.indexOf(r.n),1);return root}
function namesIn(def){try{return lex(normQ(def)).filter(t=>t.t==='name').map(t=>t.v.toLowerCase())}catch(e){return[]}}
/* does tag g draw on target, through its recipe or what it holds? (a loop would make a set of nothing) */
function drawsOn(g,target,seen=new Set()){if(g===target)return true;if(seen.has(g))return false;seen.add(g);const T=S.T.get(g);if(!T||T.del)return false;
  for(const n of[...(T.def?namesIn(T.def):[]),...(T.grp?namesIn(T.grp):[])]){const X=tagByName(n);if(X&&drawsOn(X.id,target,seen))return true}
  for(const x of T.sub||[])if(drawsOn(x,target,seen))return true;return false}
function setDef(g,tree,label){const T=S.T.get(g);if(!T)return false;const q=tree?ser(bNorm(tree),false):'';
  if(!q){toast('a made tag keeps at least one part');return false}if(q===T.def)return false;setTag(g,{def:q},label||('recipe · '+T.n));return true}

/* ---------- parts, drawn ---------- */
const lnCount=(st,n)=>bCount(st,n.neg?Object.assign({},n,{neg:false}):n).size;
function lnLook(st,n){const L=leafLook(n,st),T=n.k==='name'?tagByName(n.v,st):null;return{L,T,cx:isCx(T,st)}}
function lnRm(el){if(!PB.on){el.append(h('i',{class:'lrm',role:'button','aria-label':'take this part out',title:'take it out'},'×'));if(el.dataset.b)el.append(h('i',{class:'lng2',role:'button','aria-label':'not: flip this part',title:'not · flips this part to its opposite'},'¬'))}return el}
function lnBits(st,n){const{L}=lnLook(st,n);return[h('i',{class:'sq'}),h('span',{class:'ln'},L.label),h('small',{},String(lnCount(st,n)))]}
function lnLeaf(st,n,cx0){const{L,T,cx}=lnLook(st,n);const ctx=cx0||null;
  if(ctx&&cx&&ctx.path[ctx.d]===T.id&&!ctx.used[ctx.d]){ctx.used[ctx.d]=1;return lnRm(grFrame(st,T,ctx,{'data-b':n.id,'data-v':n.v}))}
  return lnRm(h('button',{type:'button',class:'lc le'+(cx?' cx':''),style:`--c:${L.c}`,'data-b':n.id,'data-x':cx?T.id:null,'data-v':n.v,'data-t':n.k,'data-d':ctx?ctx.d:null,title:cx?`${L.label} · hover to open`:L.label},lnBits(st,n)))}
function lnNode(st,n,ctx){
  if(n.neg){const pos=Object.assign({},n,{neg:false});return h('span',{class:'lng','data-b':n.id},h('em',{},'not'),lnNode(st,pos,ctx))}
  if(n.t==='l')return lnLeaf(st,n,ctx);
  if(n.op==='∪')return h('span',{class:'lu le','data-b':n.id},n.kids.map(k=>lnNode(st,k,ctx)),PB.on?null:h('i',{class:'lflip',role:'button',title:'make these overlap: all of them','aria-label':'make these all of'},'∩'));
  return lnInter(st,n,ctx)}
/* the shared middle carries every colour that meets in it, as fine stripes */
function stripes(cs){const w=3,card=pal().card;return`repeating-linear-gradient(135deg,${cs.map((c,i)=>`${mixHex(card,c,.8)} ${i*w}px ${(i+1)*w}px`).join(',')})`}
function lnInter(st,n,ctx){const P=n.kids.filter(k=>!k.neg),Ng=n.kids.filter(k=>k.neg);
  if(!P.length)return h('span',{class:'lng','data-b':n.id},h('em',{},'none of'),h('span',{class:'lu'},Ng.map(k=>lnNode(st,Object.assign({},k,{neg:false}),ctx))));
  const li=h('span',{class:'li le','data-b':n.id}),cols=[];
  for(const k of P){
    if(k.t==='l'){const{L,T,cx}=lnLook(st,k);cols.push(L.c);const grow=ctx&&cx&&ctx.path[ctx.d]===T.id&&!ctx.used[ctx.d];if(grow)ctx.used[ctx.d]=1;
      li.append(lnRm(h('span',{class:'lx'+(cx?' cx':'')+(grow?' grew':''),style:`--c:${L.c}`,'data-b':k.id,'data-x':cx?T.id:null,'data-v':k.v,'data-t':k.k,'data-d':ctx?ctx.d:null,role:'button',tabindex:'0',title:cx?`${L.label} · hover to open`:L.label},h('span',{class:'lxc'},grow?grFrame(st,T,ctx,{},true):lnBits(st,k)))))}
    else{cols.push(pal().ink3);li.append(h('span',{class:'lx lxg',style:`--c:${pal().ink3}`},h('span',{class:'lxc'},lnNode(st,k,ctx))))}}
  if(Ng.length)li.append(h('span',{class:'lx ng'},h('span',{class:'lxc'},h('em',{},'not'),Ng.map(k=>lnNode(st,Object.assign({},k,{neg:false}),ctx)))));
  const set=bCount(st,n);if(P.length>1)li.append(h('i',{class:'core',style:`--stripes:${stripes(cols)}`,title:plural(set.size,'word')+' in all of them'},h('b',{},String(set.size))));
  return li}
/* lay the overlapping parts out, innermost first: two meet side by side with the lit middle between them; three or more fan out like cards in a hand */
function layLi(li){const pad=5,o=30,s=14,cH=16,bt=9,kids=[...li.children];
  const bx=kids.filter(x=>x.classList.contains('lx')&&!x.classList.contains('ng')),ng=kids.find(x=>x.classList.contains('ng')),core=kids.find(x=>x.classList.contains('core'));
  /* inside a card the room is the card's: parts wrap rather than run past its edge */
  const cinr=li.closest('.cinr');let limit=1e9;if(cinr){let nest=0,e=li.parentElement;while(e&&e!==cinr){if(e.matches('.lf,.lx'))nest++;e=e.parentElement}limit=cinr.clientWidth-8-16*nest;const mw=Math.max(80,cinr.clientWidth-8-16*nest-(bx.length>1?(bx.length-1)*14+12:12));bx.forEach(x=>x.firstElementChild.style.maxWidth=mw+'px');if(ng)ng.firstElementChild.style.maxWidth=mw+'px';
    /* two overlapping parts, one of them opened: the opened one takes the room beside the other, so it stays where the pointer found it */
    if(bx.length===2){const gi=bx.findIndex(x=>x.classList.contains('grew'));if(gi>=0){const ow=Math.ceil(bx[1-gi].firstElementChild.offsetWidth),room=limit-ow-4*pad-o-4;if(room>=120)bx[gi].firstElementChild.style.maxWidth=room+'px'}}}
  const ms=bx.map(b=>{const c=b.firstElementChild;return{c,w:Math.ceil(c.offsetWidth),h:Math.ceil(c.offsetHeight)}});
  const nm=ng?{c:ng.firstElementChild,w:Math.ceil(ng.firstElementChild.offsetWidth),h:Math.ceil(ng.firstElementChild.offsetHeight)}:null;
  const place=(el,x,y,w,hh)=>{el.style.left=Math.round(x)+'px';el.style.top=Math.round(y)+'px';el.style.width=Math.round(w)+'px';el.style.height=Math.round(hh)+'px'};
  const put=(c,x,y)=>{c.style.left=Math.round(x)+'px';c.style.top=Math.round(y)+'px'};
  const extra=ng?bt+2:0;let cr,W,H,mode;bx.forEach(b=>b.classList.remove('lit'));
  if(bx.length===1){const a=ms[0],bw=a.w+2*pad,bh=a.h+2*pad+extra;place(bx[0],0,0,bw,bh);put(a.c,pad,pad);bx[0].classList.add('lit');cr={x:0,y:0,w:bw,h:bh};W=bw;H=bh;mode=1}
  else if(bx.length===2&&ms[0].w+ms[1].w+4*pad+o<=limit){const[a,b]=ms,inner=Math.max(a.h,b.h),hh=inner+2*pad+extra,x1=a.w+2*pad;
    const tall=inner-Math.min(a.h,b.h)>12;place(bx[0],0,0,x1+o,hh);put(a.c,pad,tall?pad:pad+(inner-a.h)/2);place(bx[1],x1,0,o+b.w+2*pad,hh);put(b.c,o+pad,tall?pad:pad+(inner-b.h)/2);cr={x:x1,y:0,w:o,h:hh};W=x1+o+b.w+2*pad;H=hh;mode=2}
  else{/* an opened part leads the fan, so it stays near where the pointer found it */
    const gi=bx.findIndex(x=>x.classList.contains('grew'));if(gi>0){bx.unshift(...bx.splice(gi,1));ms.unshift(...ms.splice(gi,1))}
    /* fanned like cards in a hand: each card shows its own strip, the last its foot; strips take the height of what is in them, so an opened part can sit in one */
    const n=bx.length,Y=[0];for(let i=0;i<n-1;i++)Y.push(Y[i]+ms[i].h+pad+3);let Wc=Math.max(Math.max(...ms.map(q=>q.w))+2*pad,(n-1)*s+40);if(ng)Wc=Math.max(Wc,(n-1)*s+ms[n-1].w+2*pad+40);const Hc=Y[n-1]+cH,last=ms[n-1],lh=cH+last.h+2*pad;
    bx.forEach((b,i)=>{const q=ms[i];if(i<n-1){place(b,i*s,Y[i],Wc,Hc);put(q.c,pad,(Y[i+1]-Y[i]-q.h)/2)}else{place(b,i*s,Y[i],Wc,lh);put(q.c,pad,cH+pad)}});
    cr={x:(n-1)*s,y:Y[n-1],w:Wc-(n-1)*s,h:cH};W=(n-1)*s+Wc;H=Math.max(Y[n-2]+Hc,Y[n-1]+lh);mode=3}
  if(core){place(core,cr.x,cr.y,cr.w,cr.h);core.classList.toggle('mute',cr.w<22||cr.h<12)}
  if(ng){let x0,y0,nw,nh;
    if(mode===3){const L=ms[ms.length-1],lb=bx[bx.length-1];nw=nm.w+2*pad;nh=bt+nm.h+2*pad;y0=cr.y+cr.h-bt;put(nm.c,pad,bt+pad);x0=Math.min(cr.x+L.w+2*pad+14,cr.x+cr.w-14);
      /* no room beside the last card's name: the bite hangs straight down from the middle and that name moves below it */
      if(x0+nw>limit){x0=cr.x+4;const ly=cH+nh-bt+pad+2;put(L.c,pad,ly);lb.style.height=(ly+L.h+pad)+'px';H=Math.max(H,cr.y+ly+L.h+pad)}}
    else{nw=Math.max(nm.w+2*pad,34);nh=bt+nm.h+2*pad;x0=mode===1?Math.max(pad,cr.w-Math.max(36,cr.w*.45)):cr.x+6;y0=cr.y+cr.h-bt;put(nm.c,pad,bt+pad)}
    if(mode!==3)x0=Math.max(cr.x+4,Math.min(x0,limit-nw));place(ng,x0,y0,nw,nh);W=Math.max(W,x0+nw);H=Math.max(H,y0+nh)}
  li.style.width=Math.ceil(W)+'px';li.style.height=Math.ceil(H)+'px'}
function lnLayout(root){[...root.querySelectorAll('.li')].reverse().forEach(layLi)}

/* one panel per opened tag: the first hangs from the card, the rest follow down from the part they open */
function lnPanel(st,g,depth,ctx){const T=st.T.get(g);if(!T)return null;const tree=defTree(T),row=h('div',{class:'lb'}),subs=liveSubs(T,st);
  if(tree){const items=tree.t==='g'&&tree.op==='∪'&&!tree.neg?tree.kids:[tree];items.forEach(k=>row.append(lnNode(st,k,ctx)))}
  else if(T.def)row.append(h('span',{class:'lc own'},h('span',{class:'ln'},T.def)));
  if(!T.def&&(subs.length||T.grp)&&T.m.size)row.append(h('span',{class:'lc own',style:`--c:${tagCol(T,st)}`,title:`words tagged ${T.n} directly`},h('i',{class:'sq'}),h('span',{class:'ln'},'its own words'),h('small',{},String(T.m.size))));
  for(const X of subs){const cx=isCx(X,st);if(ctx&&cx&&ctx.path[ctx.d]===X.id&&!ctx.used[ctx.d]){ctx.used[ctx.d]=1;row.append(lnRm(grFrame(st,X,ctx,{'data-s':X.id,'data-v':X.n})));continue}row.append(lnRm(h('button',{type:'button',class:'lc le held'+(cx?' cx':''),style:`--c:${tagCol(X,st)}`,'data-s':X.id,'data-x':cx?X.id:null,'data-v':X.n,'data-t':'name','data-d':ctx?ctx.d:null,title:`${X.n}, held inside ${T.n}`},h('i',{class:'sq'}),h('span',{class:'ln'},X.n),h('small',{},String(tagSet(st,X,new Set()).size)))))}
  const gtree=T.def?null:grpTree(T);if(gtree){const items=gtree.t==='g'&&gtree.op==='∪'&&!gtree.neg?gtree.kids:[gtree];items.forEach(k=>row.append(lnNode(st,k,ctx)))}
  if(!row.childNodes.length)row.append(h('span',{class:'lnone'},'nothing inside yet'));
  const p=h('div',{class:'lp','data-g':g,'data-kind':T.def?'def':'hold',style:`--c:${tagCol(T,st)}`},
    depth&&!ctx?h('div',{class:'lh'},h('i',{class:'sq'}),h('b',{},T.n),h('small',{},plural(tagSet(st,T,new Set()).size,'word'))):null,row);
  LN.trees.set(p,tree||gtree);return p}
function lnKey(el){const p=el.closest('.lp'),x=el.dataset.x;return{x,i:p?[...p.querySelectorAll(`[data-x="${x}"]`)].indexOf(el):0}}
function lnPush(k,g,src,quiet){
  for(let i=LN.path.length-1;i>=k;i--){const P=LN.path[i];P.el.remove();if(P.src)P.src.classList.remove('on')}LN.path.length=k;
  const p=lnPanel(VIEW(),g,k);if(!p)return;const w=h('div',{class:'lpw'+(quiet?' in':'')},p);LN.lin.append(w);lnLayout(w);
  if(src){src.classList.add('on');const lr=LN.lin.getBoundingClientRect(),sr=src.getBoundingClientRect();p.style.setProperty('--nx',Math.round(sr.left+sr.width/2-lr.left)+'px');p.classList.add('deep')}
  LN.path.push({g,src,el:w,key:src?lnKey(src):null});if(!quiet){requestAnimationFrame(()=>requestAnimationFrame(()=>w.classList.add('in')));if(k)setTimeout(()=>{if(w.isConnected&&LN.el)w.scrollIntoView({block:'nearest',behavior:reduced?'auto':'smooth'})},260)}
  lnFit()}
function lnFit(){const el=LN.el,a=LN.anchor;if(!el)return;if(!a||!a.isConnected){lnClose();return}
  const r=a.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight){if(!DG.on&&!LN.pinned)lnClose();return}
  const vw=innerWidth,vh=visualViewport?visualViewport.height:innerHeight,lmax=Math.min(640,vw-16);el.style.setProperty('--lmax',(lmax-8)+'px');
  const w=Math.round(Math.max(r.width,LN.keepW||0,Math.min(lmax,LN.lin.offsetWidth+8)));el.style.width=w+'px';el.style.minHeight=LN.keepH?LN.keepH+'px':'';el.style.left=Math.round(clamp(r.left,8,vw-8-w))+'px';
  const below=vh-r.bottom-10,above=r.top-10;
  if(below>=200||below>=above){el.style.top=Math.round(r.bottom-2)+'px';el.style.bottom='auto';el.style.maxHeight=Math.round(below)+'px';el.classList.remove('up')}
  else{el.style.top='auto';el.style.bottom=Math.round(vh-r.top-2)+'px';el.style.maxHeight=Math.round(above)+'px';el.classList.add('up')}
  el.style.setProperty('--aw',Math.round(Math.min(r.width,w))+'px');el.style.setProperty('--ax',Math.max(0,Math.round(r.left-parseFloat(el.style.left)-4))+'px')}
function lnMark(){$$('.lensed').forEach(c=>{if(c!==LN.anchor)c.classList.remove('lensed')});const a=LN.anchor;if(!a)return;a.classList.add('lensed');a.classList.toggle('lens-pin',LN.pinned);const x=a.querySelector('.tg-x');if(x){x.setAttribute('aria-expanded','true');x.firstChild.textContent=LN.pinned?'▾':'▸'}}
function lnOpen(card,g,pinned){const st=VIEW(),T=st.T.get(g);if(!card||!card.isConnected||!isCx(T,st))return;
  if(LN.el&&LN.g===g&&LN.anchor===card){if(pinned){LN.pinned=true;lnMark()}return}
  lnClose();LN.g=g;LN.anchor=card;LN.where=card.closest('#bld')?'bld':'side';LN.pinned=!!pinned;LN.path=[];
  const el=h('div',{id:'lens',role:'dialog','aria-label':`What ${T.n} is made of`}),lin=h('div',{class:'lin'});el.append(lin);
  el.style.width=Math.round(card.getBoundingClientRect().width)+'px';document.body.append(el);LN.el=el;LN.lin=lin;lnWire(el);
  lnPush(0,g,null,false);lnMark();requestAnimationFrame(()=>el.classList.add('on'))}
function lnClose(){clearTimeout(LN.tOpen);clearTimeout(LN.tClose);clearTimeout(LN.tDeep);clearTimeout(LN.tDrag);LN.tDrag=0;LN.dwellEl=null;
  if(LN.el)LN.el.remove();LN.el=null;LN.lin=null;LN.path=[];LN.keepW=LN.keepH=0;
  $$('.lensed').forEach(c=>{c.classList.remove('lensed','lens-pin');const x=c.querySelector('.tg-x');if(x){x.setAttribute('aria-expanded','false');x.firstChild.textContent='▸'}});LN.anchor=null;LN.g=null;LN.pinned=false}
function lnToggle(card,g){if(LN.el&&LN.g===g){if(LN.pinned)lnClose();else{LN.pinned=true;lnMark()}return}lnOpen(card,g,true)}
/* hover: a short wait before opening, so passing over cards does not set them off; a short grace before closing, so the pointer can travel into the window */
function lnArm(card,g){if(DG.on)return;clearTimeout(LN.tClose);if(LN.el&&LN.g===g)return;if(LN.pinned)return;clearTimeout(LN.tOpen);
  LN.tOpen=setTimeout(()=>{if(card.isConnected&&card.matches(':hover')&&!DG.on)lnOpen(card,g,false)},LN.el?150:280)}
function lnDisarm(card,e){clearTimeout(LN.tOpen);if(DG.on||!LN.el||LN.pinned)return;if(e&&e.relatedTarget&&LN.el.contains(e.relatedTarget))return;if(LN.anchor===card)lnLater()}
function lnLater(ms=240){clearTimeout(LN.tClose);LN.tClose=setTimeout(()=>{if(!LN.el||LN.pinned||DG.on)return;if(LN.el.matches(':hover')||(LN.anchor&&LN.anchor.matches(':hover')))return;lnClose()},ms)}
function lnExpand(x){if(!LN.el||!x.isConnected||!LN.el.contains(x))return;const wrap=x.closest('.lpw'),k=LN.path.findIndex(P=>P.el===wrap);if(k<0)return;
  const nx=LN.path[k+1];if(nx&&nx.src===x)return;lnPush(k+1,x.dataset.x,x,false)}
function lnDwell(x){if(LN.dwellEl===x)return;const wrap=x.closest('.lpw'),k=LN.path.findIndex(P=>P.el===wrap),nx=LN.path[k+1];if(nx&&nx.src===x)return;
  clearTimeout(LN.tDeep);LN.dwellEl=x;LN.tDeep=setTimeout(()=>{LN.dwellEl=null;lnExpand(x)},DG.on?380:200)}
function lnWire(el){
  el.addEventListener('pointerenter',()=>{clearTimeout(LN.tClose);clearTimeout(LN.tOpen)});
  el.addEventListener('pointerleave',e=>{if(DG.on||LN.pinned)return;if(e.relatedTarget&&LN.anchor&&LN.anchor.contains(e.relatedTarget))return;lnLater()});
  el.addEventListener('pointerover',e=>{LN.lastPT=e.pointerType;if(e.pointerType!=='mouse')return;const x=e.target.closest('[data-x]');if(x&&el.contains(x))lnDwell(x)});
  el.addEventListener('pointerout',e=>{const x=e.target.closest('[data-x]');if(x&&LN.dwellEl===x&&!(e.relatedTarget&&x.contains(e.relatedTarget))){clearTimeout(LN.tDeep);LN.dwellEl=null}});
  el.addEventListener('pointerdown',e=>{LN.lastPT=e.pointerType;if(e.target.closest('.lrm')||PB.on)return;const it=e.target.closest('[data-t="name"]');if(!it)return;
    const v=it.dataset.v,T=tagByName(v),c=it.style.getPropertyValue('--c');dgArm(e,{k:'tags',list:[{v:T?T.n:v,g:T?T.id:null,c,sys:!T}],els:[it]},{el:it,hold:true,onHold:()=>qToggle(v,'not')})});
  el.addEventListener('click',e=>{if(eaten())return;const rm=e.target.closest('.lrm');if(rm){e.stopPropagation();lnRemove(rm.parentElement);return}
    const it=e.target.closest('[data-t]');if(!it)return;
    if(LN.lastPT!=='mouse'&&it.dataset.x&&!it.classList.contains('on')){lnExpand(it);return}
    const v=it.dataset.v;if(it.dataset.t==='txt')setQ(`"${v}"`);else if(it.dataset.t==='name')qToggle(v,e.altKey?'not':e.shiftKey?'or':'and');else if(it.dataset.t==='link')setQ('↳'+v)});
  el.addEventListener('keydown',e=>{const it=e.target.closest('[data-t]');if(!it)return;if((e.key==='Enter'||e.key===' ')&&it.tagName!=='BUTTON'){e.preventDefault();it.click()}
    if(e.key==='ArrowDown'&&it.dataset.x){e.preventDefault();lnExpand(it);const nx=LN.path[LN.path.length-1];const f=nx&&nx.el.querySelector('[data-t]');if(f)setTimeout(()=>f.focus(),30)}});
  el.addEventListener('scroll',()=>{},{passive:true})}
/* taking a part out: the window keeps its size, so it does not slip out from under the pointer */
function lnRemove(it){const p=it.closest('.lp');if(!p||PB.on)return;const g=p.dataset.g,T=S.T.get(g);if(!T)return;if(LN.el&&LN.el.contains(it)){LN.keepW=LN.el.offsetWidth;LN.keepH=LN.el.offsetHeight}
  if(it.dataset.s){removeSub(g,it.dataset.s);return}
  const tree=LN.trees.get(p);if(!tree)return;const r=bFind(tree,it.dataset.b);if(!r)return;const label=r.n.t==='l'?leafLook(r.n,S).label:'a part';
  const nt=tDetach(tree,it.dataset.b);if(!nt&&p.dataset.kind==='def'){toast('a made tag keeps at least one part');lnRefresh(true);return}putTree(g,p.dataset.kind,nt,`${label} out of ${T.n}`)}
/* after any change: the same tags stay open, redrawn with what is true now */
function lnRefresh(){if(!LN.el)return;
  if(!LN.anchor||!LN.anchor.isConnected){const c=LN.where==='bld'?$(`#bld .bc[data-g="${LN.g}"]`):$(`.side .tc[data-g="${LN.g}"]`);if(!c){lnClose();return}LN.anchor=c}
  const st=VIEW();if(!isCx(st.T.get(LN.g),st)){lnClose();return}
  const old=LN.path.map(P=>({g:P.g,key:P.key})),sc=LN.el.scrollTop;LN.lin.replaceChildren();LN.path=[];
  for(let k=0;k<old.length;k++){let src=null;if(k){const prev=LN.path[k-1];if(!prev)break;const cs=[...prev.el.querySelectorAll(`[data-x="${old[k].key.x}"]`)];src=cs[old[k].key.i]||cs[0];if(!src)break}lnPush(k,old[k].g,src,true)}
  LN.el.scrollTop=sc;lnMark()}
document.addEventListener('pointerdown',e=>{if(!LN.el)return;if(e.target.closest('#lens')||e.target.closest('.tg-x')||(LN.anchor&&LN.anchor.contains(e.target)))return;if(LN.pinned||e.pointerType!=='mouse')lnClose()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&LN.el&&!DG.on)lnClose()});
addEventListener('resize',()=>{if(LN.el)lnFit()});
$$('.side').forEach(sd=>sd.addEventListener('scroll',()=>{if(LN.el)requestAnimationFrame(lnFit)},{passive:true}));

/* ---------- making sets without the build box: drop a tag on another and a new set waits, named on the spot ---------- */
V.draft=null;V.draftVal=null;V.fresh=null;
function newSet(def,hint){draftCommit(true);const base=cleanName(hint).slice(0,34).replace(/-+$/,'')||'set';let n=base,i=2;while(tagByName(n)||SYS[n.toLowerCase()])n=base+'-'+(i++);
  V.draftMark=U.past.length;const g=makeTag(n,{def});if(!g)return null;V.draft=g;V.draftVal=null;renderTags();const c=$(`.side .tc[data-g="${g}"]`);if(c)grOpen(c,g,true,true);draftFocus(true);return g}
function draftInput(T){const inp=h('input',{class:'bni',value:V.draftVal??T.n,maxlength:'40','aria-label':'Name the new set',autocomplete:'off',autocapitalize:'off',spellcheck:'false',title:'enter keeps the name · esc drops the set'});
  inp.addEventListener('pointerdown',e=>e.stopPropagation());inp.addEventListener('click',e=>e.stopPropagation());
  inp.addEventListener('input',()=>{V.draftVal=inp.value});
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();draftCommit()}else if(e.key==='Escape'||((e.metaKey||e.ctrlKey)&&!e.shiftKey&&e.key.toLowerCase()==='z')){e.preventDefault();draftAbort()}});
  return inp}
function draftFocus(select){requestAnimationFrame(()=>{const i=$('.tc.draft .bni');if(!i)return;const sec=i.closest('details');if(sec&&!sec.open)sec.open=true;i.focus({preventScroll:true});if(select)i.select();i.closest('.tc').scrollIntoView({block:'nearest'})})}
function draftCommit(quiet){const g=V.draft;if(!g)return;const T=S.T.get(g),v=cleanName(V.draftVal??'');V.draft=null;V.draftVal=null;if(GR.g===g){GR.pinned=false;GR.edit=false}
  if(T&&!T.del&&v&&v.toLowerCase()!==T.n.toLowerCase()){const ex=tagByName(v);if((ex&&ex.id!==g)||SYS[v.toLowerCase()])toast(`“${v}” is taken · kept ${T.n}`);else setTag(g,{n:v},'named · '+v)}
  if(!quiet){V.fresh=g;renderTags();setTimeout(()=>{const c=$(`.side .tc[data-g="${g}"]`);if(c)c.scrollIntoView({block:'nearest'})},40)}}
/* abandoning a new set: every step since it was made is taken back, as if it had never been started (redo can still bring it back) */
function draftAbort(){const g=V.draft;if(!g)return;V.draft=null;V.draftVal=null;if(GR.g===g)grClose(true);const mark=V.draftMark??U.past.length;let n=0;
  while(U.past.length>mark){const x=U.past.pop();for(const[k,o]of x.inv)emit(k,o);U.fut.push(x);n++}undoUI();renderTags();if(n)toast('new set dropped');sound('strike')}
function draftCancel(){const g=V.draft;V.draft=null;V.draftVal=null;if(g&&S.T.has(g)&&!S.T.get(g).del)delTag(g);renderTags()}



/* ---------- in the sidebar itself: a made tag's card widens and deepens where it sits, its row-mates narrow to make room,
   and its parts appear inside it. A part that is itself made of others opens inside its own frame, in place, as deep as it goes ---------- */
const GR={g:null,card:null,where:null,path:[],mates:[],pinned:false,edit:false,tOpen:0,tClose:0,tDeep:0,tTrim:0,dwell:null,keepH:0,armCard:null,enterT:0,over:null};
/* the list's columns, and which cards need two of them to show their names */
function tlSize(){for(const l of $$('.side .tl')){const W=l.clientWidth;if(!W)continue;const cols=Math.max(1,Math.floor((W+6)/110)),cw=Math.floor((W-6*(cols-1))/cols);l.dataset.cols=cols;l.style.setProperty('--cw',cw+'px');
  let font=null;for(const c of l.querySelectorAll(':scope>.tc')){const n=c.querySelector(':scope>.bn');if(!n||cols<2){c.classList.remove('wide');continue}font=font||getComputedStyle(n).font;const ctl=c.querySelector(':scope>.bctl'),need=mmWidth(n.textContent,font)+22+(ctl?ctl.offsetWidth:0);c.classList.toggle('wide',need>cw)}}}
function grFrame(st,T,ctx,attrs,inBox){const sub={path:ctx.path,used:ctx.used,d:ctx.d+1,edit:ctx.edit},body=lnPanel(st,T.id,1,sub);
  return h('span',Object.assign({class:'lf le'+(inBox?' inbox':''),'data-x':T.id,'data-t':'name','data-v':T.n,'data-d':ctx.d,style:`--c:${tagCol(T,st)}`},attrs),
    h('span',{class:'lfh',title:`${T.n} · click to filter`},h('i',{class:'sq'}),h('b',{},T.n),h('small',{},String(tagSet(st,T,new Set()).size))),body)}
/* the row a card sits in at rest, worked out from its place in the list, so a card mid-animation never changes which row is which */
function grMates(card){const list=card.parentElement,cols=+list.dataset.cols||2,cards=[...list.children].filter(c=>c.classList.contains('tc'));let row=0,used=0;const at=new Map();
  for(const c of cards){const u=c.classList.contains('wide')?Math.min(2,cols):1;if(used+u>cols){row++;used=0}at.set(c,row);used+=u}const r=at.get(card);return cards.filter(c=>c!==card&&at.get(c)===r).map(c=>c.dataset.g||c.dataset.n)}
function grOpen(card,g,pinned,edit){const st=VIEW();if(!card||!card.isConnected||!isCx(st.T.get(g),st))return;
  if(GR.g===g&&GR.card===card){let ch=false;if(pinned&&!GR.pinned){GR.pinned=true;ch=true}if(edit&&!GR.edit){GR.edit=true;ch=true}if(ch)grRender(false);return}
  grClose();lnClose();GR.mates=grMates(card);GR.g=g;GR.card=card;GR.where=card.parentElement.id;GR.pinned=!!pinned;GR.edit=!!edit;GR.path=[];
  const old=card.querySelector(':scope>.cin');if(old){clearTimeout(old._t);old.classList.remove('out')}grRender(!old)}
function grRender(fresh){const card=GR.card;if(!card||!card.isConnected)return;const list=card.parentElement,st=VIEW();
  const mates=GR.mates.map(k=>[...list.children].find(c=>(c.dataset.g||c.dataset.n)===k)).filter(Boolean);
  list.style.setProperty('--gw',(list.clientWidth-mates.length*52)+'px');card.classList.add('grown');card.classList.toggle('editing',GR.edit);mates.forEach(m=>m.classList.add('sq'));
  const body=lnPanel(st,GR.g,1,{path:GR.path,used:[],d:0,edit:GR.edit});let cin=card.querySelector(':scope>.cin');
  if(!cin){cin=h('div',{class:'cin'+(fresh?'':' in')},h('div',{class:'cinr'}));card.append(cin);grWire(cin);if(fresh)requestAnimationFrame(()=>requestAnimationFrame(()=>cin.classList.add('in')))}
  else{cin.classList.remove('out');cin.classList.add('in')}
  /* a part opening or closing inside: the card's height eases from where it was to where it lands */
  const r=cin.firstChild,h0=r.offsetHeight;r.replaceChildren(...[body,GR.edit&&!PB.on?grSpec(body):null].filter(Boolean));lnLayout(cin);
  if(!fresh&&!reduced&&h0>0){const h1=r.scrollHeight;if(Math.abs(h1-h0)>2){r.style.transition='none';r.style.height=h0+'px';void r.offsetHeight;const M=motion();r.style.transition=`height ${Math.round(M.dur*.85)}ms ${M.ease}`;r.style.height=h1+'px';clearTimeout(r._t);r._t=setTimeout(()=>{r.style.height='';r.style.transition=''},M.dur)}}
  card.style.minHeight=GR.keepH?GR.keepH+'px':'';grMark()}
/* the build box, where it is needed: under a set being made or reworked, how its parts combine, and when it is done */
function grSpec(body){const g=GR.g,T=S.T.get(g),tree=LN.trees.get(body),kids=[];if(!T)return null;
  if(tree&&tree.t==='g'&&!tree.neg)kids.push(h('span',{class:'gop',role:'group','aria-label':'how the parts combine'},['∪','∩'].map(op=>h('button',{type:'button','data-op':op,'data-b':tree.id,'aria-pressed':String(tree.op===op),title:op==='∪'?'any of the parts: they sit side by side':'all of the parts: they overlap'},op==='∪'?'any of':'all of'))));
  kids.push(h('span',{class:'ghint'},T.def?'drop beside a part for any of, onto it for all of · ⌥ makes it not · drag a part out to take it out':'drop tags in to hold them · drag one out to let it go'));
  kids.push(h('button',{type:'button',class:'gdone'},V.draft===g?'keep ↵':'done'));return h('div',{class:'spec'},kids)}
function grFlip(panel,id,op){if(!panel)return;const g=panel.dataset.g,T=S.T.get(g),tree=LN.trees.get(panel);if(!T||!tree)return;const r=bFind(tree,id);if(!r||r.n.t!=='g')return;
  const to=op||(r.n.op==='∪'?'∩':'∪');if(r.n.op===to)return;r.n.op=to;putTree(g,panel.dataset.kind,tree,`${T.n} · ${to==='∪'?'any of':'all of'}`);sound('tick')}
function grNeg(panel,id){if(!panel)return;const g=panel.dataset.g,T=S.T.get(g),tree=LN.trees.get(panel);if(!T||!tree)return;const r=bFind(tree,id);if(!r)return;r.n.neg=!r.n.neg;putTree(g,panel.dataset.kind,tree,`${T.n} · ${r.n.neg?'not':'back in'}`);sound('tick')}
function grMark(){const x=GR.card&&GR.card.querySelector('.tg-x');if(x){x.setAttribute('aria-expanded','true');x.firstChild.textContent=GR.pinned?'▾':'▸'}if(GR.card)GR.card.classList.toggle('lens-pin',GR.pinned)}
/* closing eases back: the inside folds up while the card and its row-mates return to their widths */
function grClose(now){clearTimeout(GR.tOpen);clearTimeout(GR.tClose);clearTimeout(GR.tDeep);clearTimeout(GR.tTrim);GR.tTrim=0;GR.dwell=null;
  $$('.tc.grown,.tc.sq').forEach(c=>{c.classList.remove('grown','sq','lens-pin','editing');c.style.minHeight='';const ci=c.querySelector(':scope>.cin');
    if(ci){if(now||reduced)ci.remove();else{ci.classList.remove('in');ci.classList.add('out');clearTimeout(ci._t);ci._t=setTimeout(()=>{if(!c.classList.contains('grown'))ci.remove()},motion().close+40)}}
    const x=c.querySelector('.tg-x');if(x){x.setAttribute('aria-expanded','false');x.firstChild.textContent='▸'}});
  GR.g=null;GR.card=null;GR.path=[];GR.mates=[];GR.pinned=false;GR.edit=false;GR.keepH=0}
function grRefresh(){tlSize();if(!GR.g)return;const st=VIEW();const c=GR.where&&$(`#${GR.where} .tc[data-g="${GR.g}"]`);if(!c||!isCx(st.T.get(GR.g),st)){grClose(true);return}GR.card=c;grRender(false)}
function grToggle(card,g){if(GR.g===g&&GR.card===card){if(GR.pinned){grClose()}else{GR.pinned=true;GR.edit=true;grRender(false)}return}grOpen(card,g,true,true)}
/* opening follows the pointer: as soon as it settles on a made tag, or after a short while moving across it, the card opens. Only real movement counts, so cards sliding under a still pointer stay shut */
function grArm(card,g,e){if(DG.on||GR.pinned)return;if(e&&e.type==='pointermove'&&!(e.movementX||e.movementY))return;if(GR.g===g&&GR.card===card){clearTimeout(GR.tClose);return}
  const now=performance.now();if(GR.armCard!==card){GR.armCard=card;GR.enterT=now}clearTimeout(GR.tOpen);
  const M=motion();if(GR.armCard===card&&!card.classList.contains('arming')){$$('.tc.arming').forEach(c=>c.classList.remove('arming'));card.classList.add('arming')}
  const go=()=>{card.classList.remove('arming');if(card.isConnected&&card.matches(':hover')&&!DG.on&&!GR.pinned)grOpen(card,g,false)};if(now-GR.enterT>M.maxWait)go();else GR.tOpen=setTimeout(go,GR.g?M.wait*.6:M.wait)}
function grDisarm(card,e){clearTimeout(GR.tOpen);card.classList.remove('arming');if(GR.armCard===card)GR.armCard=null;if(DG.on||!GR.g||GR.pinned)return;if(GR.card===card)grLater(motion().shut)}
function grLater(ms=200){clearTimeout(GR.tClose);GR.tClose=setTimeout(()=>{if(!GR.g||GR.pinned||DG.on)return;if(GR.card&&GR.card.matches(':hover'))return;grClose()},ms)}
function grExpand(x){if(!GR.g||!x.isConnected)return;const d=+x.dataset.d||0;if(GR.path[d]===x.dataset.x&&GR.path.length===d+1)return;GR.path=GR.path.slice(0,d).concat(x.dataset.x);clearTimeout(GR.tTrim);GR.tTrim=0;grRender(false)}
/* how quickly sets open and close: one setting, scaling every wait and every easing */
/* motion for opening made tags: three settings, shaped so that quick never jumps and slow never drags at the start.
   wait: how long the pointer must rest. pace: the length of the motion, on a perceptual (exponential) scale, with closing always a little quicker.
   feel: the curve, from snap (sharp start, short settle) to glide (gentle start, long settle). The start of every motion stays prompt */
function motion(){const w=clamp(prefs.mWait??130,0,400),p=clamp((prefs.mPace??45)/100,0,1),f=clamp((prefs.mFeel??35)/100,0,1);
  const dur=Math.round(140*Math.pow(5,p)),close=Math.max(120,Math.round(dur*(.62+.1*f)));
  return{wait:w,dur,close,ease:`cubic-bezier(${(.05+.3*f).toFixed(3)},${(.9-.8*f).toFixed(3)},${(.2+.08*f).toFixed(3)},1)`,easeC:`cubic-bezier(${(.4+.05*f).toFixed(3)},0,${(.2+.2*f).toFixed(3)},1)`,
    maxWait:Math.round(w*2.6+140),shut:Math.round(110+w*.55),trim:Math.round(240+w*.9)}}
function grInZone(cin,x,y){const d=GR.path.length-1,fr=cin.querySelector(`.lf[data-d="${d}"]`);if(!fr)return true;const box=fr.closest('.lx')||fr,zone=box.closest('.li')||box,r=zone.getBoundingClientRect(),m=14;
  return x>=r.left-m&&x<=r.right+m&&y>=r.top-m&&y<=r.bottom+m}
const frameDepth=(el,cin)=>{let n=0;for(let e=el;e&&e!==cin;e=e.parentElement)if(e.classList&&e.classList.contains('lf'))n++;return n};
function grWire(cin){
  /* inside: a part that is made of others opens once the pointer rests on it; resting somewhere shallower folds the deeper frames away again */
  cin.addEventListener('pointermove',e=>{LN.lastPT=e.pointerType;if(e.pointerType!=='mouse'||!(e.movementX||e.movementY))return;GR.over=e.target;
    const x=e.target.closest('[data-x]');if(x&&cin.contains(x)){const d=+x.dataset.d||0;if(GR.path[d]!==x.dataset.x){if(GR.dwell!==x){GR.dwell=x;GR.dwellT=performance.now()}clearTimeout(GR.tDeep);const M=motion();GR.tDeep=setTimeout(()=>{GR.dwell=null;grExpand(x)},performance.now()-GR.dwellT>M.maxWait?0:(DG.on?Math.max(260,M.wait*2):M.wait))}}
    else{clearTimeout(GR.tDeep);GR.dwell=null}
    /* folding a deeper part away needs the pointer to come to rest clearly outside it: anywhere inside the opened part, inside the overlap it belongs to,
       or within a small margin around either, keeps it open; moving keeps resetting the wait */
    clearTimeout(GR.tTrim);GR.tTrim=0;if(GR.path.length&&!grInZone(cin,e.clientX,e.clientY))GR.tTrim=setTimeout(()=>{GR.tTrim=0;const o=GR.over;if(!o||!o.isConnected)return;const f=frameDepth(o,cin);if(f<GR.path.length&&!grInZone(cin,GR.px,GR.py)){GR.path=GR.path.slice(0,f);grRender(false)}},Math.max(520,motion().trim+220));GR.px=e.clientX;GR.py=e.clientY});
  cin.addEventListener('pointerout',e=>{const x=e.target.closest('[data-x]');if(x&&GR.dwell===x&&!(e.relatedTarget&&x.contains(e.relatedTarget))){clearTimeout(GR.tDeep);GR.dwell=null}});
  cin.addEventListener('pointerdown',e=>{e.stopPropagation();LN.lastPT=e.pointerType;if(e.target.closest('.lrm,.lng2,.lflip,.spec,.core')||PB.on)return;const it=e.target.closest('[data-t="name"]');if(!it)return;
    const v=it.dataset.v,T=tagByName(v),c=it.style.getPropertyValue('--c'),panel=it.closest('.lp');
    dgArm(e,{k:'tags',list:[{v:T?T.n:v,g:T?T.id:null,c,sys:!T}],els:[it],from:panel?{g:panel.dataset.g,b:it.dataset.b,s:it.dataset.s,panel}:null},{el:it,hold:true,onHold:()=>qToggle(v,'not')})});
  cin.addEventListener('click',e=>{e.stopPropagation();if(eaten())return;
    const rm=e.target.closest('.lrm');if(rm){if(GR.card)GR.keepH=GR.card.offsetHeight;lnRemove(rm.parentElement);return}
    const ng=e.target.closest('.lng2');if(ng){const it=ng.parentElement;grNeg(it.closest('.lp'),it.dataset.b);return}
    const fl=e.target.closest('.lflip');if(fl){const g=fl.parentElement;grFlip(g.closest('.lp'),g.dataset.b);return}
    const core=e.target.closest('.core');if(core&&GR.edit){const li=core.parentElement;grFlip(li.closest('.lp'),li.dataset.b,'∪');return}
    const op=e.target.closest('.gop button');if(op){grFlip(cin.querySelector('.cinr>.lp'),op.dataset.b,op.dataset.op);return}
    if(e.target.closest('.gdone')){if(V.draft===GR.g)draftCommit();GR.pinned=false;GR.edit=false;grRender(false);grLater(400);return}
    const it=e.target.closest('[data-t]');if(!it)return;if(LN.lastPT!=='mouse'&&it.dataset.x&&GR.path[+it.dataset.d||0]!==it.dataset.x){grExpand(it);return}
    const v=it.dataset.v;if(it.dataset.t==='txt')setQ(`"${v}"`);else if(it.dataset.t==='name')qToggle(v,e.altKey?'not':e.shiftKey?'or':'and');else if(it.dataset.t==='link')setQ('↳'+v)});
  cin.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();const it=e.target.closest('[data-t="name"]');if(it&&!DG.on)qToggle(it.dataset.v,'not')})}
/* a click outside the card being worked on: a new set not yet kept is dropped, a card kept open closes. Decided on release, so a drag that starts elsewhere (to add to it) does not count */
const OUT={pend:false,drag:false};
document.addEventListener('pointerdown',e=>{OUT.pend=false;OUT.drag=false;const dc=V.draft&&$(`.side .tc[data-g="${V.draft}"]`),inD=dc&&dc.contains(e.target),inC=GR.card&&GR.card.contains(e.target);
  if(V.draft&&!inD&&!e.target.closest('#toast'))OUT.pend=true;else if(GR.g&&!inC&&!e.target.closest('.tg-x')&&(GR.pinned||e.pointerType!=='mouse'))OUT.pend=true},true);
document.addEventListener('pointerup',()=>{if(!OUT.pend)return;OUT.pend=false;setTimeout(()=>{if(OUT.drag)return;if(V.draft)draftAbort();else if(GR.g)grClose()},0)},true);
/* escape: a new set not yet kept is dropped; otherwise an open card closes and every chosen tag is let go */
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||DG.on||e.target.closest('input'))return;if(V.draft){draftAbort();return}if(GR.g)grClose();if(!e.target.closest('textarea')&&(V.q||V.msel.size)){setQ('');msClear()}});
new ResizeObserver(()=>{tlSize();if(GR.g)grRender(false)}).observe($('#tags'));
