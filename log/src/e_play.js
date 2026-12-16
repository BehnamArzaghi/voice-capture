/* ---------- playback: the record replayed at its own pace, like a Civilization map replay ---------- */
const PB={on:false,S:null,T:0,sp:16,playing:false,k:0,list:[],min:0,max:1,idle:true,raf:0,last:0,lastR:0};
const SPEEDS=[1,4,16,64,256];
function startPlay(){const cut=eraCut(EV).cut,pl=EV.filter(e=>e.a>=cut&&e.k!=='era'&&e.k!=='unera');if(!pl.length){toast('nothing to play yet');return}
  closeSel(true);closeInsp();$('#tedit').hidden=true;if(V.resp)V.resp=null;inp.blur();
  PB.list=pl;PB.min=PB.list[0].a-400;PB.max=PB.list[PB.list.length-1].a+400;PB.S=blank();PB.k=0;PB.T=PB.min;PB.on=true;PB.playing=true;PB.last=performance.now();
  $('#app').classList.add('playing');$('#app').classList.toggle('clock',prefs.pbView==='clock');CK.key='';CK.hov=null;layoutMode();$('#playb').setAttribute('aria-pressed','true');$('#playb').dataset.tip='leave playback';DL.key='';pbUI();drawScrub();V.scrollEnd=true;seek(PB.min);cancelAnimationFrame(PB.raf);PB.raf=requestAnimationFrame(pbFrame)}
function stopPlay(){PB.on=false;PB.playing=false;cancelAnimationFrame(PB.raf);mmTip(null);$('#app').classList.remove('playing','clock');$('#playb').setAttribute('aria-pressed','false');$('#playb').dataset.tip='play the log\n\nthe record replayed at its own pace';toast('back to the log');layoutMode();V.scrollEnd=true;changed(CH.LOG|CH.TAGS|CH.ACT);mkUI()}
function togglePlay(){if(!PB.on)return;if(PB.T>=PB.max)seek(PB.min);PB.playing=!PB.playing;PB.last=performance.now();pbUI();if(PB.playing){cancelAnimationFrame(PB.raf);PB.raf=requestAnimationFrame(pbFrame)}}
function seek(T){T=clamp(T,PB.min,PB.max);if(T<PB.T){PB.S=blank();PB.k=0}PB.T=T;const k0=PB.k;while(PB.k<PB.list.length&&PB.list[PB.k].a<=T){apply(PB.S,PB.list[PB.k]);PB.k++}
  if(PB.k!==k0||PB.T===PB.min){V.scrollEnd=true;changed(CH.LOG);if(performance.now()-PB.lastR>220){PB.lastR=performance.now();changed(CH.TAGS)}}return PB.k-k0}
function pbFrame(t){if(!PB.on)return;const dt=Math.min(100,t-PB.last);PB.last=t;
  if(PB.playing){let T=PB.T+dt*PB.sp;const nx=PB.list[PB.k];if(PB.idle&&nx&&nx.a-T>1100*PB.sp)T=Math.max(T,nx.a-450*PB.sp);if(T>=PB.max){T=PB.max;PB.playing=false;pbUI()}
    const n=seek(T);if(n&&PB.sp<=64)for(let i=PB.k-n;i<PB.k;i++)if(PB.list[i].k==='w'){sound('key');break}
    if(PB.list.slice(Math.max(0,PB.k-80),PB.k).some(e=>e.k==='w'&&PB.T-e.a<700*PB.sp))changed(CH.LOG)}
  pbTime();if(PB.playing)PB.raf=requestAnimationFrame(pbFrame)}
function pbTime(){const tx=`${shortDay(PB.T)} · ${hms(PB.T).slice(0,8)}`;$('#pbt').textContent=tx;$('#pbbt').textContent=tx;if(prefs.pbView==='clock'){if(crookOn())drawCrook();else drawDial()}const f=(PB.T-PB.min)/Math.max(1,PB.max-PB.min);$('#phead').style.left=`calc(${(f*100).toFixed(3)}% - 1px)`}
function pbUI(){$('#pbplay').textContent=PB.playing?'pause':PB.T>=PB.max?'again':'play';
  $('#pbsp').replaceChildren(...SPEEDS.map(s=>{const b=h('button',{type:'button','aria-pressed':String(PB.sp===s)},s+'×');b.addEventListener('click',()=>{PB.sp=s;pbUI()});return b}));
  $('#pbidle').setAttribute('aria-pressed',String(PB.idle));
  $('#pbview').replaceChildren(...[['line','line'],['clock','clock']].map(([v,n])=>{const b=h('button',{type:'button','aria-pressed':String(prefs.pbView===v)},n);b.addEventListener('click',()=>{prefs.pbView=v;savePrefs();$('#app').classList.toggle('clock',v==='clock');DL.key='';CK.key='';pbUI();if(v==='line')drawScrub();pbTime();mmGo()});return b}))}
function drawScrub(){const cv=$('#scv'),r=cv.getBoundingClientRect(),W=Math.max(40,Math.floor(r.width/3)),H=Math.max(6,Math.floor(r.height/3));cv.width=W;cv.height=H;const g=cv.getContext('2d'),P=pal(),bins=new Array(W).fill(0);
  for(const e of PB.list)if(e.k==='w'){const i=Math.min(W-1,Math.floor((e.a-PB.min)/(PB.max-PB.min)*W));bins[i]++}const mx=Math.max(1,...bins);
  g.clearRect(0,0,W,H);g.fillStyle=P.ink3;g.globalAlpha=.35;g.fillRect(0,H-1,W,1);g.globalAlpha=1;
  for(let i=0;i<W;i++)if(bins[i]){const hh=Math.max(1,Math.round(Math.sqrt(bins[i]/mx)*(H-2)));g.fillStyle=P.ink;g.fillRect(i,H-1-hh,1,hh)}
  let dk=dayKey(PB.min);g.fillStyle=P.acc;for(let i=0;i<W;i++){const t=PB.min+(i/W)*(PB.max-PB.min),k=dayKey(t);if(k!==dk){g.fillRect(i,0,1,H);dk=k}}}
/* the clock: the same record wrapped one turn per day, midnight at the top, the spiral widening as the days go on */
const DL={key:'',base:null,past:null,pk:0,geo:null};
function dialGeo(){const cv=$('#dial'),dpr=Math.min(2,devicePixelRatio||1),W=Math.round(cv.clientWidth*dpr);const d0=new Date(PB.min);d0.setHours(0,0,0,0);const t0=d0.getTime(),days=Math.max(1,Math.ceil((PB.max-t0)/864e5));
  const R=W/2-16*dpr,r0=W*.15,ring=(R-r0)/days,c=W/2,pos=t=>{const f=(t-t0)/864e5,a=(f%1)*Math.PI*2-Math.PI/2,rad=r0+f*ring;return[c+rad*Math.cos(a),c+rad*Math.sin(a)]};return{W,dpr,t0,days,R,r0,ring,c,pos}}
function drawDial(){const cv=$('#dial');if(!cv.clientWidth)return;const G=dialGeo(),P=pal(),key=[PB.min,PB.max,G.W,P.paper,PB.list.length].join('|');
  if(cv.width!==G.W){cv.width=G.W;cv.height=G.W}
  if(DL.key!==key){DL.key=key;DL.geo=G;const mk=()=>{const o=document.createElement('canvas');o.width=o.height=G.W;return o};DL.base=mk();DL.past=mk();DL.pk=0;const g=DL.base.getContext('2d'),dp=G.dpr;
    g.strokeStyle=P.ink3;g.globalAlpha=.35;g.lineWidth=dp;g.beginPath();for(let i=0;i<=G.days*96;i++){const[x,y]=G.pos(G.t0+i/96*864e5);i?g.lineTo(x,y):g.moveTo(x,y)}g.stroke();g.globalAlpha=1;
    g.fillStyle=P.ink3;g.font=`500 ${9*dp}px Inter, sans-serif`;g.textAlign='center';g.textBaseline='middle';
    for(let hr=0;hr<24;hr++){const a=hr/24*Math.PI*2-Math.PI/2,o=G.R+(hr%6?3:6)*dp,i=G.R+1*dp;g.globalAlpha=hr%6?.4:.9;g.fillRect(Math.round(G.c+o*Math.cos(a)-dp/2),Math.round(G.c+o*Math.sin(a)-dp/2),dp*(hr%6?1:2),dp*(hr%6?1:2));
      if(hr%6===0){g.fillText(String(hr).padStart(2,'0'),G.c+(G.R+12*dp)*Math.cos(a),G.c+(G.R+12*dp)*Math.sin(a))}}g.globalAlpha=1;
    g.fillStyle=P.ink3;g.globalAlpha=.45;for(const e of PB.list)if(e.k==='w'){const[x,y]=G.pos(e.a);g.fillRect(Math.round(x),Math.round(y),Math.ceil(2*dp),Math.ceil(2*dp))}g.globalAlpha=1}
  const geo=DL.geo,pg=DL.past.getContext('2d');if(PB.k<DL.pk){pg.clearRect(0,0,geo.W,geo.W);DL.pk=0}
  for(;DL.pk<PB.k;DL.pk++){const e=PB.list[DL.pk];const[x,y]=geo.pos(e.a);if(e.k==='w'){pg.fillStyle=P.ink;pg.fillRect(Math.round(x),Math.round(y),Math.ceil(2.2*geo.dpr),Math.ceil(2.2*geo.dpr))}else if(e.k==='ta'||e.k==='ln'||e.k==='x'){pg.fillStyle=P.acc;pg.fillRect(Math.round(x)-geo.dpr,Math.round(y)-geo.dpr,3*geo.dpr,3*geo.dpr)}}
  const g=cv.getContext('2d');g.clearRect(0,0,geo.W,geo.W);g.drawImage(DL.base,0,0);g.drawImage(DL.past,0,0);
  const[hx,hy]=geo.pos(PB.T),dp=geo.dpr;g.strokeStyle=P.acc;g.lineWidth=1.5*dp;g.beginPath();g.moveTo(geo.c,geo.c);g.lineTo(hx,hy);g.stroke();g.fillStyle=P.acc;g.fillRect(Math.round(hx-2.5*dp),Math.round(hy-2.5*dp),5*dp,5*dp);
  g.fillStyle=P.paper;g.beginPath();g.arc(geo.c,geo.c,geo.r0-4*dp,0,Math.PI*2);g.fill();
  g.fillStyle=P.ink;g.textAlign='center';g.textBaseline='middle';g.font=`600 ${15*dp}px Inter, sans-serif`;g.fillText(hms(PB.T).slice(0,5),geo.c,geo.c-5*dp);g.fillStyle=P.ink3;g.font=`500 ${8.5*dp}px Inter, sans-serif`;g.fillText(shortDay(PB.T),geo.c,geo.c+9*dp)}
{const cv=$('#dial');let on=false;const at=e=>{const G=DL.geo;if(!G)return;const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*G.dpr-G.c,y=(e.clientY-r.top)*G.dpr-G.c,a=((Math.atan2(y,x)+Math.PI/2)/(Math.PI*2)+1)%1,f=(Math.hypot(x,y)-G.r0)/G.ring,k=Math.round(f-a);
    seek(clamp(G.t0+(k+a)*864e5,PB.min,PB.max));pbTime()};
  cv.addEventListener('pointerdown',e=>{if(!PB.on)return;on=true;cv.setPointerCapture(e.pointerId);at(e)});cv.addEventListener('pointermove',e=>{if(on)at(e)});
  const end=()=>{on=false;PB.last=performance.now()};cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end)}
/* the clock as the side line's own continuation: up the left edge, a sharp right at the top corner, then one turn per day, spiralling in.
   Same hairline, same heavier stroke for what has played, same small bumps where days begin */
const CK={key:'',base:null,past:null,pk:0,geo:null,hov:null};
function crookOn(){const c=$('#crook');return PB.on&&prefs.pbView==='clock'&&!!c&&!!c.offsetParent}
function crookGeo(){const cv=$('#crook'),lw=$('#logw'),mini=$('#mini'),dpr=Math.min(2,devicePixelRatio||1),lr=lw.getBoundingClientRect(),mr=mini.getBoundingClientRect();
  const blk=$('#logc .blk')||$('#live'),tl=blk?blk.getBoundingClientRect().left-lr.left:lw.clientWidth*.3,top=mr.top-lr.top,x1=mr.right-lr.left;
  const avail=tl-x1-34;let D=clamp(avail,150,300);D=Math.max(120,Math.min(D,(lw.clientHeight-top-40)*.66));const over=avail<150;
  const L=Math.round(x1),T=Math.round(top-10),Wc=Math.ceil(D+34),Hc=Math.ceil(D+24);
  cv.style.left=L+'px';cv.style.top=T+'px';cv.style.width=Wc+'px';cv.style.height=Hc+'px';const W=Math.round(Wc*dpr),H=Math.round(Hc*dpr);if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  const R=D/2,yc=(top-T)*dpr,cx=(18+R)*dpr,cy=yc+R*dpr,day=864e5;
  const dA=new Date(PB.min);dA.setHours(0,0,0,0);const dB=new Date(PB.max);dB.setHours(0,0,0,0);let n=Math.round((dB-dA)/day)+1;const r0=R*.32,maxN=Math.max(1,Math.floor((R-r0)/7));
  let t0=dA.getTime();if(n>maxN){const d=new Date(dB);d.setDate(d.getDate()-(maxN-1));t0=d.getTime();n=maxN}const ring=(R-r0)/n;
  const uOf=t=>clamp((t-t0)/day,0,n),pos=u=>{const a=u*Math.PI*2-Math.PI/2,r=(R-u*ring)*dpr;return[cx+r*Math.cos(a),cy+r*Math.sin(a),a]};
  return{W,H,dpr,R,r0,ring,cx,cy,yc,t0,n,day,uOf,pos,over,key:[W,H,PB.min,PB.max,PB.list.length,pal().paper,pal().acc].join('|')}}
function crookPath(g,G,u0,u1){const st=1/96;g.beginPath();let[x,y]=G.pos(u0);g.moveTo(x,y);for(let u=u0+st;u<u1;u+=st){[x,y]=G.pos(u);g.lineTo(x,y)}[x,y]=G.pos(u1);g.lineTo(x,y)}
function drawCrook(){const cv=$('#crook');if(!cv||!cv.offsetParent)return;const G=crookGeo(),P=pal(),dp=G.dpr;
  if(CK.key!==G.key){CK.key=G.key;CK.geo=G;const mk=()=>{const o=document.createElement('canvas');o.width=G.W;o.height=G.H;return o};CK.base=mk();CK.past=mk();CK.pk=0;const g=CK.base.getContext('2d');
    if(G.over){g.fillStyle=P.paper;g.globalAlpha=.92;g.beginPath();g.arc(G.cx,G.cy,(G.R+8)*dp,0,Math.PI*2);g.fill();g.globalAlpha=1}
    g.strokeStyle=P.acc;g.globalAlpha=.55;g.lineWidth=dp;g.beginPath();g.moveTo(0,G.yc+dp/2);g.lineTo(G.cx,G.yc+dp/2);g.stroke();crookPath(g,G,0,G.n);g.stroke();g.globalAlpha=1;
    g.fillStyle=P.acc;for(let k=0;k<=G.n;k++){const[x,y]=G.pos(k);g.fillRect(Math.round(x-1.5*dp),Math.round(y-3.5*dp),3*dp,3*dp)}
    g.fillStyle=P.ink3;for(let q=1;q<4;q++){const a=q/4*Math.PI*2-Math.PI/2,r=(G.R+5)*dp;g.fillRect(Math.round(G.cx+r*Math.cos(a)-dp/2),Math.round(G.cy+r*Math.sin(a)-dp/2),dp,dp)}
    g.fillStyle=P.ink;g.globalAlpha=.2;for(const e of PB.list)if(e.k==='w'&&e.a>=G.t0){const[x,y,a]=G.pos(G.uOf(e.a));g.fillRect(Math.round(x-Math.cos(a)*4.5*dp-dp),Math.round(y-Math.sin(a)*4.5*dp-dp),2*dp,2*dp)}g.globalAlpha=1}
  const geo=CK.geo,pg=CK.past.getContext('2d');if(PB.k<CK.pk){pg.clearRect(0,0,geo.W,geo.H);CK.pk=0}
  pg.fillStyle=P.ink;pg.globalAlpha=.85;for(;CK.pk<PB.k;CK.pk++){const e=PB.list[CK.pk];if(e.k!=='w'||e.a<geo.t0)continue;const[x,y,a]=geo.pos(geo.uOf(e.a));pg.fillRect(Math.round(x-Math.cos(a)*4.5*dp-dp),Math.round(y-Math.sin(a)*4.5*dp-dp),2*dp,2*dp)}pg.globalAlpha=1;
  const g=cv.getContext('2d');g.clearRect(0,0,geo.W,geo.H);g.drawImage(CK.base,0,0);g.drawImage(CK.past,0,0);
  /* what has played: the heavier stroke, as the side line draws the stretch in view */
  const uT=geo.uOf(PB.T);g.strokeStyle=P.acc;g.lineWidth=2*dp;g.lineCap='butt';if(PB.T>=geo.t0){g.beginPath();g.moveTo(0,geo.yc+dp);g.lineTo(geo.cx,geo.yc+dp);g.stroke();crookPath(g,geo,0,uT);g.stroke()}
  const[hx,hy,ha]=geo.pos(uT),nx=Math.cos(ha),ny=Math.sin(ha);g.lineWidth=dp;g.beginPath();g.moveTo(hx-nx*4*dp,hy-ny*4*dp);g.lineTo(hx+nx*4*dp,hy+ny*4*dp);g.stroke();g.fillStyle=P.acc;g.fillRect(Math.round(hx-1.5*dp),Math.round(hy-1.5*dp),3*dp,3*dp);
  if(CK.hov){const[x,y,a]=geo.pos(geo.uOf(CK.hov.t));g.fillStyle=P.ink;g.fillRect(Math.round(x-1.5*dp),Math.round(y-1.5*dp),3*dp,3*dp)}
  g.fillStyle=P.ink;g.textAlign='center';g.textBaseline='middle';g.font=`600 ${13*dp}px Inter, system-ui, sans-serif`;g.fillText(ampm(PB.T),geo.cx,geo.cy-5*dp);g.fillStyle=P.ink3;g.font=`500 ${8.5*dp}px Inter, system-ui, sans-serif`;g.fillText(shortDay(PB.T),geo.cx,geo.cy+9*dp);
  const tp=$('#mtip');if(CK.hov&&tp){tp.replaceChildren(h('b',{},ampm(CK.hov.t)));tp.classList.remove('exact','r');tp.classList.add('on');tp.style.left=Math.round(cv.offsetLeft+CK.hov.x/geo.dpr+12)+'px';tp.style.right='auto';tp.style.top=Math.round(cv.offsetTop+CK.hov.y/geo.dpr)+'px'}}
{const cv=$('#crook');let on=false;const at=e=>{const G=CK.geo;if(!G)return null;const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*G.dpr,y=(e.clientY-r.top)*G.dpr,dx=x-G.cx,dy=y-G.cy,dist=Math.hypot(dx,dy)/G.dpr;
    if(!on&&(dist>G.R+12||dist<G.r0-6))return null;const a=((Math.atan2(dy,dx)+Math.PI/2)/(Math.PI*2)+1)%1,k=Math.round((G.R-dist)/G.ring-a),u=clamp(k+a,0,G.n);return{t:clamp(G.t0+u*G.day,PB.min,PB.max),x,y}};
  cv.addEventListener('pointerdown',e=>{if(!PB.on)return;const p=at(e);if(!p)return;on=true;cv.setPointerCapture(e.pointerId);seek(p.t);pbTime()});
  cv.addEventListener('pointermove',e=>{const p=at(e);cv.style.cursor=p?(on?'grabbing':'grab'):'default';if(on&&p){seek(p.t);CK.hov=p;pbTime();return}CK.hov=e.pointerType==='mouse'?p:null;if(!PB.playing)drawCrook();if(!p)mmTip(null)});
  cv.addEventListener('pointerleave',()=>{CK.hov=null;mmTip(null);if(PB.on&&!PB.playing)drawCrook()});
  const end=()=>{on=false;PB.last=performance.now()};cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end)}
addEventListener('resize',()=>{CK.key='';if(crookOn())drawCrook()});
{const sc=$('#scrub');let drag=false;const at=e=>{const r=sc.getBoundingClientRect();return PB.min+clamp((e.clientX-r.left)/r.width,0,1)*(PB.max-PB.min)};
  sc.addEventListener('pointerdown',e=>{if(!PB.on)return;drag=true;sc.setPointerCapture(e.pointerId);seek(at(e));pbTime()});
  sc.addEventListener('pointermove',e=>{if(drag){seek(at(e));pbTime()}});
  sc.addEventListener('pointerup',()=>{drag=false;PB.last=performance.now()})}
$('#pbplay').addEventListener('click',togglePlay);
$('#pbskip').addEventListener('click',()=>{const nx=PB.list[PB.k];if(nx){seek(nx.a);pbTime()}});
$('#pbidle').addEventListener('click',()=>{PB.idle=!PB.idle;pbUI()});
$('#pbdone').addEventListener('click',stopPlay);$('#pbx').addEventListener('click',stopPlay);
$('#playb').addEventListener('click',()=>PB.on?stopPlay():startPlay());

/* ---------- sound: small, made on the spot ---------- */
const AU={ctx:null,bus:null,noise:null,last:0};
function au(){if(!prefs.snd)return null;if(!AU.ctx){try{const C=window.AudioContext||window.webkitAudioContext;AU.ctx=new C();AU.bus=AU.ctx.createGain();AU.bus.connect(AU.ctx.destination);
  const n=AU.ctx.createBuffer(1,Math.floor(AU.ctx.sampleRate*.12),AU.ctx.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,4);AU.noise=n}catch(e){return null}}
  if(AU.ctx.state==='suspended')AU.ctx.resume().catch(()=>{});AU.bus.gain.value=prefs.vol*prefs.vol;return AU.ctx}
function sound(kind){const c=au();if(!c)return;const t=c.currentTime;if(kind==='key'&&t-AU.last<.02)return;AU.last=t;
  try{if(kind==='key'||kind==='space'||kind==='tick'){const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=AU.noise;f.type='bandpass';f.frequency.value=kind==='space'?820:kind==='tick'?3400:1900+Math.random()*1100;f.Q.value=kind==='space'?1.1:3;
      g.gain.setValueAtTime(kind==='space'?.55:kind==='tick'?.3:.34,t);g.gain.exponentialRampToValueAtTime(.001,t+(kind==='space'?.08:.045));s.connect(f).connect(g).connect(AU.bus);s.start(t);s.stop(t+.12)}
    else if(kind==='enter'){for(const[fr,a]of[[523.25,.1],[784,.06],[1046.5,.035]]){const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=fr;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(a,t+.008);g.gain.exponentialRampToValueAtTime(.0005,t+1.6);o.connect(g).connect(AU.bus);o.start(t);o.stop(t+1.7)}}
    else if(kind==='strike'){const o=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();o.type='triangle';o.frequency.setValueAtTime(380,t);o.frequency.exponentialRampToValueAtTime(150,t+.14);f.type='lowpass';f.frequency.value=1400;g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.connect(f).connect(g).connect(AU.bus);o.start(t);o.stop(t+.2)}}catch(e){}}

/* ---------- keeping: this browser first, then Google Drive (Voice Notes Inbox/LOG). Each device writes only its own files,
   log.<device>.<part>.json, so two devices never write the same file; every file is read and joined by event id. The one-time
   copy from the LOG artifact sits read-only in "LOG import". Sign-in is the app's own (the Library), shared on this origin. ---------- */
let REAL=[];
const SY={state:'local',err:'',timer:0,writing:false,pending:false,written:new Map(),files:new Map(),seen:new Map(),ready:false,fid:null,imp:null,pull:0};
const DRV=window.VCDrive||null;
function keptUI(){const k=$('#kept'),m={local:'saved on this device only',connecting:'connecting…',saving:'saving…',synced:'saved in Drive',signin:'kept on this device · sign in from the library',error:'not saved to Drive'};const kt=SAMPLE?'sample · your words wait here':(m[SY.state]||'')+(SY.state==='error'&&SY.err?' · '+SY.err:'');k.textContent=kt;k.dataset.tip=kt;k.removeAttribute('title');k.dataset.s=SAMPLE?'sample':SY.state;k.classList.toggle('sample',SAMPLE);k.classList.toggle('warn',!SAMPLE&&(SY.state==='error'||SY.state==='signin'));
  const t=$('#t-kept-s');if(t)t.textContent=SAMPLE?'sample · not saved':SY.state==='synced'?'saved in Drive · Voice Notes Inbox/LOG':SY.state==='local'?'saved in this browser only':SY.state==='signin'?'kept in this browser until Drive is signed in':SY.state==='error'?'Drive unreachable · saved in this browser':'saving…'}
function scheduleSave(){if(SAMPLE){clearTimeout(SY.timer);SY.timer=setTimeout(()=>store.set('samplemine',EV.filter(e=>e.d===DEV)),900);return}clearTimeout(SY.timer);SY.timer=setTimeout(save,1400)}
function settled(){const cut=Date.now()-prefs.grace*1000-150,act=new Set(ACT.ids);let held=false;const out=EV.filter(e=>{if(e.k==='w'&&act.has(e.i)&&e.a>cut){held=true;return false}return true});return{out,held}}
/* the local copy of the log lives in the browser's database, which holds far more than the 5 MB of plain storage; plain storage is the fallback */
const IDB={db:null,open(){if(this.p)return this.p;this.p=new Promise(res=>{try{const r=indexedDB.open('log2',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>{this.db=r.result;res(this.db)};r.onerror=()=>res(null);r.onblocked=()=>res(null)}catch(e){res(null)}});return this.p},
  async get(k){const db=await this.open();if(!db)return undefined;return new Promise(res=>{try{const q=db.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(undefined)}catch(e){res(undefined)}})},
  async set(k,v){const db=await this.open();if(!db)return false;return new Promise(res=>{try{const tx=db.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);tx.oncomplete=()=>res(true);tx.onerror=tx.onabort=()=>res(false)}catch(e){res(false)}})}};
async function saveLocal(out){if(await IDB.set('ev',out)){try{localStorage.removeItem('log2:ev')}catch(e){}return true}return store.set('ev',out)}
/* words still inside the grace window are not saved yet; when the page goes (a sign-in round trip, a closed tab) they are kept in
   plain storage at once, which is written before the page leaves, and joined back in at the next open */
function keepTail(){if(SAMPLE)return;try{const cut=Date.now()-36e5;store.set('tail',EV.filter(e=>e.d===DEV&&e.a>cut))}catch(e){}}
addEventListener('pagehide',keepTail);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){keepTail();save()}else pull()});
function save(){if(SAMPLE)return;const{out,held}=settled();saveLocal(out).then(ok=>{if(!ok)SY.err='browser storage full'});if(held)SY.timer=setTimeout(save,prefs.grace*1000+300);if(SY.ready)pushSoon()}
/* Drive gets the log at most every 8 s while writing goes on (only the newest part of 250 KB is sent); the browser's copy is kept at once */
function pushSoon(){const wait=8000-(Date.now()-(SY.lastPush||0));if(wait<=0||document.visibilityState==='hidden'){clearTimeout(SY.pt);SY.pt=0;SY.lastPush=Date.now();pushRemote(settled().out)}else if(!SY.pt)SY.pt=setTimeout(()=>{SY.pt=0;pushSoon()},wait)}
const signedIn=()=>!!(DRV&&DRV.token());
async function folders(){if(SY.fid)return SY.fid;const inbox=await DRV.inbox();SY.fid=await DRV.ensureSub(inbox,'LOG','LOG: the log, one set of files per device');
  try{SY.imp=await DRV.findFolder('LOG import',inbox)}catch(e){SY.imp=null}return SY.fid}
async function pushRemote(list){if(SY.writing){SY.pending=true;return}if(!signedIn()){SY.state='signin';keptUI();return}SY.writing=true;SY.state='saving';keptUI();
  try{const fid=await folders();const mine=list.filter(e=>e.d===DEV),chunks=[];let cur=[],sz=0;for(const e of mine){const l=JSON.stringify(e).length+1;if(cur.length&&(sz+l>250000||cur.length>=2000)){chunks.push(cur);cur=[];sz=0}cur.push(e);sz+=l}if(cur.length)chunks.push(cur);
    for(let n=0;n<chunks.length;n++){const part=chunks[n],name=`log.${DEV}.${String(n).padStart(4,'0')}.json`,sig=part.length+':'+part[part.length-1].i;if(SY.written.get(name)===sig)continue;
      const r=await DRV.saveJson(fid,name,{v:1,d:DEV,n,ev:part},SY.files.get(name)||null,`LOG · ${part.filter(e=>e.k==='w').length} words`);SY.files.set(name,r.id);SY.seen.set(r.id,r.modifiedTime);SY.written.set(name,sig)}
    SY.state='synced';SY.err=''}catch(e){if(DRV&&e instanceof DRV.AuthError)SY.state='signin';else{SY.state='error';SY.err=String(e&&e.message||'error').slice(0,60)}}
  SY.writing=false;keptUI();if(SY.pending){SY.pending=false;pushRemote(settled().out)}}
/* read every file, or only those changed since the last read (another device's writing) */
async function pull(){if(!SY.ready||SY.writing||!signedIn()||Date.now()-SY.pull<20000)return;SY.pull=Date.now();try{await readAll(true)}catch(e){}}
async function readAll(onlyNew){const fid=await folders(),q=p=>`'${p}' in parents and trashed = false and name contains 'log.'`;
  const list=(await DRV.list(q(fid),'id,name,modifiedTime')).concat(SY.imp?(await DRV.list(q(SY.imp),'id,name,modifiedTime')):[]);const remote=[];
  for(const f of list){if(!/^log\..+\.json$/.test(f.name))continue;const mineF=f.name.startsWith(`log.${DEV}.`);if(mineF)SY.files.set(f.name,f.id);if(onlyNew&&SY.seen.get(f.id)===f.modifiedTime)continue;
    let b=null;try{b=await DRV.getJson(f.id)}catch(e){if(DRV&&e instanceof DRV.AuthError)throw e;continue}SY.seen.set(f.id,f.modifiedTime);
    if(b&&Array.isArray(b.ev)){for(const e of b.ev)if(e&&typeof e.i==='string'&&typeof e.k==='string'&&typeof e.a==='number')remote.push(e);if(mineF&&b.d===DEV&&b.ev.length)SY.written.set(f.name,b.ev.length+':'+b.ev[b.ev.length-1].i)}}
  return mergeIn(remote)}
async function connect(){
  if(!DRV){SY.state='local';keptUI();return}
  if(!signedIn()){SY.state='signin';keptUI();setTimeout(connect,30000);return}
  SY.state='connecting';keptUI();
  try{const got=await readAll(false);SY.ready=true;SY.pull=Date.now();SY.state='synced';keptUI();if(SAMPLE&&got&&!prefs.seenSample)leaveSample();else save()}
  catch(e){SY.ready=false;if(DRV&&e instanceof DRV.AuthError){SY.state='signin';setTimeout(connect,30000)}else{SY.state='error';SY.err=String(e&&e.message||'error').slice(0,60);setTimeout(connect,60000)}keptUI()}}
setInterval(()=>{if(document.visibilityState==='visible')pull()},120000);
/* for the app around it: how long since the last keystroke, so a sign-in round trip never lands mid-sentence */
window.__log={idle:()=>Date.now()-(window.__logKey||0),flush:()=>{keepTail();SY.lastPush=0;save()}};
addEventListener('keydown',()=>{window.__logKey=Date.now()},true);addEventListener('beforeinput',()=>{window.__logKey=Date.now()},true);
function mergeIn(list){const have=new Set(REAL.map(e=>e.i)),add=list.filter(e=>e&&typeof e.i==='string'&&typeof e.k==='string'&&typeof e.a==='number'&&!have.has(e.i));if(!add.length)return 0;
  REAL.push(...add);sortEv(REAL);if(!SAMPLE){EV=REAL;rederive()}return add.length}
function rederive(){S=derive(EV);memo.ver=-1;colCache.clear();changed(CH.LOG|CH.TAGS|CH.ACT)}

/* ---------- the sample: built from the LOG feature list, shown until you start your own ---------- */
function sampleEvents(){
  const out=[],T0=new Date();T0.setDate(T0.getDate()-1);T0.setHours(21,40,12,0);let t=T0.getTime(),r=rng(7);const tags={};
  const ev=(k,o)=>{const e=Object.assign({k,i:'s'+out.length.toString(36)+(k==='w'?'w':'e'),a:t,d:'sample'},o);if(k==='w')e.i='w'+e.i;out.push(e);return e};
  const tag=(n,extra)=>{const g='g-'+n;tags[n]=g;ev('tg',{g,set:Object.assign({n,del:0},extra||{})});t+=900;return g};
  const block=(txt,at,o={})=>{if(at)t=at;const b='bs'+out.length,ids=[];let first=true;for(const raw of txt.split(' ')){t+=Math.round(260+r()*520+(r()<.07?2400+r()*4000:0));const x=raw==='/x';const e=ev('w',{b,t:x?'○':raw,x:x?1:undefined,ind:first?o.ind:undefined,g:o.g});first=false;ids.push(e.i)}return{b,ids}};
  const later=ms=>{t+=ms};const tagW=(n,ids)=>{later(1800+r()*2500);ev('ta',{g:tags[n],ws:ids})};
  tag('structure',{pin:1,ord:0});tag('tags',{pin:1,ord:1});tag('time',{pin:1,ord:2});tag('grocery',{pin:1,ord:3});tag('question');tag('editing');tag('colour');tag('ui');
  const b1=block('how am I going to figure out the structure of this damn app?');tagW('question',b1.ids);tagW('structure',b1.ids);
  const b2=block('tags are sets. a broader tag like math could be any text tagged calculus or trig or finance.',t+4*6e4);tagW('tags',b2.ids);tagW('structure',b2.ids.slice(0,3));
  const b3=block('each word is stamped when the space bar lands, never per letter. timestamps stay hidden until a word is asked for them.',t+5*6e4);tagW('time',b3.ids);
  const b4=block('a few seconds of grace for typos, then deletions become erasures strikes, so the record keeps the change of mind as well as the thought.',t+6*6e4);later(1500);ev('s',{w:b4.ids[10]});tagW('editing',b4.ids);
  const b5=block('/x eggs /x lemons /x coffee /x rice /x olive oil',t+19*6e4);tagW('grocery',b5.ids);
  const b6=block('colour by halving the wheel: opposite, then quarters, then eighths, so old colours never move.',t+9*6e4);tagW('colour',b6.ids);tagW('ui',b6.ids.slice(0,5));
  ev('tg',{g:'g-build',set:{n:'build',def:'structure ∪ ui ∪ colour',pin:1,ord:4,del:0}});later(600);
  const now0=Date.now();
  const b7=block('start from an event log. every action is an event with a time, and what you see is only the replay.',now0-27*6e4);ev('ln',{l:'ls1',from:b1.ids,to:b7.b});tagW('structure',b7.ids);
  later(9*6e4);ev('x',{w:b5.ids[0],v:1});later(4000);ev('x',{w:b5.ids[4],v:1});
  const b8=block('filters read like sentences: tags joined by set operations, plus plain words in quotes.',now0-16*6e4);tagW('tags',b8.ids);
  const b9=block('/x write the manual /x record a short tutorial /x keep the interface copy brief',now0-12*6e4,{ind:1});tagW('ui',b9.ids);
  const b10=block('hover a word to see when it arrived and what holds it. select words to tag them, strike them, or answer them.',now0-8*6e4);tagW('ui',b10.ids);
  const b11=block('teh playback should let the long silences fold away.',now0-4*6e4);later(5200);ev('c',{w:b11.ids[0],t:'the'});tagW('time',b11.ids);
  later(30*1000);ev('x',{w:b9.ids[0],v:1});
  return sortEv(out.filter(e=>e.a<Date.now()-500))}
function rng(seed){return()=>{seed=(seed+0x6D2B79F5)|0;let x=Math.imul(seed^(seed>>>15),1|seed);x=(x+Math.imul(x^(x>>>7),61|x))^x;return((x^(x>>>14))>>>0)/4294967296}}
function enterSample(){SAMPLE=true;EV=sampleEvents();{const mine=store.get('samplemine');if(Array.isArray(mine)){const have=new Set(EV.map(e=>e.i));for(const e of mine)if(e&&typeof e.i==='string'&&typeof e.a==='number'&&!have.has(e.i))EV.push(e);sortEv(EV)}}S=derive(EV);U.past=[];U.fut=[];undoUI();ACT.ids=[];ACT.partial='';ACT.b=nid('b');PX.items.clear();keptUI();changed(CH.LOG|CH.TAGS|CH.ACT)}
/* what was written inside the sample comes along: the words and anything done to them; the sample's own tags stay behind */
function sampleCarry(){const mine=EV.filter(e=>e.d===DEV),words=new Set(mine.filter(e=>e.k==='w').map(e=>e.i)),blocks=new Set(mine.filter(e=>e.k==='w').map(e=>e.b)),own=g=>!String(g).startsWith('g-');
  const tags=new Set(mine.filter(e=>e.k==='tg'&&own(e.g)).map(e=>e.g));const out=[];
  for(const e0 of mine){const e=Object.assign({},e0);
    if(e.k==='w'){if(e.g)e.g=e.g.filter(own);out.push(e);continue}
    if(['s','us','c','x'].includes(e.k)){if(words.has(e.w))out.push(e);continue}
    if(e.k==='td'){if((e.ws||[]).every(id=>words.has(id)))out.push(e);continue}
    if(e.k==='tg'||e.k==='tdel'){if(own(e.g)){if(e.set&&e.set.sub)e.set=Object.assign({},e.set,{sub:e.set.sub.filter(own)});out.push(e)}continue}
    if(e.k==='ta'||e.k==='tr'){if(own(e.g)&&tags.has(e.g)){e.ws=(e.ws||[]).filter(id=>words.has(id));if(e.ws.length)out.push(e)}continue}
    if(e.k==='ln'){if(blocks.has(e.to)&&(e.from||[]).every(id=>words.has(id)))out.push(e);continue}
    if(e.k==='ind'){if(blocks.has(e.b))out.push(e);continue}
    if(e.k==='it'){e.ws=(e.ws||[]).filter(id=>words.has(id));if(e.ws.length)out.push(e);continue}
    if(e.k==='hd'){e.bs=(e.bs||[]).filter(b=>blocks.has(b));if(e.bs.length)out.push(e);continue}
    if(e.k==='lnd')out.push(e)}
  return out}
function leaveSample(){if(PB.on)stopPlay();const carry=SAMPLE?sampleCarry():[];SAMPLE=false;prefs.seenSample=true;savePrefs();EV=REAL;U.past=[];U.fut=[];undoUI();ACT.ids=[];ACT.partial='';ACT.b=nid('b');PX.items.clear();V.q='';$('#q').value='';recomputeQ();V.resp=null;const n=carry.length?mergeIn(carry):0;store.set('samplemine',[]);if(n)scheduleSave();rederive();keptUI();renderTools();focusIn();const nw=carry.filter(e=>e.k==='w').length;toast(nw?`your log · kept · ${plural(nw,'word')} carried over`:'your log · kept')}

/* ---------- the tools panel ---------- */
function opts(list,cur,fn,lab){return h('div',{class:'opts',role:'group','aria-label':lab||''},list.map(([v,n])=>{const b=h('button',{type:'button','aria-pressed':String(cur===v)},n);b.addEventListener('click',()=>fn(v));return b}))}
function setPref(k,v,how){prefs[k]=v;savePrefs();if(how&1){PX.items.clear();glyphs.clear()}colCache.clear();applyLook();changed(CH.LOG|CH.TAGS|CH.ACT);renderTools();if(how&2)drawWheel()}
function applyLook(){const st=document.documentElement.style,app=$('#app');{const M=motion();st.setProperty('--gd',M.dur+'ms');st.setProperty('--gdc',M.close+'ms');st.setProperty('--ge',M.ease);st.setProperty('--gec',M.easeC);st.setProperty('--gwait',Math.max(60,M.wait)+'ms')}st.setProperty('--lfs',prefs.lfs+'px');st.setProperty('--mw',prefs.width+'ch');st.setProperty('--tw',(prefs.tw||272)+'px');
  app.dataset.depth=prefs.depth==='flat'?'flat':'tilt';app.dataset.type=prefs.type==='clean'?'clean':'pixel';layoutMode();const ar=$('details[data-sec="arrive"]');if(ar)ar.hidden=!prefs.arrive||prefs.type==='clean'}
function layoutMode(){const app=$('#app'),inl=inlineMode(),was=app.dataset.inline==='1';app.dataset.inline=inl?'1':'';const ch=$('#chips');
  /* in the flowing layouts the writing line sits inside the text, so what new words take moves to the foot of the page, off the words */
  const host=inl?(proseOn()?'logw':'livew'):'compose';if(ch.parentElement.id!==host){if(host==='livew')$('#livew').prepend(ch);else $('#'+host).append(ch);ch.style.left='';if(S)chipsUI()}
  if(inl!==was){V.scrollEnd=true;changed(CH.LOG|CH.ACT)}}
$('#livew').addEventListener('click',e=>{if(!e.target.closest('button'))focusIn()});
/* ---------- the tools panel, in the idiom of the tag cards: framed tiles that show what they do, and pixel meters for amounts ---------- */
const TSV=(b,w=40,hh=24)=>`<svg width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${b}</svg>`;
function fillIn(el,...xs){el.replaceChildren(...xs.filter(x=>x!=null&&x!==false));if(el.querySelector('.roll'))rollSync()}
/* ---------- the rows that belong to one layout roll down like a window blind when it is chosen and roll up when it is left.
   The motion is the fall of Realms of Etymon's pendulum (weight 3.2, air 0.6) without its rebound: down when opening, up when closing,
   never back the other way, at four times Etymon's pace ---------- */
const ROLL={};
function rollGrp(k,...rows){return h('div',{class:'roll','data-k':k},h('div',{class:'rin'},...rows.filter(x=>x!=null&&x!==false)))}
const rollWant=k=>k==='prose'?!!(prefs.prose&&!prefs.editor):k==='lines'?!prefs.prose&&!prefs.editor:false;
function rollDraw(k){const el=document.querySelector(`#t-page .roll[data-k="${k}"]`),R=ROLL[k];if(!el||!R)return;const H=el.firstChild.scrollHeight;
  el.style.height=R.p>=1&&!R.raf?'':(R.p*H).toFixed(1)+'px';el.classList.toggle('moving',!!R.raf);el.style.setProperty('--rv',Math.min(1,Math.abs(R.v)/2).toFixed(2));
  const shut=R.p<=0&&!R.raf;el.inert=shut;el.hidden=shut}
function rollSync(){for(const k of ['prose','lines']){const want=rollWant(k)?1:0;let R=ROLL[k];
  if(!R){R=ROLL[k]={p:want,v:0,raf:0,to:want}}
  if(R.to!==want){R.to=want;if(matchMedia('(prefers-reduced-motion: reduce)').matches){if(R.raf)cancelAnimationFrame(R.raf);R.raf=0;R.p=want;R.v=0}
    else{R.v=want?1.8:-1.8;if(!R.raf)rollRun(k)}}
  rollDraw(k)}}
function rollRun(k){const R=ROLL[k],g=3.2,air=.6,K=4;let last=performance.now();
  const step=now=>{const s=Math.min(.033,(now-last)/1000)*K;last=now;
    /* weight pulls toward the side it is going to: falling open, or falling shut */
    const q=R.to?R.p:1-R.p,acc=g*Math.sin(Math.PI*Math.max(q,.04))*(R.to?1:-1);
    R.v=(R.v+acc*s)*Math.exp(-air*s);let np=R.p+R.v*s;
    const end=R.to?1:0;
    if(R.to?np>=1:np<=0){R.p=end;R.v=0;R.raf=0;rollDraw(k);return}
    R.p=np;R.raf=requestAnimationFrame(step);rollDraw(k)};
  R.raf=requestAnimationFrame(step)}
/* help on hover is one thing everywhere: it lives in data-tip and comes up in the shared tip (see tipDeleg) */
function tipOn(b,txt){if(txt)b.dataset.tip=txt;return b}
const tvFill=(tv,vis)=>{if(typeof vis==='string')tv.innerHTML=vis;else if(vis)tv.append(vis);return tv};
/* choices: small framed tiles that show what they do, named on hover; chips carry their own name, drawn in their own style.
   o.off: clicking the lit one again sets this. o.preview(v|null): while the pointer is on a choice, the log shows it */
function tiles(lab,list,cur,fn,o){o=o&&typeof o==='object'?o:{};const row=h('div',{class:'tiles'+(o.chips?' tchips':''),role:'group','aria-label':lab||''},list.map(([v,name,vis,tip])=>{
  const b=h('button',{type:'button',class:'tile','aria-pressed':String(cur===v),'aria-label':name});b.append(tvFill(h('span',{class:'tv'}),vis));
  const t=cur===v&&o.offTip?o.offTip:tip;tipOn(b,o.chips?t:(t?name+'\n\n'+t:name));b.addEventListener('click',()=>{tipHide();if(o.preview)o.preview(null);fn(cur===v&&'off' in o?o.off:v)});
  if(o.preview){b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')o.preview(v)});b.addEventListener('pointerleave',()=>o.preview(null))}return b}));
  return o.chips?h('div',{class:'grp'},lab?h('span',{class:'gl'},lab):null,row):h('div',{class:'fr'},h('span',{class:'ml'},lab),row)}
function doTile(name,vis,fn,cls,tip){const b=h('button',{type:'button',class:'tile do'+(cls?' '+cls:''),'aria-label':name});b.append(tvFill(h('span',{class:'tv'}),vis));tipOn(b,tip?name+'\n\n'+tip:name);b.addEventListener('click',fn);return b}
/* a pixel meter: a row of cells, filled up to the value; drag across it, or use the arrow keys. Its tip says what it sets */
function rngRow(lab,min,max,step,v,fmt,fn,tip){const span=max-min||1,n=Math.max(2,Math.min(12,Math.round(span/step)+1)),snap=x=>clamp(Math.round((x-min)/step)*step+min,min,max);
  const cells=h('span',{class:'mc',style:`--n:${n}`},Array.from({length:n},()=>h('i'))),vb=h('b',{class:'mv'}),el=h('div',{class:'mtr',role:'slider',tabindex:'0','aria-label':lab,'aria-valuemin':String(min),'aria-valuemax':String(max)},h('span',{class:'ml'},lab),cells,vb);
  if(tip)el.dataset.tip=lab+'\n\n'+tip;
  let cur=snap(v);const draw=()=>{const k=Math.round((cur-min)/span*(n-1));[...cells.children].forEach((c,i)=>{c.className=i<k?'f':i===k?'f hd':''});vb.textContent=fmt(cur);el.setAttribute('aria-valuenow',String(cur));el.setAttribute('aria-valuetext',fmt(cur))};
  const set=x=>{const nv=snap(x);if(nv!==cur){cur=nv;draw();fn(cur,false)}};const at=e=>{const r=cells.getBoundingClientRect();return min+clamp((e.clientX-r.left)/r.width,0,1)*span};
  let drag=false;cells.addEventListener('pointerdown',e=>{drag=true;cells.setPointerCapture(e.pointerId);set(at(e));e.preventDefault()});cells.addEventListener('pointermove',e=>{if(drag)set(at(e))});
  const end=()=>{if(drag){drag=false;fn(cur,true)}};cells.addEventListener('pointerup',end);cells.addEventListener('pointercancel',end);
  const ks=Math.max(step,snap(min+span/(n-1))-min);el.addEventListener('keydown',e=>{const m={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(m){e.preventDefault();set(cur+m*ks)}else if(e.key==='Home'){e.preventDefault();set(min)}else if(e.key==='End'){e.preventDefault();set(max)}});
  el.addEventListener('keyup',e=>{if(/Arrow|Home|End/.test(e.key))fn(cur,true)});draw();return el}
const pxAa=(rows=7)=>{const g=raster('Aa',pxFont(),rows),cv=h('canvas',{width:String(g.w),height:String(g.h),style:`width:${g.w*2}px;height:${g.h*2}px;image-rendering:pixelated`}),x=cv.getContext('2d');x.fillStyle=pal().ink;for(let i=0;i<g.cells.length;i+=2)x.fillRect(g.cells[i],g.cells[i+1],1,1);return cv};
const dots=(pts,big)=>pts.map(([a,r],i)=>{const x=20+Math.cos(a)*9,y=12+Math.sin(a)*9,sz=i===0&&big?4:3;return`<rect x="${(x-sz/2).toFixed(1)}" y="${(y-sz/2).toFixed(1)}" width="${sz}" height="${sz}" fill="currentColor" stroke="none"/>`}).join('');
/* trying a look on the log itself: while the pointer is on a highlight, the log's marks take it; on a selected style, the held words
   (or, with none held, a few words in view) take it */
const PVW={t:0};
function previewMark(v){clearTimeout(PVW.t);PVW.t=setTimeout(()=>{if((V.pvMark||null)===(v||null))return;V.pvMark=v||null;renderLog()},v?70:40)}
function previewSel(v){clearTimeout(PVW.t);if(!v){V.pvHl=null;V.pvSel=null;selDraw();return}PVW.t=setTimeout(()=>{V.pvHl=v;
  if(!heldNow().length&&$('#sel').hidden){const L=$('#log').getBoundingClientRect(),mid=(L.top+L.bottom)/2;let best=null,bd=1e9;for(const b of $$('#logc .blk')){const r=b.getBoundingClientRect();if(r.bottom<L.top||r.top>L.bottom)continue;const d=Math.abs((r.top+r.bottom)/2-mid);if(d<bd){bd=d;best=b}}
    V.pvSel=best?[...best.querySelectorAll('.w[data-w]')].slice(0,5).map(e=>e.dataset.w):null}selDraw()},60)}
function renderTools(){
  const mode=(k,lab,list)=>tiles(lab,list,prefs[k],v=>{prefs[k]=v;savePrefs();PX.items.clear();glyphs.clear();applyLook();renderTools();pxGo();if(!touch)focusIn()});
  const fsel=h('select',{class:'tsel','aria-label':'pixel type'},h('option',{value:''},'style default'),PX_FONTS.map(f=>h('option',{value:f.n,selected:prefs.pxFont===f.n?true:null},f.n.toLowerCase())));fsel.addEventListener('change',()=>{const v=fsel.value||null;loadFont(v||pxFont().n).then(()=>{setPref('pxFont',v,1);title(RING[TI.i])})});
  const prose=proseOn();
  fillIn($('#t-page'),
    tiles('layout',[['lines','lines',TSV('<path d="M7 6h17M7 12h11M7 18h15"/><path d="M31 6h2M31 12h2M31 18h2" stroke-width="2"/>'),'each Enter sets a line in the log, with its time and the pauses between'],['prose','prose',TSV('<path d="M13 5.5h20M7 10h26M7 14.5h26M7 19h15"/>'),'plain paragraphs, indented or flush; words wait on the line until Enter sets them, and time lives on the side line'],['editor','editor',TSV('<path d="M7 5.5h24M7 10h26M7 18.5h12"/><path d="M22.5 15v7" stroke="var(--acc)" stroke-width="1.8"/>'),'type as in any text editor: each word joins the text at once, Enter is only a new paragraph, and a blank line stays blank']],prefs.editor?'editor':prefs.prose?'prose':'lines',v=>setLayout(v)),
    rollGrp('prose',tiles('indent',[[true,'indent',TSV('<path d="M13 5.5h20M7 10h26M7 14.5h26M7 19h15"/>'),'each paragraph opens with a book indent'],[false,'flush',TSV('<path d="M7 4h26M7 8h18M7 16h26M7 20h14"/>'),'paragraphs start flush left, with a little space between them']],prefs.pind!==false,v=>{prefs.pind=v;savePrefs();layoutAttr();renderTools();if(!touch)focusIn()})),
    rollGrp('lines',mode('depth','depth',[['tilt','tilted',TSV('<path d="M9 19 15 5h21l-6 14z"/><path d="M15 10h13M13.5 14h11" stroke-width="1.2"/>'),'the page you write on leans back into the log'],['flat','flat',TSV('<path d="M5 5h30v14H5z"/><path d="M9 10h16M9 14h12" stroke-width="1.2"/>'),'the page lies flat; with clean type it becomes the log’s own next line']]),
    mode('type','type',[['pixel','pixel',pxAa(),'words set in pixel type as you write'],['clean','clean',h('span',{class:'tvt'},'Aa'),'plain type']]),
    prefs.type==='clean'?null:mode('arrive','arrive',[[true,'on',TSV('<path d="M7 16h26"/><path d="M11 7h2v2h-2zM18 5h2v2h-2zM25 8h2v2h-2zM31 6h2v2h-2z" fill="currentColor" stroke="none"/>'),'new words land with the effect chosen under arrival'],[false,'off',TSV('<path d="M7 16h26"/>'),'new words simply appear']]),
    prefs.type==='pixel'?rngRow('pixels',1,ROWS.length,1,(prefs.size|0)+1,v=>ROWS[v-1]+' rows',(v,c)=>{if(c)setPref('size',v-1,1)},'how many rows of pixels make a letter'):null,
    prefs.type==='pixel'?tipOn(h('div',{class:'fr'},h('span',{class:'ml'},'font'),fsel),'font\n\nthe pixel typeface'):null),
    tiles('writing at',[['bottom','bottom',TSV('<path d="M7 3h26v18H7z" stroke-width="1" opacity=".35"/><path d="M11 9h14M11 13h18M11 17h10" opacity=".45"/><path d="M27 17h1.5" stroke-width="2"/>'),'the writing line sits at the foot of the window and the log rises above it'],['top','top',TSV('<path d="M7 3h26v18H7z" stroke-width="1" opacity=".35"/><path d="M11 7h18M11 11h10" opacity=".45"/><path d="M23 11h1.5" stroke-width="2"/>'),'the writing line sits near the top of the window, with open page below it, as in a text editor']],prefs.fill==='top'?'top':'bottom',v=>{prefs.fill=v;savePrefs();layoutAttr();renderTools();{const l=$('#log');l.scrollTop=l.scrollHeight}if(!touch)focusIn()}),
    tiles('new words',[[true,'the filter',TSV('<path d="M8 5h16l-6 7v6l-4 2v-8z"/><path d="M28 14h8" stroke-width="1.2"/><path d="M30 8h3v3h-3z" fill="var(--acc)" stroke="none"/>'),'new words take the tags in the filter'],[false,'set tags only',TSV('<path d="M13 11h14v9H13z"/><path d="M16 11V8a4 4 0 0 1 8 0v3"/>'),'new words take only tags set to inherit']],prefs.autoInherit!==false,v=>{prefs.autoInherit=v;savePrefs();renderTools();chipsUI()}),
    rngRow('text',14,20,1,prefs.lfs,v=>v+' px',(v,c)=>{prefs.lfs=v;applyLook();if(c){savePrefs();changed(CH.LOG)}},'the size of the log’s type'),
    rngRow('width',44,90,2,prefs.width,v=>v+' ch',(v,c)=>{prefs.width=v;applyLook();if(c){savePrefs();changed(CH.LOG)}},'how long a line runs before it wraps'),
    rngRow('grace',0,10,1,prefs.grace,v=>v+' s',(v,c)=>{prefs.grace=v;if(c)savePrefs()},'how long backspace takes a word back; after that it strikes the word instead'));
  const cards=[...FX,'each'].map(k=>{const c=FX_COL[k]||'var(--ink)',b=h('button',{class:'card',type:'button','aria-pressed':String(prefs.fx===k),style:`--fc:${c}`,'aria-label':k}),g=raster(k,pxFont(),7),cv=h('canvas',{width:String(g.w),height:String(g.h),style:`width:${g.w*2}px;height:${g.h*2}px`}),x=cv.getContext('2d');x.fillStyle=pal().ink;for(let i=0;i<g.cells.length;i+=2)x.fillRect(g.cells[i],g.cells[i+1],1,1);b.append(cv);
    if(k==='each')b.dataset.tip='each\n\na different arrival for every word';
    b.addEventListener('click',()=>{prefs.fx=k;savePrefs();renderTools();focusIn()});return b});
  $('#t-fx').replaceChildren(...cards);
  const pv=(cls,t)=>h('span',{class:'pv '+cls},t);
  const hiG=tiles('highlight',[['bookend','bookend',pv('m-bookend','bookend')],['underline','underline',pv('m-underline','underline')],['wash','wash',pv('m-wash','wash')],['ink','ink',pv('m-ink','ink')]],prefs.mark,v=>{previewMark(null);setPref('mark',v)},{chips:1,off:'none',offTip:'click again to hide every mark',preview:previewMark});
  hiG.append(rngRow('bundle',2,8,1,bundleN(),v=>String(v),(v,c)=>{prefs.bundle=v;if(c){savePrefs();changed(CH.LOG)}},'past this many tags on a word, its marks fold into one; point at the word to spread them'));
  fillIn($('#t-mark'),
    hiG,
    tiles('selected',['ember','tide','stone','drift','scan','circuit','boring'].map(k=>[k,k,pv('h-'+k,k),k==='boring'?'held words look like any others':null]),prefs.hl,v=>{previewSel(null);setPref('hl',v);selDraw()},{chips:1,preview:previewSel}),
    h('div',{class:'grp'},h('span',{class:'gl'},'tag responsiveness'),
      rngRow('wait',0,400,10,prefs.mWait??130,v=>v<40?'none':v+' ms',(v,c)=>{prefs.mWait=v;applyLook();if(c)savePrefs()},'how long the pointer rests on a made tag before it opens'),
      rngRow('pace',0,100,1,prefs.mPace??45,v=>Math.round(140*Math.pow(5,v/100))+' ms',(v,c)=>{prefs.mPace=v;applyLook();if(c)savePrefs()},'how long opening takes; closing is a little quicker'),
      rngRow('feel',0,100,1,prefs.mFeel??35,v=>v<34?'snap':v<67?'even':'glide',(v,c)=>{prefs.mFeel=v;applyLook();if(c)savePrefs()},'snap starts sharply and stops; glide eases in and drifts to rest')));
  const wv=(()=>{const v=document.createElementNS('http://www.w3.org/2000/svg','svg');v.setAttribute('class','wheel');v.id='wheel';v.setAttribute('viewBox','0 0 200 200');v.setAttribute('role','img');v.setAttribute('aria-label','Colour wheel with each tag at its position');v.dataset.tip='drag a dot to fix that tag’s colour';wheelSig='';return v})();
  fillIn($('#t-wheel'),tiles('spacing',[['split','halving',TSV('<circle cx="20" cy="12" r="9" stroke-width="1" opacity=".4"/>'+dots([[-Math.PI/2],[Math.PI/2],[0],[Math.PI],[-Math.PI/4]],true)),'each new tag takes the middle of the widest gap, so older colours never move'],['even','even',TSV('<circle cx="20" cy="12" r="9" stroke-width="1" opacity=".4"/>'+dots([0,1,2,3,4].map(i=>[i/5*Math.PI*2-Math.PI/2]))),'tags spread equally; adding one moves the rest']],prefs.wheel,v=>setPref('wheel',v,2)),
    h('div',{class:'pals',style:'margin:10px 0 2px'},Object.keys(PALS).map(k=>{const st=[0,.125,.25,.375,.5,.625,.75,.875,1].map(p=>{const was=prefs.pal;prefs.pal=k;const c=wheelCol(p);prefs.pal=was;return c});const b=h('button',{class:'pal',type:'button','aria-pressed':String(prefs.pal===k),'aria-label':k+' wheel','data-tip':k,style:`--g:conic-gradient(${st.join(',')})`});b.addEventListener('click',()=>setPref('pal',k,2));return b})),
    wv);
  drawWheel();
  fillIn($('#t-time'),
    tiles('spacing',[['even','even',TSV('<path d="M5 12h5M13 12h5M21 12h5M29 12h5" stroke-width="3"/>'),'words sit evenly'],['dilate','dilate',TSV('<path d="M4 12h5M11 12h5M23 12h5M33 12h4" stroke-width="3"/>'),'wider space before a word that was waited for']],prefs.space,v=>setPref('space',v)),
    tiles('pauses',[[true,'shown',TSV('<path d="M6 6h28M6 18h28" stroke-width="2"/><path d="M8 12h24" stroke-width="1" stroke-dasharray="2 2"/>'),'long pauses show as a dashed gap with their length'],[false,'hidden',TSV('<path d="M6 9h28M6 15h28" stroke-width="2"/>'),'pauses close up']],prefs.gaps,v=>setPref('gaps',v)));
  fillIn($('#t-snd'),tiles('sound',[[true,'on',TSV('<path d="M9 10h4l5-4v12l-5-4H9z"/><path d="M22 9.5a3.5 3.5 0 0 1 0 5M25 6.5a8 8 0 0 1 0 11"/>'),'soft sounds as words are stamped and laid'],[false,'off',TSV('<path d="M9 10h4l5-4v12l-5-4H9z"/><path d="M23 9.5l5 5M28 9.5l-5 5"/>'),'silent']],prefs.snd,v=>{setPref('snd',v);if(v)sound('enter')}),
    rngRow('volume',0,100,5,Math.round(prefs.vol*100),v=>v+'%',(v,c)=>{prefs.vol=v/100;if(AU.bus)AU.bus.gain.value=prefs.vol*prefs.vol;if(c){savePrefs();sound('space')}},'how loud the sounds are'));
  const ths=h('div',{class:'ths'},[null,...THEMES].map(t=>{const b=h('button',{class:'th',type:'button','aria-pressed':String((prefs.theme||null)===(t?t.n:null)),'aria-label':(t?t.n:'House')+' style','data-tip':t?t.n.toLowerCase():'house',style:t?`--c:${t.bg};--c2:${t.accent}`:'--c:#F7F3EB;--c2:#E0452A'});b.addEventListener('click',async()=>{prefs.theme=t?t.n:null;savePrefs();await applyTheme();colCache.clear();title(RING[TI.i]);renderTools();changed(CH.LOG|CH.TAGS|CH.ACT)});return b}));
  fillIn($('#t-style'),ths,tiles('idiom',[['game','game',TSV('<path d="M11 5h18v1h2v2h1v8h-1v2h-2v1H11v-1H9v-2H8V8h1V6h2z" shape-rendering="crispEdges"/>'),'pixel corners'],['studio','studio',TSV('<rect x="8.5" y="5.5" width="23" height="13" rx="4"/>'),'soft, rounded corners']],prefs.idiom,async v=>{prefs.idiom=v;savePrefs();await applyTheme();renderTools()}));
  const k=h('div',{},tipOn(h('p',{class:'hint keep kst',id:'t-kept-s'}),'saved in Google Drive (Voice Notes Inbox/LOG) and in this browser'),h('div',{class:'tiles'},
    doTile('text',TSV('<path d="M13 4h14v16H13z"/><path d="M16 9h8M16 12h8M16 15h5" stroke-width="1.2"/>'),()=>copyOut(exportText(),'text copied'),'','copy the log as plain text'),
    doTile('events',TSV('<path d="M16 5c-3 0-3 2-3 4s-1 3-3 3c2 0 3 1 3 3s0 4 3 4M24 5c3 0 3 2 3 4s1 3 3 3c-2 0-3 1-3 3s0 4-3 4"/>'),()=>copyOut(JSON.stringify(EV),'events copied'),'','copy every event, as JSON'),
    doTile('merge',TSV('<path d="M7 6c6 0 8 6 12 6h12M7 18c6 0 8-6 12-6"/><path d="M28 9l3 3-3 3"/>'),openMerge,'','merge events pasted from elsewhere'),
      SAMPLE?doTile('start your own',TSV('<path d="M12 4h12l4 4v12H12z"/><path d="M17 12h6M20 9v6"/>'),leaveSample,'acc','leave the sample; what you wrote in it comes with you'):doTile('the sample',TSV('<path d="M5 12c4-6 26-6 30 0-4 6-26 6-30 0z"/><circle cx="20" cy="12" r="3"/>'),()=>{if(PB.on)stopPlay();REAL=EV;enterSample()},'','look at the sample'),
      SAMPLE?null:eraTile(),SAMPLE?null:eraBack()));
  $('#t-kept').replaceChildren(k);keptUI();infoize($('#tools'));
}
/* start empty, or bring the earlier record back: both are marks in the record, so every device agrees and nothing is lost */
function eraTile(){const t=doTile('start empty',TSV('<path d="M13 4h14v16H13z"/>'),()=>{if(t.dataset.sure){emit('era',{});U.past=[];U.fut=[];undoUI();V.q='';$('#q').value='';recomputeQ();rederive();renderTools();tipHide();toast('the log starts empty · the earlier record is set aside, not erased');return}
    t.dataset.sure='1';t.classList.add('warn');t.dataset.tip='start empty?\n\nclick again to set everything so far aside. nothing is erased.';tipShow(t);setTimeout(()=>{if(t.isConnected){delete t.dataset.sure;t.classList.remove('warn');t.dataset.tip=base;tipHide()}},4000)},'','set everything so far aside, without erasing it');const base=t.dataset.tip;return t}
function eraBack(){const {id}=eraCut(EV);if(!id)return null;return doTile('bring back',TSV('<path d="M12 8h12a5 5 0 0 1 0 10h-6"/><path d="M15 5l-3 3 3 3"/>'),()=>{emit('unera',{r:id});rederive();renderTools();tipHide();toast('the earlier record is back')},'','bring back the record from before start empty')}
let wheelSig='';
function drawWheel(force){const svg=$('#wheel');if(!svg)return;const sig=[prefs.pal,prefs.wheel,pal().paper,...liveTags().map(T=>T.id+T.n+T.pos)].join('|');if(!force&&sig===wheelSig&&svg.childNodes.length)return;wheelSig=sig;const P=pal(),seg=72,R=82,parts=[];
  for(let i=0;i<seg;i++){const a0=i/seg*Math.PI*2-Math.PI/2,a1=(i+1.04)/seg*Math.PI*2-Math.PI/2;parts.push(`<path d="M${100+R*Math.cos(a0)} ${100+R*Math.sin(a0)}A${R} ${R} 0 0 1 ${100+R*Math.cos(a1)} ${100+R*Math.sin(a1)}" stroke="${wheelCol(i/seg)}" stroke-width="9" fill="none"/>`)}
  const ls=liveTags().sort((a,b)=>a.ix-b.ix);
  ls.forEach(T=>{const p=tagPos(T),a=p*Math.PI*2-Math.PI/2,x=100+R*Math.cos(a),y=100+R*Math.sin(a),ix=100+(R-24)*Math.cos(a),iy=100+(R-24)*Math.sin(a);
    parts.push(`<g data-g="${esc(T.id)}" style="cursor:grab"><line x1="${x}" y1="${y}" x2="${ix}" y2="${iy}" stroke="${P.ink3}" stroke-width=".6"/><circle cx="${x}" cy="${y}" r="${T.pos!=null?6:5}" fill="${tagCol(T)}" stroke="${P.paper}" stroke-width="2"/>${T.pos!=null?`<circle cx="${x}" cy="${y}" r="8.5" fill="none" stroke="${P.ink}" stroke-width=".8"/>`:''}<text x="${ix}" y="${iy}" text-anchor="middle" dominant-baseline="middle" font-size="8" font-family="Inter, sans-serif" fill="${P.ink2}">${esc(T.n.length>9?T.n.slice(0,8)+'…':T.n)}</text><title>${esc(T.n)}</title></g>`)});
  if(!ls.length)parts.push(`<text x="100" y="100" text-anchor="middle" font-size="9" font-family="Inter, sans-serif" fill="${P.ink3}">no tags yet</text>`);
  svg.innerHTML=parts.join('')}
{let drag=null;document.addEventListener('pointerdown',e=>{const gEl=e.target.closest&&e.target.closest('#wheel g[data-g]');if(!gEl)return;e.preventDefault();drag={g:gEl.dataset.g,svg:$('#wheel'),p:null};drag.svg.setPointerCapture?.(e.pointerId)});
  const pos=e=>{const r=drag.svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*200-100,y=(e.clientY-r.top)/r.height*200-100;return((Math.atan2(y,x)+Math.PI/2)/(Math.PI*2)+1)%1};
  document.addEventListener('pointermove',e=>{if(!drag)return;drag.p=pos(e);const T=S.T.get(drag.g);if(!T)return;const was=T.pos;T.pos=drag.p;drawWheel(true);T.pos=was});
  document.addEventListener('pointerup',()=>{if(!drag)return;const d=drag;drag=null;if(d.p!=null)setTag(d.g,{pos:Math.round(d.p*360)/360},'colour fixed · '+(S.T.get(d.g)||{}).n);drawWheel(true)})}
function copyOut(s,msg){if(!navigator.clipboard){toast('copy is not allowed here');return}navigator.clipboard.writeText(s).then(()=>toast(msg),()=>toast('copy refused'))}
function exportText(){const st=S,out=[];let day=null;for(const bid of st.bo){const B=st.B.get(bid);if(!B.ws.length)continue;const dk=dayKey(B.at);if(dk!==day){out.push('','## '+dayName(B.at),'');day=dk}
  const tagsIn=new Set();const words=B.ws.map(id=>{const w=st.W.get(id);w.g.forEach(g=>{const T=st.T.get(g);if(T&&!T.del)tagsIn.add(T.n)});if(w.x)return w.ck&&w.ck.v?'[x]':'[ ]';const t=w.cr?w.cr.t:w.t;return w.st?`~~${t}~~`:t});
  out.push(`${'  '.repeat(B.ind||0)}${hm(B.at)} — ${words.join(' ')}${tagsIn.size?'  · '+[...tagsIn].map(n=>'#'+n).join(' '):''}`)}return out.join('\n').trim()+'\n'}
function openMerge(){const pop=$('#modal'),ta=h('textarea',{class:'io','aria-label':'Events to merge',placeholder:'paste events copied from another LOG'}),b=h('button',{class:'btn sm',type:'button'},'merge');
  /* merged events are written as this device's own (ids kept, so nothing is counted twice anywhere), which puts them in Drive */
  const take=txt=>{let list;try{list=JSON.parse(txt)}catch(e){toast('that is not a list of events');return}if(!Array.isArray(list)){toast('that is not a list of events');return}if(SAMPLE)leaveSample();
    const n=mergeIn(list.map(e=>e&&typeof e==='object'?Object.assign({},e,{d:DEV}):e));const w=list.filter(e=>e&&e.k==='w').length;scheduleSave();toast(n?`${plural(n,'event')} merged · ${w.toLocaleString()} words in the copy`:'nothing new');pop.hidden=true};
  b.addEventListener('click',()=>take(ta.value));
  const cb=h('button',{class:'btn sm',type:'button'},'merge what was copied');cb.addEventListener('click',async()=>{try{take(await navigator.clipboard.readText())}catch(e){toast('reading the clipboard was refused · paste into the box instead')}});
  const x=h('button',{class:'ghost',type:'button'},'close');x.addEventListener('click',()=>pop.hidden=true);
  pop.replaceChildren(h('div',{class:'t'},'merge events'),h('p',{class:'hint'},'events already here are kept once; nothing is overwritten. merged events are saved in Drive with the rest.'),h('div',{class:'acts'},cb),ta,h('div',{class:'acts'},b,x));
  pop.hidden=false;pop.style.left=Math.max(10,(innerWidth-pop.offsetWidth)/2)+'px';pop.style.top='18vh';ta.focus()}

/* ---------- panels, buttons, start ---------- */
function panels(){const app=$('#app'),n=innerWidth<900;if(prefs.tags==null)prefs.tags=innerWidth>=900;if(prefs.tools==null)prefs.tools=innerWidth>=1240;
  let t=prefs.tags,o=prefs.tools;if(n&&t&&o)o=false;app.dataset.tags=t?'open':'closed';app.dataset.tools=o?'open':'closed';$('#tagsb').setAttribute('aria-pressed',String(t));$('#toolsb').setAttribute('aria-pressed',String(o))}
$('#tagsb').addEventListener('click',()=>{prefs.tags=!prefs.tags;if(innerWidth<900&&prefs.tags)prefs.tools=false;savePrefs();panels();changed(CH.LOG);requestAnimationFrame(activeUI)});
$('#toolsb').addEventListener('click',()=>{prefs.tools=!prefs.tools;if(innerWidth<900&&prefs.tools)prefs.tags=false;savePrefs();panels();drawWheel();changed(CH.LOG)});
$('#undo').addEventListener('click',undo);$('#redo').addEventListener('click',redo);
$$('.side details').forEach(d=>{const k=d.dataset.sec;if(prefs.sec[k]!=null)d.open=prefs.sec[k];d.addEventListener('toggle',()=>{if(d.dataset.peek)return;prefs.sec[k]=d.open;savePrefs();if(k==='wheel'&&d.open)drawWheel()})});
onChange.add(k=>{if(!S)return;if(k&CH.LOG)renderLog();if(k&(CH.TAGS|CH.LOG)){renderBld();mmGo()}if(k&CH.TAGS){renderTags();drawWheel()}if(k&(CH.ACT|CH.LOG|CH.TAGS)){chipsUI();pxGo()}mkUI()});
/* the line being written stays in sight: when the phone keyboard rises and the view shrinks, the log scrolls so the live line sits just above it */
function keepLive(){if(!inlineMode())return;const log=$('#log'),lw=$('#livew');if(!lw||!lw.offsetParent)return;const lr=log.getBoundingClientRect(),r=lw.getBoundingClientRect(),pad=Math.min(56,lr.height*.12);
  if(r.bottom>lr.bottom-pad)log.scrollTop+=r.bottom-(lr.bottom-pad);else if(r.top<lr.top+8)log.scrollTop-=lr.top+8-r.top}
if(window.visualViewport){const vv=visualViewport,app=$('#app'),f=()=>{app.style.height=vv.height+'px';app.style.top=vv.offsetTop+'px';pxGo();if(PX.focus)requestAnimationFrame(keepLive)};vv.addEventListener('resize',f);vv.addEventListener('scroll',f);f()}
/* capture: on a phone the log opens stripped down for getting words in. Plain flat text written on the log's own next line, every word a floater,
   no panels, no filter. The tile in the top bar turns it off and on; the page's own depth and type come back when it is off */
function capture(on){if(!MOBILE)return;const app=$('#app');
  if(on){if(!prefs.capPrev)prefs.capPrev={depth:prefs.depth,type:prefs.type};prefs.depth='flat';prefs.type='clean';if(V.q){V.q='';$('#q').value='';recomputeQ()}V.msel.clear()}
  else if(prefs.capPrev){prefs.depth=prefs.capPrev.depth;prefs.type=prefs.capPrev.type;prefs.capPrev=null}
  prefs.capture=!!on;savePrefs();app.dataset.capture=on?'1':'';$('#capb').setAttribute('aria-pressed',String(!!on));$('#capb').dataset.tip=on?'capture only · on\n\nplain text, every word a floater; tap to bring back tags, filter and tools':'capture only · off\n\ntap for plain text with nothing else in the way';
  PX.items.clear();glyphs.clear();applyLook();renderTools();chipsUI();changed(CH.LOG|CH.TAGS|CH.ACT);pxGo()}
$('#capb').addEventListener('click',()=>{tipHide();capture(!prefs.capture);if(!touch)focusIn()});
/* prose: plain paragraphs, flat and clean. The page's own depth and type come back when it is off */
function setLayout(v){const was=prefs.editor?'editor':prefs.prose?'prose':'lines';if(v===was)return;const flow=v!=='lines';
  /* leaving the editor: its words are already in the text, so none of them go back to the writing line */
  if(was==='editor'){ACT.ids=[];clearTimeout(ED.t);$('#livew').style.removeProperty('--nl')}
  if(flow){if(!prefs.prosePrev)prefs.prosePrev={depth:prefs.depth,type:prefs.type};prefs.depth='flat';prefs.type='clean'}
  else{proseLeave();const p=prefs.prosePrev;if(p&&!(MOBILE&&prefs.capture)){prefs.depth=p.depth;prefs.type=p.type}prefs.prosePrev=null}
  prefs.prose=v==='prose';prefs.editor=v==='editor';savePrefs();layoutAttr();layoutMode();
  if(v==='editor'){const B=S.B.get(ACT.b);if(B)ACT.ids=[...B.ws];else if(!ACT.partial){ACT.ids=[];proseResume()}}else if(flow)proseResume();
  PX.items.clear();glyphs.clear();applyLook();renderTools();chipsUI();changed(CH.LOG|CH.ACT);pxGo();if(!touch)focusIn()}
function layoutAttr(){const a=$('#app');a.dataset.fill=prefs.fill==='top'?'top':'bottom';a.dataset.pind=prefs.pind===false?'0':'1';a.dataset.prose=prefs.prose||prefs.editor?'1':'';a.dataset.editor=prefs.editor?'1':''}
/* editor: a click on the empty page puts the hand back on the text, as a click in any editor does */
$('#log').addEventListener('click',e=>{if(!editorOn()||PB.on||e.target.closest('.w,.ck,button,a,input,.el,#sel,#insp'))return;if(getSelection().isCollapsed)focusIn()});
async function init(){
  if(MOBILE){prefs.capture=true;$('#capb').hidden=true;$('#app').dataset.capture=prefs.capture?'1':'';if(prefs.capture&&(prefs.depth!=='flat'||prefs.type!=='clean')){prefs.capPrev=prefs.capPrev||{depth:prefs.depth,type:prefs.type};prefs.depth='flat';prefs.type='clean'}$('#capb').setAttribute('aria-pressed',String(!!prefs.capture))}
  panels();await applyTheme();applyLook();
  let saved=await IDB.get('ev');for(const key of['ev','tail']){const ls=store.get(key);if(Array.isArray(ls)&&ls.length){if(!Array.isArray(saved))saved=[];const have=new Set(saved.map(e=>e&&e.i));saved=saved.concat(ls.filter(e=>e&&!have.has(e.i)))}}REAL=Array.isArray(saved)?saved.filter(e=>e&&typeof e.i==='string'&&typeof e.k==='string'&&typeof e.a==='number'):[];sortEv(REAL);
  if(!REAL.length&&!prefs.seenSample)enterSample();else{EV=REAL;S=derive(EV)}
  layoutAttr();proseResume();
  const dateUI=()=>{const d=new Date(),el=$('#date');el.textContent=`${DAYS[d.getDay()].slice(0,3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0,3)}`;el.dataset.tip=dayName(d)};dateUI();setInterval(dateUI,6e4);
  title('LOG');renderTools();undoUI();keptUI();V.scrollEnd=true;changed(CH.LOG|CH.TAGS|CH.ACT);cueUI();if(!touch)focusIn();
  document.fonts.ready.then(()=>{glyphs.clear();PX.items.clear();title(RING[TI.i]);renderTools();pxGo()});
  setTimeout(connect,0);
}
init();

/* ---------- how things work: tucked behind a small mark beside each heading, shown only while pointed at ---------- */
const SECTION_NOTES={page:'how the writing surface looks',arrive:'how a new word lands',mark:'change how tagged text looks',wheel:'how tags get their colours. drag a dot on the wheel to fix one.',time:'how time shows between words',sound:'sounds while writing and playing back',style:'the look of the whole page',kept:'where the log is kept, and copies of it',
  pinned:'pinned tags stay at the top. drag a tag here, or pin it from its ···.',
  all:'select words in the log to tag them, or type a name here to make one. tap a tag to filter by it (∩), shift for any of (∪), alt or hold for not (¬). ⌘⇧ picks several. drop one tag on another to make a set: left for any of, middle to hold it inside, right for all of. esc lets everything go.',
  sets:'sets kept for you: open and done to-dos, floaters (words with no tag), struck words, and today. tap one to filter by it.',
  links:'answers, linked to what they answer. tap one to see the pair.'};
/* first-time notes: a section's note shows under its name until something in the section is used; after that it lives behind the i */
function learnt(k){return!!(prefs.learned&&prefs.learned[k])}
function learn(k){if(learnt(k))return;prefs.learned={...(prefs.learned||{}),[k]:1};savePrefs();for(const d of $$(`details[data-sec="${k}"]`)){const f=d.querySelector(':scope>p.first');if(f){/* the note fades at once, but only folds away once the hand is off, so nothing moves under the pointer mid-gesture */f.classList.add('fade');const go=()=>{if(DG.on){setTimeout(go,400);return}f.classList.add('out');setTimeout(()=>f.remove(),260)};document.addEventListener('pointerup',()=>setTimeout(go,700),{once:true})}}if(k==='write')cueUI()}
for(const side of['#tags','#tools'])$(side).addEventListener('pointerdown',e=>{const d=e.target.closest('details[data-sec]');if(!d||e.target.closest('summary'))return;learn(d.dataset.sec)},true);
function infoize(root){if(!root)return;for(const d of root.querySelectorAll(':scope details')){const sm=d.querySelector(':scope>summary');if(!sm||d.hidden)continue;
  const tucked=[...d.querySelectorAll('p.hint:not(.keep)')];tucked.forEach(p=>p.classList.add('tucked'));
  const txt=[SECTION_NOTES[d.dataset.sec]||'',...tucked.map(p=>p.textContent.trim())].filter(Boolean).join('\n\n');
  let f=d.querySelector(':scope>p.first');if(txt&&!learnt(d.dataset.sec)){if(!f){f=h('p',{class:'hint keep first'});sm.after(f)}f.textContent=txt.split('\n\n')[0]}else if(f&&!f.classList.contains('out')&&!f.classList.contains('fade'))f.remove();
  let i=sm.querySelector(':scope>.info');if(!txt){if(i)i.remove();continue}
  if(!i){i=h('span',{class:'info',tabindex:'0',role:'button','aria-label':'how this works'},'i');sm.append(i);
    i.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();tipShow(i)});i.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();tipShow(i)}})}
  i.dataset.tip=txt}}
/* one hover form for help everywhere: anything with data-tip (titles are turned into it on sight) shows in the shared tip after a short rest.
   Hovering that is part of using something (echo, opening, previews) stays in place and does not use this */
const TIPD={t:0,el:null};
document.addEventListener('pointerover',e=>{if(e.pointerType&&e.pointerType!=='mouse')return;let el=e.target.closest&&e.target.closest('[data-tip],[title]');if(el&&el.hasAttribute('title')&&!el.closest('#tip')){const t=el.getAttribute('title');el.removeAttribute('title');if(t)el.dataset.tip=t}
  if(el&&!el.dataset.tip)el=null;if(el===TIPD.el)return;clearTimeout(TIPD.t);TIPD.el=el;if(!el){tipHide();return}if(DG.on)return;const quick=el.classList.contains('info')||$('#tip.on');TIPD.t=setTimeout(()=>{if(TIPD.el===el&&el.isConnected&&!DG.on)tipShow(el)},quick?0:260)},true);
document.addEventListener('pointerout',e=>{if(!TIPD.el)return;const to=e.relatedTarget;if(to&&TIPD.el.contains(to))return;if(e.target.closest&&e.target.closest('[data-tip]')===TIPD.el){clearTimeout(TIPD.t);TIPD.el=null;tipHide()}},true);
document.addEventListener('pointerdown',()=>{clearTimeout(TIPD.t);tipHide()},true);
document.addEventListener('focusin',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');if(el&&el.matches(':focus-visible'))tipShow(el)});document.addEventListener('focusout',()=>tipHide());
function tipShow(i){let t=$('#tip');if(!t){t=h('div',{id:'tip',role:'tooltip'});document.body.append(t)}t.replaceChildren(...i.dataset.tip.split('\n\n').map(x=>h('p',{},x)));t.classList.add('on');
  const r=i.getBoundingClientRect(),w=t.offsetWidth,hh=t.offsetHeight,side=innerWidth>=900&&i.closest('#tools,#tags');let x,y;
  if(side){const sr=side.getBoundingClientRect();x=side.id==='tools'?sr.left-w-10:sr.right+10;y=clamp(r.top+r.height/2-hh/2,8,innerHeight-hh-8)}
  else{x=Math.min(innerWidth-w-8,Math.max(8,r.left-12));y=r.bottom+8;if(y+hh>innerHeight-8)y=Math.max(8,r.top-hh-8)}t.style.left=Math.round(x)+'px';t.style.top=Math.round(y)+'px'}
function tipHide(){const t=$('#tip');if(t)t.classList.remove('on')}
