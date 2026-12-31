// Scroll controller: the circle opens, the film is scrubbed, the title writes itself, then the picture is struck away.
{
const $=i=>document.getElementById(i),q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)],{cl,ss}=SCENE;
const main=q('.court'),stage=q('.stage'),film=$('film'),hole=q('.hole'),mark=q('.mark'),fin=q('.fin'),menu=q('.menu'),pages=q('.pages'),g=film.getContext('2d');
const calm=matchMedia('(prefers-reduced-motion:reduce)'),up=matchMedia('(max-aspect-ratio:1/1)');
document.documentElement.classList.add('js');
q('.seal').innerHTML=SCENE.badge;q('.patch').innerHTML=SCENE.badge.replaceAll('arc','brc');
const split=(e,k=0)=>{const t=e.textContent;e.replaceChildren(...[...t].map((c,i)=>{const b=document.createElement('b');b.textContent=c===' '?'\u00a0':c;b.style.setProperty('--i',i+k);b.style.setProperty('--d',i%2?-1:1);return b}));return[...e.children]};
const L1=split(q('.m1')),L2=split(q('.m2')),LP=split(q('.pad'));
qa('.title').forEach(t=>[...t.children].forEach((s,j)=>{if(!s.classList.contains('script'))split(s,j*3)}));
qa('.copy span,.lines span').forEach(s=>{const i=document.createElement('i');i.textContent=s.textContent;i.style.setProperty('--i',[...s.parentNode.children].indexOf(s));s.replaceChildren(i)});
qa('.facts div').forEach((d,i)=>d.style.setProperty('--i',i));
const LL=qa('.lines i'),wipe=(e,p)=>{const x=-25+p*165;e.style.clipPath=p>=1?'none':`polygon(-20% -40%,${x+12}% -40%,${x}% 140%,-20% 140%)`};
let G,pos=null,vel=0,last=0,raf=0,flight=0,strike=false,drawn=-1;
function measure(){
  const w=stage.clientWidth,h=stage.clientHeight,seen=$('box').clientHeight,o=1.3*h,e=1.5*h,L=main.clientHeight-2*h-o-e,rate=120/L;
  const fit=s=>Math.min(1,w*s/(.31*h)),size=Math.min(fit(up.matches?.43:.56),seen*.33/(.31*h));
  G={w,h,seen,L,rate,intro:h*rate,out:o*rate,ex:e*rate,fit,c0:seen/2,r0:.31*h*size,ph:.92*h*size,top0:seen/2-.315*h*size,full:Math.max(h,w*9/16)};
  G.grow=Math.hypot(w,h)/2+1-G.r0;drawn=-1;
}
const target=()=>Math.min(120+G.out+G.ex,(scrollY-main.offsetTop-G.h)*G.rate);
// On upright screens the picture slides sideways to keep the ball or the player in view
const KEY=[[0,.49],[30,.5],[44,.502],[54,.5],[58,.513],[62,.58],[66,.62],[70,.545],[74,.4],[78,.385],[82,.455],[86,.5],[92,.5],[97,.555],[102,.572]];
const track=f=>{for(let i=1;i<KEY.length;i++)if(f<=KEY[i][0]){const[a,x]=KEY[i-1],[b,y]=KEY[i];return x+(y-x)*(f-a)/(b-a)}return .572};
function render(){
  const{w,h,full}=G,re=1+Math.min(0,pos)/G.intro,f=cl(pos/120),ex=cl((pos-120-G.out)/G.ex);
  if(f!==drawn&&flight<1){drawn=f;SCENE.draw(g,f)}
  const open=re>=1;stage.classList.toggle('open',open);menu.classList.toggle('shaded',open);
  let fx='';
  if(!open){
    const rad=G.r0+G.grow*re*re,pan=Math.min(1,re*Math.sqrt(G.grow/Math.max(1,G.c0-G.r0))),cy=G.c0+(h/2-G.c0)*pan*pan,top=G.top0*(1-pan*pan)**1.25,sp=Math.min(1,re*Math.sqrt(G.grow/Math.max(1,w/2-G.r0)));
    const zoom=1-((h-G.ph)*(1-pan)**2+(full-h)*(1-sp)**2)/full;
    hole.style.clipPath=`circle(${rad}px at 50% ${cy}px)`;fx=`translate(-50%,${top}px) scale(${zoom})`;
    stage.style.setProperty('--away',ss(0,.62,re));stage.style.setProperty('--relief',1-ss(0,.4,re));
    const k=full*zoom/G.ph,seal=q('.seal');mark.style.transform=`translate(-50%,-50%) translateY(${top+(G.c0-G.top0)*k-h/2}px) scale(${k})`;
    seal.style.left=Math.min(w/2+.72*rad,w-(up.matches?.11*w:.075*h))+'px';seal.style.top=cy-.72*rad+'px';
    const p=cl(re/.48);mark.style.setProperty('--dim',1-p);mark.style.visibility=p<1?'':'hidden';wipe(q('.m3'),1-cl((p-.02)/.42));
    [L1,L2].forEach((L,j)=>L.forEach((b,n)=>{const i=L.length-1-n,s=j?.1+.022*i:.12+.02*i,t=cl((p-s)/(j?.19:.16))**2;b.style.transform=t?`translateY(${j?(i%2?-100:100)*t:-105*t}%)`:''}));
  }else{
    hole.style.clipPath='';mark.style.visibility='hidden';
    const R=.31*h*G.fit(.42),z=Math.sin(cl(ex/.42)*Math.PI/2),c=ss(.2,.62,ex),k=1+(G.fit(.42)-1)*c,W=full*16/9,x0=track(f*120),slack=Math.max(0,(W-w)/2);
    fx=`translate(calc(-50% + ${(up.matches?cl((.5-x0)*W,-slack,slack):0)*(1-c)+(.5-.595)*W*k*c}px),${(h/2-.33*full*k)*c}px) scale(${k})`;
    if(ex>0){const sw=w+(2*R-w)*c,sh=h+(2*R-h)*c,ix=(w-sw)/2,iy=(h-sh)/2,tx=sw/2*c,ty=R*c,by=z*.6*h+(R-z*.6*h)*c;stage.style.clipPath=`inset(${iy}px ${ix}px round ${tx}px ${tx}px ${sw/2}px ${sw/2}px / ${ty}px ${ty}px ${by}px ${by}px)`}else stage.style.clipPath='';
    if(flight){const d=cl(flight/.22),u=cl((flight-.22)/.78),a=1-(1-u)**1.7,dip=Math.sin(d*Math.PI/2)*(1-cl(u*5)),s=.13*dip-.22*cl(u*5);stage.style.transform=`translate(${.09*w*a}px,${.035*h*Math.sin(d*Math.PI/2)*(1-u)-(h/2+1.5*R)*a}px) rotate(${50*a}deg) scale(${1+.7*s},${1-s})`}else stage.style.transform='';
    stage.style.visibility=flight>=1?'hidden':'';
  }
  if(!open){stage.style.clipPath=stage.style.transform=stage.style.visibility=''}
  film.style.transform=fx;
  const en=Math.min(1-Math.min(1,ex/.4),cl((pos-120)/(G.out*.72)));fin.style.visibility=en>0&&flight<1?'visible':'hidden';
  if(en>0){
    LP.forEach((b,i)=>{const p=cl((en-.05-.05*i)/.3);b.style.transform=`translateY(${(i%2?-100:100)*(1-p)**2}%)`});wipe(q('.pads'),cl((en-.35)/.55));
    LL.forEach((e,i)=>{const p=cl((en-.46-i*.36/(LL.length-1))/.18),t=1-(1-p)**3;e.style.transform=`translateY(${105*(1-t)}%)`;e.style.opacity=t});
    const pa=ss(.5,.66,en);q('.patch').style.cssText=`opacity:${Math.min(1,pa*2)};transform:rotate(8deg) scale(${1.35-.35*pa})`;const st=ss(.6,.85,en);q('.star').style.transform=`rotate(${-90*(1-st)}deg) scale(${st})`;
    qa('.rail').forEach(r=>[...r.children].forEach((c,i)=>{if(!i)c.style.transform=`scaleY(${ss(.1,.5,en)})`;else{const p=ss(.36+.08*(i-1),.54+.08*(i-1),en);c.style.opacity=p;c.style.scale=.6+.4*p}}));
  }
  tone(open,ex);
}
const secs=qa('.pages>section');
function tone(open,ex){let s=null;const m=menu.offsetHeight/2;for(const x of secs)if(x.getBoundingClientRect().top<=m)s=x;menu.dataset.tone=!s||(s===secs[0]&&flight<1)?(ex>.285?'ink':'film'):s.classList.contains('felt')?'felt':'paper'}
function loop(now){
  raf=0;const dt=Math.min(50,Math.max(1,now-last));last=now;const t=target(),was=pos;
  if(calm.matches||pos===null||Math.abs(t-pos)>400)pos=t;else{
    const w=pos<0?.035:.025;let d=pos-t;if(vel*-d<0)vel=0;const e=Math.exp(-w*dt),k=(vel+w*d)*dt;vel=(vel-w*k)*e;pos=t+(d+k)*e;
    if((was<0&&pos>0)||(was>0&&pos<0))pos=0;if((was<120&&pos>120)||(was>120&&pos<120))pos=120;
    if(Math.abs(pos-t)<.035||(t-was)*(t-pos)<0){pos=t;vel=0}}
  const ex=(pos-120-G.out)/G.ex;if(ex>.66)strike=true;else if(ex<.58)strike=false;
  const goal=+strike;if(flight!==goal)flight=calm.matches||ex>=1&&goal?goal:cl(flight+(goal?1:-1)*dt/560);
  render();if(pos!==t||flight!==goal)wake();
}
function wake(){if(!raf){raf=requestAnimationFrame(loop)}}
addEventListener('scroll',()=>{if(scrollY<main.clientHeight)SCENE.start();if(!raf)last=performance.now()-16;wake()},{passive:true});
let lw=0;addEventListener('resize',()=>{const k=scrollY/Math.max(1,main.clientHeight-(G?.h||0)),inside=scrollY<main.clientHeight-(G?.h||0);measure();if(inside&&lw!==innerWidth)scrollTo(0,k*(main.clientHeight-G.h));lw=innerWidth;pos=null;wake()});
// Flowers lean away from the pointer
let px=0,py=0,tx=0,ty=0,pr=0,pl=0;const lean=n=>{pr=0;const k=1-Math.exp(-.006*Math.min(50,n-pl));pl=n;px+=(tx-px)*k;py+=(ty-py)*k;stage.style.setProperty('--px',px);stage.style.setProperty('--py',py);if(Math.abs(tx-px)+Math.abs(ty-py)>.002&&!stage.classList.contains('open'))pr=requestAnimationFrame(lean)};
addEventListener('pointermove',e=>{if(e.pointerType==='touch'||calm.matches||stage.classList.contains('open'))return;tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1;if(!pr){pl=performance.now();pr=requestAnimationFrame(lean)}});
// Folded menu
const fold=$('fold'),setFold=o=>{menu.classList.toggle('unfolded',o);fold.setAttribute('aria-expanded',o);fold.textContent=o?'Close':'Menu';main.inert=pages.inert=o};
fold.onclick=()=>setFold(!menu.classList.contains('unfolded'));addEventListener('keydown',e=>{if(e.key==='Escape')setFold(false)});up.addEventListener('change',()=>setFold(false));
menu.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;e.preventDefault();setFold(false);jump(a.hash)});
function jump(h){const e=h&&h.length>1?document.getElementById(h.slice(1)):null;scrollTo(0,e?e.getBoundingClientRect().top+scrollY-(e.id==='about'?0:menu.offsetHeight/2-4):0);if(h!==location.hash)history.replaceState(null,'',h.length>1?h:'#')}
// Saved entries can arrive after the jump and push sections down: aim again unless the person has moved
let moved=false;for(const t of['wheel','touchstart','keydown','pointerdown'])addEventListener(t,()=>{moved=true},{once:true,passive:true});
addEventListener('recipe-loaded',()=>{if(!moved&&location.hash.length>1)jump(location.hash)});
addEventListener('hashchange',()=>jump(location.hash));
// Arrivals
const arr=[...qa('.pages .title'),...qa('.pages .copy'),...qa('.photo-a'),...qa('.facts'),...qa('.vine')].map(e=>{const p=document.createElement('div');p.className='wait arr';if(!e.matches('.vine'))e.replaceWith(p),p.append(e);else{p.style.cssText='position:absolute;inset:0;pointer-events:none';e.replaceWith(p);p.append(e)}return p});
const io=new IntersectionObserver(es=>es.forEach(x=>{if(x.isIntersecting)x.target.classList.remove('wait');else if(x.boundingClientRect.top>innerHeight)x.target.classList.add('wait')}),{rootMargin:'0px 0px -10%'});arr.forEach(e=>io.observe(e));
measure();lw=innerWidth;history.scrollRestoration='auto';pos=target();if(pos>120+G.out+G.ex*.66){strike=true;flight=1}render();setTimeout(()=>{if(scrollY<main.clientHeight&&location.hash.length<2)SCENE.start()},300);
document.fonts?.ready.then(()=>{if(location.hash.length>1&&scrollY<10)jump(location.hash);measure();render()});
window.stageState=()=>({pos,flight,tone:menu.dataset.tone,...G});
}
