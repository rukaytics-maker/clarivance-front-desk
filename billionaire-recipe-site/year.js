// Vision board, 2027 plan and wins. Items live in one private database collection,
// with a copy in this browser so the page also works before (or without) the database.
{
const $=i=>document.getElementById(i),KEY='recipe2027x';
const h=(t,p={},...k)=>{const e=document.createElement(t);for(const x in p){if(x==='on')for(const y in p.on)e.addEventListener(y,p.on[y]);else if(x in e&&x!=='list')e[x]=p[x];else e.setAttribute(x,p[x])}e.append(...k.filter(x=>x!=null&&x!==false));return e};
let X={uid:null,items:{},dirty:[]},col=null,assets=null,downloads=null,ready=false,cloud=null;
try{X={...X,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(X));return true}catch{return false}};
const all=k=>Object.entries(X.items).filter(([,v])=>v.kind===k).map(([id,v])=>({id,...v})).sort((a,b)=>a.o-b.o);
const newId=()=>'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
let hold=0;
const say=(t,calm)=>{if(calm&&Date.now()<hold)return;if(!calm){hold=Date.now()+7000;setTimeout(status,7100)}$('saved').textContent=t};
const busy=new Set(),timers={};
async function push(id){
  if(!ready||busy.has(id)||!X.dirty.includes(id))return;
  busy.add(id);let sent=X.items[id],bad=false;
  try{
    if(sent?.src&&!assets)return;
    if(sent?.src){const b=await toBlob(sent.src),r=await assets.upload(b),now=X.items[id];if(!now){await assets.delete(r.id).catch(()=>{});}else{const{src,...rest}=now;sent=X.items[id]={...rest,img:r.id}}}
    const cur=X.items[id];sent=cur;
    if(cur)await col.doc(id).set(cur);else await col.doc(id).delete();
    if(X.items[id]===sent)X.dirty=X.dirty.filter(x=>x!==id);
    keep();status();
  }catch(e){bad=true;say(e.code==='quota_exceeded'||e.code==='quota_or_state'?'Your storage is full. Remove a few photos, then try again.':'Not saved to your account yet. It is safe on this device and will try again.')}
  finally{busy.delete(id);if(X.dirty.includes(id)&&!(sent?.src&&!assets))timers[id]=setTimeout(()=>push(id),bad?15000:300)}
}
function put(id,v,quiet){
  if(v)X.items[id]=v;else delete X.items[id];
  if(!X.dirty.includes(id))X.dirty.push(id);
  if(!keep())say('This device is out of space for new photos.');else status();
  clearTimeout(timers[id]);timers[id]=setTimeout(()=>push(id),600);
  if(!quiet)render();
}
const edit=(id,p,quiet)=>put(id,{...X.items[id],...p},quiet);
function status(){say(cloud===true?(X.dirty.length?'Saving':'Saved privately to your account'):cloud===false?'Saved on this device only':'Saved on this device',true)}
const toBlob=async s=>{const[a,b]=s.split(','),n=atob(b),u=new Uint8Array(n.length);for(let i=0;i<n.length;i++)u[i]=n.charCodeAt(i);return new Blob([u],{type:/data:([^;]+)/.exec(a)[1]})};
const pic=v=>v.img&&/^[\w-]+$/.test(v.img)?'/_blob/'+v.img:/^data:image\/(jpeg|png|webp);/.test(v.src||'')?v.src:'';

/* Board */
const IDEAS=['A home I love','Debt free','My business fully booked','Travel somewhere new','Strong and healthy','More time with family','Giving generously','Peace of mind'];
let sel=null,ask=null,wait=false;
function board(){
  const L=all('board');$('empty').hidden=!!L.length;$('boardacts').hidden=!L.length;
  $('ideas').replaceChildren(...IDEAS.filter(t=>!L.some(v=>v.text===t)).map(t=>h('button',{className:'btn',textContent:t,on:{click:()=>addWords(t)}})));
  $('pins').replaceChildren(...L.map((v,i)=>{
    const src=pic(v),open=sel===v.id;
    const c=h('li',{className:(v.kind2==='photo'?'photo':'words w'+(v.c||0))+(open?' open':'')},
      h('button',{className:'face',ariaLabel:'Edit '+(v.text||'photo'),ariaExpanded:String(open),on:{click:()=>{sel=open?null:v.id;ask=null;render()}}},
        v.kind2==='photo'?h('img',{src,alt:v.text||'Vision board photo',loading:'lazy'}):null,v.text||v.kind2!=='photo'?h('span',{textContent:v.text||'Your words'}):null));
    if(open)c.append(h('div',{className:'tools'},
      h('input',{id:'cap-'+v.id,value:v.text||'',maxLength:120,ariaLabel:'Words on this card',placeholder:'Add words',on:{input:e=>{wait=true;edit(v.id,{text:e.target.value},true)}}}),
      h('button',{className:'btn',textContent:'Earlier',disabled:!i,on:{click:()=>swap(v,L[i-1])}}),
      h('button',{className:'btn',textContent:'Later',disabled:i===L.length-1,on:{click:()=>swap(v,L[i+1])}}),
      h('button',{className:'btn',textContent:ask===v.id?'Yes, remove':'Remove',on:{click:()=>{if(ask!==v.id){ask=v.id;return render()}if(v.img)assets?.delete(v.img).catch(()=>{});sel=ask=null;put(v.id,null)}}})));
    return c}));
}
function swap(a,b){edit(a.id,{o:b.o},true);edit(b.id,{o:a.o})}
function addWords(t){t=t.trim();if(!t)return;put(newId(),{kind:'board',kind2:'words',text:t,c:all('board').length%3,o:Date.now()})}
async function addPhotos(files){
  let bad=0,k=0;for(const f of files){try{
    const u=URL.createObjectURL(f),im=new Image();im.src=u;await im.decode();
    const s=Math.min(1,900/Math.max(im.naturalWidth,im.naturalHeight)),c=h('canvas',{width:Math.max(1,Math.round(im.naturalWidth*s)),height:Math.max(1,Math.round(im.naturalHeight*s))});
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
    put(newId(),{kind:'board',kind2:'photo',text:'',src:c.toDataURL('image/jpeg',.8),o:Date.now()+k++})}catch{bad++}}
  if(bad)say(bad===1?'One photo could not be opened. Try a JPG or a screenshot of it.':bad+' photos could not be opened. Try JPGs or screenshots.');
}

/* Full-screen show: the board drifts past while the affirmations play */
let show=0,at=0;
function frame(){const L=all('board');if(!L.length)return;const v=L[at++%L.length],s=v.kind2==='photo'&&pic(v);$('simg').hidden=!s;if(s)$('simg').src=s;$('sbig').textContent=s?'':v.text;$('scap').textContent=s?v.text:''}
$('play2').onclick=()=>{at=0;frame();$('show').hidden=false;$('show').focus();clearInterval(show);show=setInterval(()=>{frame()},7000);window.recipe.start()};
$('show').onclick=()=>{$('show').hidden=true;clearInterval(show);window.recipe.stop();$('play2').focus()};
addEventListener('recipe-line',e=>{$('sline').textContent=e.detail});

/* Phone wallpaper */
$('wall').onclick=async()=>{
  const b=$('wall');b.disabled=true;
  try{
    const L=all('board').slice(0,12),W=1080,H=2340,top=420,bot=200,g=18,c=h('canvas',{width:W,height:H}),x=c.getContext('2d');
    await document.fonts.ready;x.fillStyle='#2e1650';x.fillRect(0,0,W,H);
    const cols=L.length<3?1:2,rows=Math.ceil(L.length/cols),ch=(H-top-bot-g*(rows-1))/rows,word=(X.items.year?.word||'').trim();
    x.textAlign='center';x.textBaseline='middle';
    if(word){x.fillStyle='#ffffff';x.font='72px "Instrument Serif",Georgia,serif';x.fillText(word,W/2,340,W-120)}
    for(let i=0;i<L.length;i++){
      const v=L[i],lone=cols===2&&i===L.length-1&&L.length%2,cw=lone||cols===1?W-80:(W-80-g)/2,px=40+(lone?0:i%cols)*(cw+g),py=top+Math.floor(i/cols)*(ch+g);
      x.save();x.beginPath();x.rect(px,py,cw,ch);x.clip();
      const s=v.kind2==='photo'&&pic(v);
      if(s){const im=new Image();im.src=s;await im.decode();const k=Math.max(cw/im.naturalWidth,ch/im.naturalHeight),w=im.naturalWidth*k,q=im.naturalHeight*k;x.drawImage(im,px+(cw-w)/2,py+(ch-q)/2,w,q);if(v.text){x.fillStyle='rgba(46,22,80,.8)';x.fillRect(px,py+ch-74,cw,74);x.fillStyle='#ffffff';x.font='32px "Instrument Serif",Georgia,serif';x.fillText(v.text,px+cw/2,py+ch-36,cw-40)}}
      else{x.fillStyle=['#4b2289','#7434c9','#e4d2fb'][v.c||0];x.fillRect(px,py,cw,ch);x.fillStyle=v.c===2?'#2e1650':'#ffffff';x.font='50px "Instrument Serif",Georgia,serif';const ls=[];let l='';for(const w of v.text.split(/\s+/)){if(l&&x.measureText(l+' '+w).width>cw-60){ls.push(l);l=w}else l=l?l+' '+w:w}ls.push(l);ls.forEach((t,j)=>x.fillText(t,px+cw/2,py+ch/2+(j-(ls.length-1)/2)*60,cw-40))}
      x.restore();
    }
    const blob=await new Promise(r=>c.toBlob(r,'image/png')),name='my-2027-vision-board.png';
    if(downloads)await downloads.save({filename:name,data:blob});
    else{const a=h('a',{href:URL.createObjectURL(blob),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}
    say('Your wallpaper is ready.');
  }catch{say('The wallpaper was not saved. Please try again.')}
  b.disabled=false;
};

/* 2027 plan */
const WORDS=['Overflow','Courage','Focus','Harvest','Peace','Discipline','Joy','Bold'];
const field=(id,doc,k)=>{$(id).oninput=e=>put(doc,{kind:doc,...X.items[doc],[k]:e.target.value},true)};
field('word','year','word');field('leave','year','leave');field('bring','year','bring');field('ltext','letter','text');field('lopen','letter','open');
$('wordideas').append(...WORDS.map(w=>h('button',{className:'btn',textContent:w,on:{click:()=>put('year',{kind:'year',...X.items.year,word:w})}})));
const set=(id,v)=>{if(document.activeElement!==$(id))$(id).value=v??''};
const long=d=>{const[y,m,k]=d.split('-').map(Number);return new Date(y,m-1,k).toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'})};
const nowDay=()=>{const d=new Date();return[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
let early=false;
function plan(){
  const y=X.items.year||{};set('word',y.word);set('leave',y.leave);set('bring',y.bring);
  const G=all('goal');
  $('goals').replaceChildren(...G.map(v=>h('li',{className:v.done?'done':''},
    h('label',{className:'tick'},h('input',{type:'checkbox',id:'g-'+v.id,checked:!!v.done,on:{change:e=>edit(v.id,{done:e.target.checked})}}),h('span',{},v.text)),
    h('input',{id:'s-'+v.id,value:v.step||'',maxLength:200,ariaLabel:'Next small step for '+v.text,placeholder:'My next small step',on:{input:e=>edit(v.id,{step:e.target.value},true)}}),
    gone(v))));
  const s=X.items.save||{},t=(s.log||[]).reduce((a,b)=>a+b.n,0),f=n=>(s.cur||'$')+n.toLocaleString(undefined,{maximumFractionDigits:2});
  set('sname',s.name);set('scur',s.cur||'$');set('sgoal',s.goal);
  const p=s.goal>0?Math.max(0,Math.min(100,t/s.goal*100)):0;
  $('stotal').textContent=s.goal>0?`${f(t)} of ${f(s.goal)}`:f(t);$('sbar').style.width=p+'%';$('undo').hidden=!s.log?.length;
  const D=all('do');$('count').textContent=D.length?`${D.filter(v=>v.done).length} done, ${D.length} of 27 written`:'Big or tiny. Fill the list as ideas come.';
  $('dos').replaceChildren(...D.map(v=>h('li',{className:v.done?'done':''},h('label',{className:'tick'},h('input',{type:'checkbox',id:'d-'+v.id,checked:!!v.done,on:{change:e=>edit(v.id,{done:e.target.checked})}}),h('span',{},v.text)),gone(v))));
  $('doform').hidden=D.length>=27;
  const l=X.items.letter||{},due=l.open&&nowDay()>=l.open;set('ltext',l.text);set('lopen',l.open||'2027-12-31');
  $('sealed').hidden=!l.sealed;$('lform').hidden=!!l.sealed;
  if(l.sealed){$('ldate').textContent=due?'Your letter is ready to open.':'Sealed until '+long(l.open)+'.';$('unseal').textContent=due?'Open my letter':early?'Yes, open it early':'Open early'}
}
const gone=v=>h('button',{className:'x',ariaLabel:(ask===v.id?'Confirm: remove ':'Remove ')+v.text,textContent:ask===v.id?'Sure?':'Remove',on:{click:()=>{if(ask===v.id){ask=null;put(v.id,null)}else{ask=v.id;render()}}}});
const form=(id,inp,fn)=>{$(id).onsubmit=e=>{e.preventDefault();const t=$(inp).value.trim();if(!t)return;$(inp).value='';fn(t);$(inp).focus()}};
form('wform','wtext',addWords);
form('gform','gtext',t=>put(newId(),{kind:'goal',text:t,o:Date.now()}));
form('doform','dtext',t=>put(newId(),{kind:'do',text:t,o:Date.now()}));
form('winform','wintext',t=>put(newId(),{kind:'win',text:t,at:nowDay(),o:Date.now()}));
const sv=p=>put('save',{kind:'save',...X.items.save,...p});
$('sname').onchange=e=>sv({name:e.target.value});$('scur').onchange=e=>sv({cur:e.target.value.trim()||'$'});$('sgoal').onchange=e=>sv({goal:Math.max(0,+e.target.value||0)});
form('sform','sadd',t=>{const n=+t;if(n)sv({log:[...(X.items.save?.log||[]),{n,d:nowDay()}]})});
$('undo').onclick=()=>sv({log:(X.items.save?.log||[]).slice(0,-1)});
$('seal').onclick=()=>{if(!$('ltext').value.trim()){$('lmsg').textContent='Write a few words first.';return}$('lmsg').textContent='';early=false;put('letter',{kind:'letter',text:$('ltext').value,open:$('lopen').value||'2027-12-31',sealed:true})};
$('unseal').onclick=()=>{const l=X.items.letter;if(nowDay()<l.open&&!early){early=true;return plan()}early=false;put('letter',{...l,sealed:false})};

/* Wins */
function wins(){
  const W=all('win').reverse();$('winempty').hidden=!!W.length;$('pull').hidden=W.length<2;
  $('winlist').replaceChildren(...W.map(v=>h('li',{},h('span',{},h('b',{textContent:v.at?long(v.at):''}),v.text),gone(v))));
}
$('pull').onclick=()=>{const W=all('win').filter(v=>v.text!==$('pulled').textContent);$('pulled').textContent=W[Math.floor(Math.random()*W.length)]?.text||''};


function render(){
  const a=document.activeElement;
  // Never rebuild a list while someone is typing in it
  if(a?.matches?.('#pins input:not([type=checkbox]),#goals input:not([type=checkbox])')){wait=true;return}
  wait=false;
  const id=a?.id;board();plan();wins();if(id&&document.activeElement!==$(id))$(id)?.focus({preventScroll:true});
}
// The pause lets a tap on a nearby button land before the list is rebuilt
document.addEventListener('focusout',()=>{if(wait)setTimeout(()=>{if(wait){wait=false;render()}},450)});

$('files').onchange=e=>{addPhotos([...e.target.files]);e.target.value=''};

/* Nights share the same store */
window.recipe.onsave=d=>put('night',{kind:'night',...d},true);
const night=()=>{const v=X.items.night;if(v)window.recipe.load({done:v.done||{},notes:v.notes||{},days:v.days||[]})};
render();status();
// Keep half-typed entries when a new version reloads the page
const DR=['wtext','gtext','dtext','wintext','sadd'];
window.claude?.hot?.snapshot?.(()=>Object.fromEntries(DR.map(i=>[i,$(i).value])));
window.claude?.hot?.ready?.(d=>{for(const i of DR)if(d?.[i]&&!$(i).value)$(i).value=d[i]});
(async()=>{
  const use=n=>window.claude?.use?window.claude.use(n).catch(()=>null):null;
  use('downloads')?.then(d=>{downloads=d;if(!d)$('wall').hidden=true});
  const[db,user,as]=await Promise.all([use('db'),use('user'),use('assets')]);assets=as;
  const uid=await user?.id?.();
  if(!db||!uid){cloud=false;status();return}
  if(X.uid&&X.uid!==uid){X={uid,items:{},dirty:[]};render()}X.uid=uid;
  if(!as)$('photobtn').hidden=true;
  col=db.collection('data/users/'+uid);
  const late=setTimeout(()=>{if(!ready)say('Your account is slow to answer. New entries are safe on this device.')},10000);
  col.onSnapshot(s=>{
    if(s.metadata.fromCache)return;
    clearTimeout(late);const first=!ready,m={};
    for(const d of s.docs)m[d.id]=d.data();
    // The first visit after the update brings in nights saved by the earlier version
    if(first&&!m.night&&!X.items.night){const o=window.recipe.data();if(Object.keys(o.done).length||Object.keys(o.notes).length||o.days.length){X.items.night={kind:'night',...o};X.dirty.push('night')}}
    for(const id of X.dirty){if(X.items[id])m[id]=X.items[id];else delete m[id]}
    X.items=m;ready=cloud=true;keep();status();night();render();
    if(first)dispatchEvent(new Event('recipe-loaded'));
    if(first)[...X.dirty].forEach(push);
  },()=>{clearTimeout(late);ready=false;cloud=false;status()});
})();
}
