// The film: 217 pictures. Base frames run at 24 a second; the fast moments hold three extra pictures each.
const SCENE=(()=>{
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const FAST=new Set([...Array.from({length:18},(_,i)=>44+i),...Array.from({length:14},(_,i)=>86+i)]),FIRST=[];let k=0;for(let i=0;i<=120;i++){FIRST[i]=k;k+=FAST.has(i)?4:1}
const COUNT=k,sample=f=>{const b=Math.min(120,Math.floor(f)),r=f-b;return b===120?FIRST[120]:FAST.has(b)?FIRST[b]+Math.min(4,Math.round(r*4)):FIRST[b]+Math.round(r)};
const blobs=[],maps=new Map(),busy=new Set();let want=0,drawn=-1,ctx=null,ready=()=>{},started=false;
const url=()=>'film/start.webp';
async function fetchOne(i){if(blobs[i])return;const r=await fetch(url(i));if(!r.ok)throw Error(r.status);blobs[i]=await r.blob();if(i===want)show()}
// The pictures travel in a few packs, coarse ones first, so scrolling early still moves the film
const PACKS=[[[16,67086],[32,55742],[48,34754],[64,19534],[80,10182],[96,57448],[112,61212],[128,72948],[144,86844],[160,11370],[176,57270],[192,63678],[208,52712]],[[8,71166],[24,61058],[40,52364],[56,27160],[72,8898],[88,35234],[104,61508],[120,64296],[136,85694],[152,47820],[168,21374],[184,62628],[200,53586],[216,52560]],[[4,72136],[12,69632],[20,63872],[28,58352],[36,54130],[44,39834],[52,30222],[60,23362],[68,14170],[76,7644],[84,18336],[92,54164],[100,59578],[108,62318],[116,61004],[124,68754],[132,77700],[140,89202],[148,84572],[156,22044],[164,7712],[172,53694],[180,60684],[188,63582],[196,62126],[204,52694],[212,52416]],[[2,72452],[10,70620],[18,65828],[26,59972],[34,55312],[42,50316],[50,32390],[58,25368],[66,16676],[74,7650],[82,14124],[90,49658],[98,58476],[106,62312],[114,61698],[122,68498],[130,73874],[138,90712],[146,85396],[154,30578],[162,8124],[170,34172],[178,58062],[186,62712],[194,62884],[202,52568],[210,52308]],[[6,71820],[14,68478],[22,62982],[30,57378],[38,53022],[46,37398],[54,28774],[62,22278],[70,12138],[78,7942],[86,24550],[94,57324],[102,60762],[110,61138],[118,63396],[126,70206],[134,79982],[142,87790],[150,83094],[158,17434],[166,12776],[174,56344],[182,60372],[190,63580],[198,57472],[206,52826],[214,52286]],[[1,72198],[9,70938],[17,66640],[25,60862],[33,54700],[41,51342],[49,33552],[57,26448],[65,18286],[73,8100],[81,12484],[89,42104],[97,57792],[105,62350],[113,61734],[121,65902],[129,71330],[137,88982],[145,85964],[153,37658],[161,9560],[169,27000],[177,57442],[185,63156],[193,63292],[201,52660],[209,52506]],[[3,72334],[11,70126],[19,65166],[27,58812],[35,54518],[43,44820],[51,30838],[59,24550],[67,15466],[75,7630],[83,16038],[91,53902],[99,59040],[107,62202],[115,61882],[123,69910],[131,75764],[139,90684],[147,85706],[155,25954],[163,7732],[171,43770],[179,59004],[187,63342],[195,63512],[203,52646],[211,52520]],[[5,72146],[13,69110],[21,63398],[29,57910],[37,53666],[45,38670],[53,28814],[61,22860],[69,13176],[77,7748],[85,21232],[93,55852],[101,59602],[109,61722],[117,62540],[125,69200],[133,78968],[141,88440],[149,83346],[157,19636],[165,8350],[173,55530],[181,61308],[189,63786],[197,60362],[205,52854],[213,52402]],[[7,71418],[15,67372],[23,62502],[31,56460],[39,52190],[47,35830],[55,27966],[63,21258],[71,9994],[79,8888],[87,28968],[95,56588],[103,61086],[111,61604],[119,66508],[127,72456],[135,82612],[143,87476],[151,62518],[159,14670],[167,16590],[175,56710],[183,61074],[191,64752],[199,55250],[207,52454],[215,52350]]];
async function pack(k){const r=await fetch('film/c'+k+'.bin?v=2');if(!r.ok)throw Error(r.status);const b=await r.blob();if(b.size!==PACKS[k].reduce((n,x)=>n+x[1],0))throw Error('size');let o=0;for(const[i,n]of PACKS[k]){blobs[i]=b.slice(o,o+n,'image/webp');o+=n}show()}
async function start(){
  if(started)return;started=true;const again=async f=>{try{await f()}catch{await new Promise(r=>setTimeout(r,1500));try{await f()}catch{}}};
  await again(()=>fetchOne(0));let n=0;const work=async()=>{while(n<PACKS.length){const k=n++;await again(()=>pack(k))}};await Promise.all([work(),work()]);
}
async function decode(i){
  if(maps.has(i)||busy.has(i)||!blobs[i])return;busy.add(i);
  try{maps.set(i,await createImageBitmap(blobs[i]))}catch{}busy.delete(i);
  for(const[j,m]of maps)if(maps.size>16&&Math.abs(j-want)>5){m.close();maps.delete(j)}
  if(i===want||!maps.has(want))show();
}
function show(){
  if(!ctx)return;
  let best=-1;for(const i of maps.keys())if(best<0||Math.abs(i-want)<Math.abs(best-want))best=i;
  if(best>=0&&best!==drawn&&(drawn<0||Math.abs(best-want)<Math.abs(drawn-want)||best===want)){ctx.drawImage(maps.get(best),0,0,ctx.canvas.width,ctx.canvas.height);drawn=best;ready(best)}
  if(best!==want){let i=want;for(let d=0;d<COUNT;d++){if(blobs[want-d]){i=want-d;break}if(blobs[want+d]){i=want+d;break}}decode(i)}
}
function draw(g,f){ctx=g;const w=sample(f*120),dir=Math.sign(w-want)||1;want=w;show();for(let i=1;i<4;i++)if(blobs[w+i*dir])decode(w+i*dir)}
const STAR='M0-24C2-7 5-3 20 0 5 3 2 7 0 24-2 7-5 3-20 0-5-3-2-7 0-24';
const badge=`<svg viewBox="-100 -100 200 200" role="img" aria-label="Seven nights badge"><defs><path id="arcA" d="M-67 0A67 67 0 0 1 67 0"/><path id="arcB" d="M-78 0A78 78 0 0 0 78 0"/></defs><circle r="97" fill="#ffffff"/><circle r="90" fill="#7434c9"/><circle r="90" fill="none" stroke="#d5b5ff" stroke-width="4" stroke-dasharray="7 4"/><circle r="55" fill="#2e1650" stroke="#ffffff" stroke-width="3"/><g fill="#ffffff" font-family="Instrument Serif,serif" font-size="22" letter-spacing="3" text-anchor="middle"><text><textPath href="#arcA" startOffset="50%">SEVEN NIGHTS</textPath></text><text><textPath href="#arcB" startOffset="50%">2027</textPath></text></g><path d="${STAR}" fill="#d5b5ff" transform="scale(1.75)"/></svg>`;
return{draw,start,badge,STAR,cl,ss,COUNT,state:()=>({want,drawn,loaded:blobs.filter(Boolean).length,open:maps.size})};
})();
