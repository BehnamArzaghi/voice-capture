/* ---------- small tools ---------- */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const h=(tag,props,...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(props||{})){if(v==null||v===false)continue;if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else e.setAttribute(k,v===true?'':v)}for(const c of kids.flat()){if(c==null||c===false)continue;e.append(c instanceof Node?c:document.createTextNode(String(c)))}return e};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch=matchMedia('(hover:none)').matches;
/* a phone: narrow and touch-first. Here the log opens in capture mode (see capture) */
const MOBILE=matchMedia('(max-width:899px) and (hover:none)').matches;
/* prose: the log set as plain paragraphs. Enter only begins a paragraph; time lives on the side line, not between the lines */
function proseOn(){return typeof prefs!=='undefined'&&!!(prefs.prose||prefs.editor)}
/* editor: the flowing text again, typed as in any text editor. Words go straight into the text, Enter is only a paragraph, blank lines stay */
function editorOn(){return typeof prefs!=='undefined'&&!!prefs.editor}
if(touch)document.documentElement.classList.add('touch');
const store={get(k){try{return JSON.parse(localStorage.getItem('log2:'+k)||'null')}catch(e){return null}},set(k,v){try{localStorage.setItem('log2:'+k,JSON.stringify(v));return true}catch(e){return false}}};
const PREF0={mWait:130,mPace:45,mFeel:35,fx:'each',mark:'bookend',hl:'ember',depth:'tilt',type:'pixel',arrive:true,tw:272,pbView:'line',nowClock:false,bundle:3,autoInherit:true,wheel:'split',pal:'prism',space:'even',gaps:true,grace:4,size:1,pxFont:null,lfs:16,width:66,snd:true,vol:.45,theme:null,idiom:'game',tags:null,tools:null,sec:{},cue:0,seenSample:false};
const prefs=Object.assign({},PREF0,store.get('prefs')||{});
const savePrefs=()=>store.set('prefs',prefs);
const DAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
/* the day of a moment, remembered by the quarter hour it falls in (every time zone offset is a whole number of quarter hours), since a long log asks for it once per paragraph on every redraw */
const DK=new Map(),dayKey=t=>{const h=Math.floor(t/9e5);let k=DK.get(h);if(k===undefined){const d=new Date(t);k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();if(DK.size>20000)DK.clear();DK.set(h,k)}return k};
const dayName=t=>{const d=new Date(t);return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`};
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())};
const hms=t=>{const d=new Date(t);return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3,'0')}`};
const shortDay=t=>{const d=new Date(t);return `${DAYS[d.getDay()].slice(0,3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`};
const span=ms=>{const m=Math.round(ms/6e4);if(m<60)return m+' min';const hh=Math.floor(m/60),mm=m%60;if(hh<48)return hh+' h'+(mm?' '+mm+' min':'');return Math.round(hh/24)+' days'};
let toastT=0;function toast(s){const t=$('#toast');t.textContent=s;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),1800)}

/* ---------- colour ---------- */
const hexRGB=x=>{x=String(x).replace('#','');if(x.length===3)x=x.split('').map(c=>c+c).join('');return[0,2,4].map(i=>parseInt(x.substr(i,2),16)||0)};
const toHex=c=>'#'+c.map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('');
const mixHex=(a,b,k)=>{const A=hexRGB(a),B=hexRGB(b);return toHex(A.map((v,i)=>v+(B[i]-v)*k))};
const rgba=(x,a)=>{const[r,g,b]=hexRGB(x);return`rgba(${r},${g},${b},${a})`};
const linC=c=>{c/=255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)};
const lumHex=x=>{const[r,g,b]=hexRGB(x).map(linC);return .2126*r+.7152*g+.0722*b};
const contrastHex=(a,b)=>{const x=lumHex(a),y=lumHex(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
function oklchRGB(L,C,Hd){const hh=Hd*Math.PI/180,a=C*Math.cos(hh),b=C*Math.sin(hh),l_=L+.3963377774*a+.2158037573*b,m_=L-.1055613458*a-.0638541728*b,s_=L-.0894841775*a-1.291485548*b,l=l_**3,m=m_**3,s=s_**3;
  const r=4.0767416621*l-3.3077115913*m+.2309699292*s,g=-1.2684380046*l+2.6097574011*m-.3413193965*s,bb=-.0041960863*l-.7034186147*m+1.707614701*s,enc=x=>255*(x<=.0031308?12.92*x:1.055*Math.pow(Math.max(x,0),1/2.4)-.055),o=[r,g,bb];
  return{rgb:o.map(enc),ok:o.every(x=>x>=-.001&&x<=1.001)}}
function hueHex(x){const[r,g,b]=hexRGB(x).map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(d<1e-6)return 0;let H=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return(H*60+360)%360}
const probe=$('#probe');
const col=v=>{probe.style.color=`var(${v})`;const c=getComputedStyle(probe).color,m=c.match(/[\d.]+/g)||[0,0,0];return toHex(m.slice(0,3).map(Number))};
let PAL=null;
const pal=()=>PAL||(PAL={ink:col('--ink'),ink2:col('--ink2'),ink3:col('--ink3'),acc:col('--acc'),paper:col('--paper'),card:col('--card'),line:col('--ink3')});
function pxFrame(line,fill){
  const r=(x,y,w,hh,c)=>`<rect x='${x}' y='${y}' width='${w}' height='${hh}' fill='${c}'/>`;let s='';
  if(fill!=='none')s+=r(1,2,10,8,fill)+r(2,1,8,10,fill);
  s+=r(2,0,8,1,line)+r(2,11,8,1,line)+r(0,2,1,8,line)+r(11,2,1,8,line)+r(1,1,1,1,line)+r(10,1,1,1,line)+r(1,10,1,1,line)+r(10,10,1,1,line);
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' shape-rendering='crispEdges'>${s}</svg>`)}")`;
}
function makeAssets(){PAL=null;const p=pal(),st=document.documentElement.style;st.setProperty('--px-btn',pxFrame(p.ink,'none'));st.setProperty('--px-pop',pxFrame(p.ink,p.card));st.setProperty('--px-accb',pxFrame(p.acc,p.acc));st.setProperty('--px-inv',pxFrame(p.paper,p.paper))}

/* ---------- styles from the Arzaghi design system, as in Re-minding ---------- */
const THEMES=[
  {n:'Typewriter',bg:'#F4D8CD',ink:'#2B1712',neutral:'#A1857C',accent:'#D9381E',font:'Newsreader',title:'Space Mono',radius:'12px'},
  {n:'Manuscript',bg:'#F1ECE2',ink:'#1F1C18',neutral:'#A69F93',accent:'#B4532A',font:'EB Garamond',title:'Inter',radius:'2px'},
  {n:'Poster',bg:'#2846C4',ink:'#FBF6EC',neutral:'#8D9EE3',accent:'#FFD23F',font:'Bricolage Grotesque',title:'Archivo Black',radius:'0px'},
  {n:'Mission',bg:'#FFFFFF',ink:'#1A1A1A',neutral:'#B9B4AC',accent:'#D92906',font:'Inter',title:'Inter',radius:'0px'},
  {n:'Night',bg:'#151413',ink:'#EEE7DA',neutral:'#6F6A62',accent:'#F2A541',font:'Fraunces',title:'Space Mono',radius:'20px'},
  {n:'Score',bg:'#D5E5C1',ink:'#1E2A17',neutral:'#83956F',accent:'#C2410C',font:'Fraunces',title:'Space Grotesk',radius:'12px'},
  {n:'Ticker',bg:'#F2B33D',ink:'#24180B',neutral:'#94723A',accent:'#6D1F59',font:'Hanken Grotesk',title:'Silkscreen',radius:'0px'},
  {n:'Plain',bg:'#151413',ink:'#EEE7DA',neutral:'#6F6A62',accent:'#F2A541',font:'Inter',title:'Inter',radius:'2px'}
];
const PX_FONTS=[{n:'Inter',w:700},{n:'Space Grotesk',w:700},{n:'Space Mono',w:700},{n:'Archivo Black',w:400},{n:'Silkscreen',w:400}];
const WEIGHTED=new Set(['Newsreader','EB Garamond','Fraunces','Bricolage Grotesque','Hanken Grotesk']);
function loadFont(name){
  if(!name||!/^[A-Za-z0-9 ]{2,40}$/.test(name))return Promise.resolve();
  if(!document.querySelector(`link[data-font="${name}"]`)&&!['Inter','Space Grotesk','Space Mono','Archivo Black','Silkscreen'].includes(name)){const q=WEIGHTED.has(name)?`${name.replace(/ /g,'+')}:ital,wght@0,400;0,500;0,600;1,400`:name.replace(/ +/g,'+');document.head.append(h('link',{rel:'stylesheet','data-font':name,href:`https://fonts.googleapis.com/css2?family=${q}&display=swap`}))}
  return Promise.race([Promise.all([document.fonts.load(`400 16px "${name}"`),document.fonts.load(`700 16px "${name}"`)]),new Promise(r=>setTimeout(r,1500))]).catch(()=>{});
}
const themeNow=()=>THEMES.find(t=>t.n===prefs.theme)||null;
function mutedFor(t){let k=0;while(k<.9&&contrastHex(mixHex(t.ink,t.bg,k+.02),t.bg)>=4.7)k+=.02;return mixHex(t.ink,t.bg,k)}
const THEME_VARS=['--paper','--card','--ink','--ink2','--ink3','--line','--acc','--accsoft','--acclit','--sans','--serif','--radius-arz','color-scheme'];
async function applyTheme(){
  const t=themeNow(),st=document.documentElement.style;THEME_VARS.forEach(k=>st.removeProperty(k));
  if(t){await loadFont(t.font);const dark=lumHex(t.bg)<.25;st.setProperty('--paper',t.bg);st.setProperty('--card',t.bg);st.setProperty('--ink',t.ink);st.setProperty('--ink2',mixHex(t.ink,t.bg,.2));st.setProperty('--ink3',mutedFor(t));st.setProperty('--line',rgba(t.ink,.18));
    st.setProperty('--acc',t.accent);st.setProperty('--accsoft',rgba(t.accent,.14));st.setProperty('--acclit',rgba(t.accent,.26));const f=`"${t.font}", system-ui, -apple-system, sans-serif`;st.setProperty('--sans',f);st.setProperty('--serif',f);st.setProperty('--radius-arz',t.radius);st.setProperty('color-scheme',dark?'dark':'light')}
  document.documentElement.dataset.idiom=prefs.idiom==='studio'?'studio':'game';
  makeAssets();glyphs.clear();
}
const pxFont=()=>{const t=themeNow(),n=prefs.pxFont||(t&&t.title)||'Inter';return PX_FONTS.find(f=>f.n===n)||{n,w:500}};

/* ---------- the record: an append-only list of events; everything on screen is a replay of it ---------- */
const DEV=(()=>{let d=store.get('dev');if(!d){d=Math.random().toString(36).slice(2,7);store.set('dev',d)}return d})();
let seqN=0,lastA=0;
const now=()=>{let a=Date.now();if(a<=lastA)a=lastA+1;lastA=a;return a};
const nid=p=>p+Date.now().toString(36)+(seqN++).toString(36)+DEV.slice(0,3);
let EV=[],S=null,SAMPLE=false;
function blank(){return{W:new Map(),order:[],B:new Map(),bo:[],T:new Map(),L:new Map(),tix:0,ver:0}}
function tagOf(st,g,a){let T=st.T.get(g);if(!T){T={id:g,n:'',m:new Set(),ix:st.tix++,at:a,del:0,pin:0,lock:0,hid:0,pos:null,def:null,ord:null,sub:null};st.T.set(g,T)}return T}
function apply(st,e){
  st.ver++;
  switch(e.k){
    case 'w':{if(st.W.has(e.i))return;const w={id:e.i,at:e.a,b:e.b,t:e.t,x:e.x?1:0,st:0,sa:0,cr:null,ck:null,g:new Set()};
      st.W.set(w.id,w);st.order.push(w.id);let B=st.B.get(e.b);if(!B){B={id:e.b,at:e.a,ind:e.ind||0,nl:e.nl||0,ws:[]};st.B.set(e.b,B);st.bo.push(e.b)}B.ws.push(w.id);
      for(const g of e.g||[]){const T=st.T.get(g);if(T&&!T.del){T.m.add(w.id);w.g.add(g)}}break}
    case 's':{const w=st.W.get(e.w);if(w){w.st=1;w.sa=e.a}break}
    case 'us':{const w=st.W.get(e.w);if(w){w.st=0;w.sa=0}break}
    case 'c':{const w=st.W.get(e.w);if(w)w.cr=e.t?{t:e.t,at:e.a}:null;break}
    case 'x':{const w=st.W.get(e.w);if(w)w.ck={v:e.v?1:0,at:e.a};break}
    /* words already written, made a to-do afterwards: the first word carries the circle, the span runs to the last */
    case 'td':{const ws=e.ws||[],w=st.W.get(ws[0]);if(w){if(e.v)w.td={to:ws[ws.length-1]};else w.td=null}break}
    case 'tg':{const T=tagOf(st,e.g,e.a);for(const[k,v]of Object.entries(e.set||{}))T[k]=v;if(selfDef(T.def,T.n))T.def=null;break}
    case 'tdel':{const T=st.T.get(e.g);if(T){T.del=1;for(const id of T.m){const w=st.W.get(id);if(w)w.g.delete(T.id)}T.m.clear()}break}
    case 'ta':case 'tr':{const T=st.T.get(e.g);if(!T||T.del)break;for(const id of e.ws||[]){const w=st.W.get(id);if(!w)continue;if(e.k==='ta'){T.m.add(id);w.g.add(T.id)}else{T.m.delete(id);w.g.delete(T.id)}}break}
    case 'ln':{const old=st.L.get(e.l);st.L.set(e.l,{id:e.l,from:e.from,to:e.to,at:old?old.at:e.a,del:0,n:old?old.n:st.L.size+1});break}
    case 'lnd':{const L=st.L.get(e.l);if(L)L.del=1;break}
    case 'ind':{const B=st.B.get(e.b);if(B)B.ind=e.v;break}
    /* italic belongs to words; a heading belongs to a whole paragraph */
    case 'it':{for(const id of e.ws||[]){const w=st.W.get(id);if(w)w.it=e.v?1:0}break}
    case 'hd':{for(const b of e.bs||[]){const B=st.B.get(b);if(B)B.hd=e.v?1:0}break}
  }
}
/* starting empty: an 'era' mark sets everything before it aside. Nothing is erased, and cancelling the mark ('unera') brings the earlier record back */
function eraCut(list,until=Infinity){const off=new Set();let cut=-Infinity,id=null;for(const e of list)if(e.k==='unera')off.add(e.r);for(const e of list){if(e.a>until)break;if(e.k==='era'&&!off.has(e.i)&&e.a>cut){cut=e.a;id=e.i}}return{cut,id}}
function derive(list,until=Infinity){const st=blank(),{cut}=eraCut(list,until);for(const e of list){if(e.a>until)break;if(e.a<cut)continue;apply(st,e)}return st}
const sortEv=list=>list.sort((a,b)=>a.a-b.a||(a.i<b.i?-1:a.i>b.i?1:0));
function removeWord(st,id){const w=st.W.get(id);if(!w)return;st.W.delete(id);const oi=st.order.lastIndexOf(id);if(oi>=0)st.order.splice(oi,1);const B=st.B.get(w.b);if(B){B.ws.splice(B.ws.lastIndexOf(id),1);if(!B.ws.length){st.B.delete(w.b);st.bo.splice(st.bo.lastIndexOf(w.b),1)}}for(const g of w.g){const T=st.T.get(g);if(T)T.m.delete(id)}st.ver++}
const onChange=new Set();let chgQ=0;
function changed(kind){chgQ|=kind;if(changed.raf)return;changed.raf=requestAnimationFrame(()=>{changed.raf=0;const k=chgQ;chgQ=0;for(const f of onChange)f(k)})}
const CH={LOG:1,TAGS:2,ACT:4};
function emit(k,o){const e=Object.assign({k,i:nid(k==='w'?'w':'e'),a:now(),d:DEV},o||{});for(const x in e)if(e[x]===undefined)delete e[x];EV.push(e);apply(S,e);scheduleSave();changed(k==='w'?CH.ACT|CH.TAGS:CH.LOG|CH.TAGS);return e}

/* undo and redo cover the archival layer (tags, links, strikes made by selection, checks, corrections); writing itself is kept */
const U={past:[],fut:[]};
function act(label,fwd,inv){for(const[k,o]of fwd)emit(k,o);U.past.push({label,fwd,inv});if(U.past.length>300)U.past.shift();U.fut=[];undoUI();toast(label)}
function undo(){if(typeof draftAbort==='function'&&V&&V.draft){draftAbort();return}const x=U.past.pop();if(!x){toast('nothing to undo');return}for(const[k,o]of x.inv)emit(k,o);U.fut.push(x);undoUI();toast('undone · '+x.label)}
function redo(){const x=U.fut.pop();if(!x)return;for(const[k,o]of x.fwd)emit(k,o);U.past.push(x);undoUI();toast('redone · '+x.label)}
function undoUI(){const u=$('#undo'),r=$('#redo');u.disabled=!U.past.length;r.disabled=!U.fut.length;u.dataset.tip=U.past.length?'undo · '+U.past[U.past.length-1].label:'undo';r.dataset.tip=U.fut.length?'redo · '+U.fut[U.fut.length-1].label:'redo'}

/* ---------- tags ---------- */
const liveTags=(st=S)=>[...st.T.values()].filter(T=>!T.del);
const cleanName=s=>String(s||'').trim().replace(/^#/,'').replace(/\s+/g,'-').replace(/[^\p{L}\p{N}_\-.]/gu,'').slice(0,40);
const SYS={open:'○',done:'●',floaters:'·',struck:'—',today:'◷'};
const tagByName=(n,st=S)=>{n=String(n).toLowerCase();return liveTags(st).find(T=>T.n.toLowerCase()===n)||null};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
/* a filter that is only the new tag's own name is a request for a plain tag, not a saved search for that word: such a tag goes into the same list every other tag lives in */
const selfDef=(d,n)=>{if(!d||!n)return false;const t=String(d).trim().replace(/^#/,'');return !!t&&cleanName(t)===t&&t.toLowerCase()===String(n).toLowerCase()};
function makeTag(name,extra,quiet){const n=cleanName(name);if(!n)return null;if(extra&&selfDef(extra.def,n)){extra=Object.assign({},extra);delete extra.def}if(SYS[n.toLowerCase()]){toast(n+' is a set already');return null}const ex=tagByName(n);if(ex)return ex.id;const g=nid('g');
  const set=Object.assign({n,del:0},extra||{});if(quiet){emit('tg',{g,set});return g}act('new tag · '+n,[['tg',{g,set}]],[['tdel',{g}]]);return g}
function tagWords(g,ids){const T=S.T.get(g);if(!T)return;const add=ids.filter(id=>!T.m.has(id)&&S.W.has(id));if(!add.length)return;act(`${T.n} · ${plural(add.length,'word')}`,[['ta',{g,ws:add}]],[['tr',{g,ws:add}]])}
function untagWords(g,ids){const T=S.T.get(g);if(!T)return;const rm=ids.filter(id=>T.m.has(id));if(!rm.length)return;act(`untagged ${T.n} · ${plural(rm.length,'word')}`,[['tr',{g,ws:rm}]],[['ta',{g,ws:rm}]])}
function setTag(g,patch,label){const T=S.T.get(g);if(!T)return;const prev={};for(const k of Object.keys(patch))prev[k]=T[k]??null;if(Object.keys(patch).every(k=>(patch[k]??null)===prev[k]))return;act(label||T.n,[['tg',{g,set:patch}]],[['tg',{g,set:prev}]])}
function delTag(g){const T=S.T.get(g);if(!T)return;const props={n:T.n,def:T.def,pin:T.pin,lock:T.lock,hid:T.hid,pos:T.pos,ord:T.ord,sub:T.sub||null,grp:T.grp||null,del:0},ms=[...T.m];act('deleted · '+T.n,[['tdel',{g}]],[['tg',{g,set:props}],...(ms.length?[['ta',{g,ws:ms}]]:[])])}

/* the colour wheel: a tag sits at a position on a loop; positions come by halving (old colours never move) or evenly (most distinct) */
const vdc=i=>{let x=0,f=.5;i=i|0;while(i>0){x+=f*(i&1);i>>=1;f/=2}return x};
const PALS={
  prism:p=>({h:p*360,c:.15,l:0}),
  twilight:p=>({h:250+150*Math.sin(p*Math.PI*2)*.9+40*p,c:.12,l:-.06*Math.cos(p*Math.PI*2)}),
  earth:p=>({h:28+105*(.5-.5*Math.cos(p*Math.PI*2)),c:.11+.03*Math.sin(p*Math.PI*4),l:.04*Math.sin(p*Math.PI*2)}),
  tide:p=>({h:170+120*(.5-.5*Math.cos(p*Math.PI*2)),c:.12,l:.05*Math.cos(p*Math.PI*2)}),
  ember:p=>({h:8+70*(.5-.5*Math.cos(p*Math.PI*2)),c:.16-.04*Math.sin(p*Math.PI*2),l:.06*Math.sin(p*Math.PI*2)})};
const colCache=new Map();
function wheelCol(p){const key=prefs.pal+'|'+p.toFixed(4)+'|'+pal().paper;if(colCache.has(key))return colCache.get(key);
  const f=PALS[prefs.pal]||PALS.prism,q=f(((p%1)+1)%1),bg=pal().paper,dark=lumHex(bg)<.25,base=prefs.pal==='prism'?hueHex(pal().acc):0;
  let L=(dark?.78:.56)+q.l,C=q.c,out=null;const hh=((q.h+base)%360+360)%360;
  for(let k=0;k<30;k++){let o=oklchRGB(L,C,hh),c2=C;while(!o.ok&&c2>.02){c2-=.01;o=oklchRGB(L,c2,hh)}const hx=toHex(o.rgb);out=hx;if(contrastHex(hx,bg)>=3)break;L+=dark?.02:-.02}
  colCache.set(key,out);return out}
function tagPos(T,st=S){if(T.pos!=null)return T.pos;if(prefs.wheel==='even'){const ls=liveTags(st).filter(x=>x.pos==null).sort((a,b)=>a.ix-b.ix),k=ls.indexOf(T);return ls.length?k/ls.length:0}return vdc(T.ix)}
const tagCol=(T,st)=>wheelCol(tagPos(T,st));

/* ---------- the filter: a small set algebra over words ---------- */
const OPS={and:'∩',or:'∪',not:'¬'};
const normQ=s=>s.replace(/\/(and|or|not)\b/gi,(m,w)=>OPS[w.toLowerCase()]);
function lex(s){const out=[];let i=0;while(i<s.length){const c=s[i];
  if(/\s/.test(c)){i++;continue}
  if('∩∪¬()'.includes(c)){out.push({t:c,at:i});i++;continue}
  if(c==='&'){out.push({t:'∩',at:i});i++;continue}if(c==='|'){out.push({t:'∪',at:i});i++;continue}
  if(c==='"'||c==='“'||c==='”'){const r=s.slice(i+1).search(/["“”]/),j=r<0?s.length:i+1+r;out.push({t:'txt',v:s.slice(i+1,j),at:i});i=j+1;continue}
  /* ≈word or ≈"a phrase" (also ~): words close in meaning */
  if(c==='≈'||c==='~'){let j=i+1;while(s[j]===' ')j++;const qm=/["“”]/.test(s[j]||'');if(qm){const r=s.slice(j+1).search(/["“”]/),k=r<0?s.length:j+1+r;out.push({t:'sem',v:s.slice(j+1,k).trim(),at:i});i=k+1;continue}
    const m=s.slice(j).match(/^[\p{L}\p{N}_\-']+/u);out.push({t:'sem',v:m?m[0]:'',at:i});i=j+(m?m[0].length:0);continue}
  if(c==='↳'){const m=s.slice(i).match(/^↳(\d+)/);if(m){out.push({t:'link',v:+m[1],at:i});i+=m[0].length;continue}}
  const m=s.slice(i).match(/^#?[\p{L}\p{N}_\-.]+/u);if(m){out.push({t:'name',v:m[0].replace(/^#/,''),at:i});i+=m[0].length;continue}
  i++}return out}
function parse(toks){let p=0;const peek=()=>toks[p],eat=()=>toks[p++];
  const starts=t=>t&&['name','txt','link','sem','(','¬'].includes(t.t);
  function expr(){let l=term();while(peek()&&peek().t==='∪'){eat();l={op:'∪',a:l,b:term()}}return l}
  function term(){let l=fac();while(peek()&&(peek().t==='∩'||starts(peek()))){if(peek().t==='∩')eat();l={op:'∩',a:l,b:fac()}}return l}
  function fac(){const t=eat();if(!t)throw new Error('end');if(t.t==='¬')return{op:'¬',a:fac()};if(t.t==='('){const e=expr();if(!peek()||peek().t!==')')throw new Error('paren');eat();return e}if(t.t==='name'||t.t==='txt'||t.t==='link'||t.t==='sem')return t;throw new Error('tok')}
  if(!toks.length)return null;const e=expr();if(p<toks.length)throw new Error('extra');return e}
const memo={ver:-1,st:null,m:new Map()};
function memoFor(st){if(memo.ver!==st.ver||memo.st!==st){memo.ver=st.ver;memo.st=st;memo.m.clear()}return memo.m}
function tasks(st){const M=memoFor(st);if(M.has('_tasks'))return M.get('_tasks');
  const own=new Map(),open=new Set(),done=new Set();
  for(const bid of st.bo){let cur=null,td=null;for(const id of st.B.get(bid).ws){const w=st.W.get(id);if(w.x){cur=id;td=null}if(w.td&&!w.x)td={h:id,to:w.td.to};if(td){own.set(id,td.h);if(id===td.to)td=null}else if(cur)own.set(id,cur)}}
  for(const[id,c]of own){const w=st.W.get(c);(w.ck&&w.ck.v?done:open).add(id)}
  const r={own,open,done};M.set('_tasks',r);return r}
const wtxt=w=>(w.cr?w.cr.t:w.t).toLowerCase();
function includes(st,phrase){const q=phrase.toLowerCase().trim().split(/\s+/).filter(Boolean),out=new Set();if(!q.length)return out;
  if(q.length===1){for(const id of st.order){const w=st.W.get(id);if(!w.x&&wtxt(w).includes(q[0]))out.add(id)}return out}
  const ph=q.join(' ');for(const bid of st.bo){const ws=st.B.get(bid).ws.filter(id=>!st.W.get(id).x);for(let i=0;i+q.length<=ws.length;i++){const sl=ws.slice(i,i+q.length);if(sl.map(id=>wtxt(st.W.get(id))).join(' ').includes(ph))sl.forEach(id=>out.add(id))}}return out}
function sysSet(st,n){const U=st.order;
  if(n==='open')return tasks(st).open;if(n==='done')return tasks(st).done;
  if(n==='floaters')return new Set(U.filter(id=>!st.W.get(id).g.size));
  if(n==='struck')return new Set(U.filter(id=>st.W.get(id).st));
  if(n==='today'){const k=dayKey(Date.now());return new Set(U.filter(id=>dayKey(st.W.get(id).at)===k))}
  return null}
/* a tag's words: its own (or its definition's), plus every tag placed inside it */
function tagSet(st,T,seen){const subs=(T.sub||[]).map(g=>st.T.get(g)).filter(x=>x&&!x.del);if(!T.def&&!subs.length&&!T.grp)return T.m;
  const M=memoFor(st);if(M.has(T.id))return M.get(T.id);if(seen.has(T.id))return new Set();const s2=new Set([...seen,T.id]);
  let r;if(T.def){try{r=evalN(st,parse(lex(normQ(T.def))),s2)||new Set()}catch(e){r=new Set()}}else r=new Set(T.m);
  if(subs.length){r=new Set(r);for(const X of subs)for(const id of tagSet(st,X,s2))r.add(id)}
  /* unnamed groups inside a held set: any of / all of / not among its parts, nested as deep as wanted */
  if(T.grp){try{const gs=evalN(st,parse(lex(normQ(T.grp))),s2);if(gs){r=new Set(r);for(const id of gs)r.add(id)}}catch(e){}}
  M.set(T.id,r);return r}
function reaches(from,to){const seen=new Set(),stack=[from];while(stack.length){const g=stack.pop();if(g===to)return true;if(seen.has(g))continue;seen.add(g);const T=S.T.get(g);if(T&&T.sub)stack.push(...T.sub)}return false}
function addSub(pg,kids){const P=S.T.get(pg);if(!P)return;const cur=(P.sub||[]).filter(g=>{const X=S.T.get(g);return X&&!X.del});
  const add=[...new Set(kids)].filter(g=>g&&g!==pg&&!cur.includes(g)&&S.T.has(g));const loop=add.filter(g=>reaches(g,pg));
  if(loop.length){toast(`${S.T.get(loop[0]).n} already holds ${P.n}`);return}if(!add.length)return;
  setTag(pg,{sub:[...cur,...add]},`${add.map(g=>S.T.get(g).n).join(', ')} ⊂ ${P.n}`)}
function removeSub(pg,g){const P=S.T.get(pg);if(!P||!P.sub)return;setTag(pg,{sub:P.sub.filter(x=>x!==g)},`${(S.T.get(g)||{}).n} out of ${P.n}`)}
function ordIdx(st){const M=memoFor(st);let m=M.get('_oi');if(!m){m=new Map(st.order.map((id,i)=>[id,i]));M.set('_oi',m)}return m}
const sortIds=ids=>{const oi=ordIdx(S);return[...new Set(ids)].filter(id=>oi.has(id)).sort((a,b)=>oi.get(a)-oi.get(b))};
/* ---------- meaning: word vectors (GloVe, 25,000 common English words, 100 numbers each, the shared component taken out), fetched once on first use.
   ≈word finds the log's words whose vectors lie close to it; nothing leaves the page ---------- */
const SEM={state:'',D:100,ix:null,vec:null,cache:new Map(),TH:.33,STOP:220};
function semLoad(){if(SEM.state)return;SEM.state='loading';if(typeof toast==='function')toast('meaning search · fetching its word list, once');
  Promise.all([fetch('sem.txt').then(r=>{if(!r.ok)throw 0;return r.text()}),fetch('semv.txt').then(r=>{if(!r.ok)throw 0;return r.text()})]).then(([t,b])=>{
    const ws=t.split('\n');SEM.ix=new Map(ws.map((w,i)=>[w,i]));{const z=atob(b.trim()),u=new Int8Array(z.length);for(let i=0;i<z.length;i++)u[i]=z.charCodeAt(i);SEM.vec=u}SEM.state='ready';SEM.cache.clear();memo.ver=-1;if(typeof recomputeQ==='function'){recomputeQ();changed(CH.LOG|CH.TAGS)}
  }).catch(()=>{SEM.state='failed';if(typeof toast==='function')toast('meaning search could not fetch its word list here');if(typeof changed==='function')changed(CH.LOG)})}
/* a word's unit vector, or null: as written, then without an ending, then as the mean of its hyphenated parts */
function semVec(raw){const k=raw.toLowerCase();if(SEM.cache.has(k))return SEM.cache.get(k);let v=null,rank=1e9;
  const base=k.normalize('NFKD').replace(/[^a-z\-']/g,'').replace(/'s$/,'').replace(/'/g,''),tryW=w=>SEM.ix.has(w)?SEM.ix.get(w):-1;
  const cands=w=>[w,w.replace(/ies$/,'y'),w.replace(/es$/,''),w.replace(/s$/,''),w.replace(/ing$/,''),w.replace(/ing$/,'e'),w.replace(/ed$/,''),w.replace(/ed$/,'e'),w.replace(/ly$/,'')];
  const one=w=>{for(const c of cands(w)){if(c.length<2&&c!==w)continue;const i=tryW(c);if(i>=0)return i}return -1};
  const parts=base.includes('-')?[base.replace(/-/g,''),...base.split('-')]:[base],idx=[];
  {const i=one(parts[0]);if(i>=0)idx.push(i);else for(const p of parts.slice(1)){const j=one(p);if(j>=0)idx.push(j)}}
  if(idx.length){const D=SEM.D;v=new Float32Array(D);for(const i of idx){let n=0;const o=i*D;for(let d=0;d<D;d++)n+=SEM.vec[o+d]*SEM.vec[o+d];n=Math.sqrt(n)||1;for(let d=0;d<D;d++)v[d]+=SEM.vec[o+d]/n}
    let n=0;for(let d=0;d<D;d++)n+=v[d]*v[d];n=Math.sqrt(n)||1;for(let d=0;d<D;d++)v[d]/=n;rank=Math.min(...idx)}
  const r=v?{v,rank,base}:null;SEM.cache.set(k,r);return r}
/* the set for ≈phrase: every word at least SEM.TH close to any word of the phrase. The commonest words (the, when, but) only count when written exactly */
function semSet(st,phrase){const out=new Set();if(!phrase)return out;if(SEM.state!=='ready'){semLoad();return SEM.state==='failed'?includes(st,phrase):out}
  const M=memoFor(st),key='sem:'+phrase.toLowerCase();if(M.has(key))return M.get(key);
  const qs=phrase.toLowerCase().split(/\s+/).filter(Boolean),qv=qs.map(semVec).filter(Boolean),exact=new Set(qs.map(q=>q.replace(/[^\p{L}\p{N}]/gu,'')));
  const D=SEM.D;
  const sc=new Map();
  for(const id of st.order){const w=st.W.get(id);if(!w||w.x)continue;const t=wtxt(w),bare=t.replace(/[^\p{L}\p{N}]/gu,'');if(exact.has(bare)){out.add(id);sc.set(id,1);continue}
    if(!qv.length)continue;const x=semVec(t);if(!x||x.rank<SEM.STOP)continue;let s=-1;for(const y of qv){let t=0;for(let d=0;d<D;d++)t+=y.v[d]*x.v[d];if(t>s)s=t}if(s>=SEM.TH){out.add(id);sc.set(id,s)}}
  out.score=sc;M.set(key,out);return out}
if(typeof window!=='undefined')window.__sem={SEM,set:(q)=>semSet(S,q),n:()=>S.order.length,reset:()=>{memo.ver=-1},tag:n=>{const T=[...S.T.values()].find(T=>T.n===n);return T?{def:T.def,del:T.del}:null}};
function evalN(st,n,seen=new Set()){
  if(!n)return null;
  if(n.op==='¬'){const a=evalN(st,n.a,seen);return new Set(st.order.filter(id=>!a.has(id)))}
  if(n.op==='∩'){const a=evalN(st,n.a,seen),b=evalN(st,n.b,seen),[s,l]=a.size<b.size?[a,b]:[b,a];return new Set([...s].filter(x=>l.has(x)))}
  if(n.op==='∪'){const a=evalN(st,n.a,seen),b=evalN(st,n.b,seen);return new Set([...a,...b])}
  if(n.t==='txt')return includes(st,n.v);
  if(n.t==='sem')return semSet(st,n.v);
  if(n.t==='link'){const L=[...st.L.values()].find(x=>x.n===n.v&&!x.del);if(!L)return new Set();const B=st.B.get(L.to);return new Set([...L.from,...(B?B.ws:[])])}
  if(n.t==='name'){const lo=n.v.toLowerCase();const sy=sysSet(st,lo);if(sy)return sy;const T=tagByName(lo,st);if(T)return tagSet(st,T,seen);return includes(st,n.v)}
  return new Set()}
function queryNames(q){const toks=lex(normQ(q)),pos=new Set(),neg=new Set(),or=new Set();toks.forEach((t,i)=>{if(t.t!=='name')return;const n=t.v.toLowerCase(),pv=toks[i-1];if(pv&&pv.t==='¬')neg.add(n);else{pos.add(n);if(pv&&pv.t==='∪'||toks[i+1]&&toks[i+1].t==='∪')or.add(n)}});return{pos,neg,or}}
