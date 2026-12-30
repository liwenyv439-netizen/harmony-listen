import * as pdfjs from './pdf.min.mjs'
pdfjs.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
const $=id=>document.getElementById(id),main=document.querySelector('main'),audio=$('audio'),panel=$('panel')
const colors=['#577590','#427368','#717e55','#956b34','#a35d3b','#954e60','#786997','#495b85','#326b70']
const token=location.hash.slice(1)
if(token)history.replaceState(null,'',location.pathname+location.search)
const from64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
const openDB=()=>new Promise((ok,no)=>{
 const req=indexedDB.open('harmony-local-v1',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('books')
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
})
async function localKey(value){
 const db=await openDB()
 return new Promise((ok,no)=>{const tx=db.transaction('books',value?'readwrite':'readonly'),store=tx.objectStore('books')
 const req=value?store.put(value,'read'):store.get('read')
 tx.oncomplete=()=>{ok(req.result);db.close()};tx.onabort=()=>no(tx.error)})
}
const address=(name,rev)=>name+'.bin'+(rev?'?v='+rev:'')
async function load(name,key,rev){
 const res=await fetch(address(name,rev))
 if(!res.ok)throw Error('download')
 const b=new Uint8Array(await res.arrayBuffer())
 return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:new TextEncoder().encode(name)},key,b.subarray(12))
}
let book,library,list,tracks,chapters,page=0,ix=-1,mode=0,rev=0,tab=0,stored=false
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const release='R3'
document.documentElement.dataset.reader=release
function onPage(t,n){return t.boxes.some(b=>b[0]===n)}
const fmt=p=>p>8?'第 '+(p-8)+' 页':'前页 '+p
const current=()=>tracks[ix]
const playing=()=>!audio.paused&&!audio.ended
const pathFor=t=>'https://raw.githubusercontent.com/liwenyv439-netizen/harmony-listen/dry-audio/'+encodeURIComponent(t.code)+'.m4a'
const cacheName='harmony-dry-cfx1', requests=new Map(),recent=new Set()
let emptyLabel="",pageRows=[],allTracks,spots=[],serial=0,pending=-1
const statusOf=t=>t?.draft?(t.level==='复读一致'?'复读一致':'待核'):''
async function audioCache(){try{return await caches.open(cacheName)}catch{return null}}
async function verified(t){
 const url=pathFor(t),cache=await audioCache()
 let res=await cache?.match(url).catch(()=>null)
 for(let attempt=0;attempt<3;attempt++){
  try{
   const cached=!!res
   if(!res)res=await fetch(url,{referrerPolicy:'no-referrer',credentials:'omit',cache:attempt?'reload':'default',signal:AbortSignal.timeout?.(28000)})
   if(!res.ok)throw Error('download')
   const bytes=await res.arrayBuffer()
   if(bytes.byteLength!==t.size||Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')!==t.sha)throw Error('wrong file')
   if(!cached&&cache)await cache.put(url,new Response(bytes,{headers:{'Content-Type':'audio/mp4','X-CFX':t.sha}})).catch(()=>{})
   return bytes
  }catch(e){res=null;if(attempt===2)throw e}
 }
}
function getBytes(t){
 if(!requests.has(t.code))requests.set(t.code,verified(t).finally(()=>requests.delete(t.code)))
 return requests.get(t.code)
}
async function prepare(t){
 if(!t||t.src)return
 const data=await getBytes(t)
 if(!t.src)t.src=URL.createObjectURL(new Blob([data],{type:'audio/mp4'}))
 recent.add(t)
 if(recent.size>30)for(const x of recent){
  if(x===current()||x.src===audio.src||x.boxes.some(b=>b[0]===page))continue
  recent.delete(x);URL.revokeObjectURL(x.src);delete x.src
  if(recent.size<25)break
 }
}
function show(){
 const t=current(),sel=$('tones'),alt=$('alt'),same=t?tracks.filter(x=>x.base===t.base&&x.boxes.some(b=>b[0]===page)):[]
 const pair=t?same.filter(x=>x.group===t.group):[]
 const other=pair.length===2?pair.find(x=>x!==t):null
 alt.hidden=!other
 if(other){
  alt.textContent=({整组:'听整组',括号音:'听括号音',还原音:'听还原 E'})[other.kind]||({整组:'听首列',括号音:'听正体',还原音:'听降 E'})[t.kind]||'另一读法'
  alt.onclick=()=>pick(tracks.indexOf(other),true)
 }
 sel.hidden=same.length<2
 const tag=same.map(x=>x.code).join('/')
 if(sel.dataset.group!==tag){
  sel.dataset.group=tag;sel.replaceChildren()
  same.forEach((x,n)=>sel.add(new Option((n+1)+' · '+(x.kind==='主谱区'&&pair.length>2&&x.group===x.code?'整组':x.title.replace(/^例 [^ ]+ · /,'').split(' · ').slice(-2).join(' · ')),x.code)))
 }
 if(t)sel.value=t.code
 $('toggle').textContent=pending>=0?'■ 停止':playing()?'Ⅱ 暂停':'▶ 播放'
 $('toggle').disabled=!t
 $('label').textContent=t?(pending>=0?'读取中 · ':t.draft?statusOf(t)+' · ':'')+'例 '+t.id.replace(/-(exp|rev)$/,'')+'　'+t.title:emptyLabel
 for(const z of $('zones').children)z.classList.toggle('live',z.dataset.ids.split(',').includes(String(ix))&&playing())
}
function stop(){++serial;pending=-1;audio.pause();audio.currentTime=0;show()}
function play(){
 if(!current())return
 if(!audio.hasAttribute('src'))return pick(ix,true)
 audio.playbackRate=Number($('speed').value)
 audio.play().catch(e=>{if(e.name!=='AbortError')$('label').textContent='请再点一下播放'})
}
async function pick(i,run){
 if(i===ix&&run&&(playing()||pending===i)){stop();return}
 const job=++serial,t=tracks[i]
 pending=-1
 if(ix!==i){audio.pause();audio.removeAttribute('src');audio.load();ix=i}
 if(!t){show();update();return}
 if(!run){show();update();return}
 if(!t.src){
  pending=i;show()
  try{await prepare(t)}catch{if(serial===job){pending=-1;show();$('label').textContent='请检查网络，再点谱例重试'}return}
  if(serial!==job)return
  pending=-1
 }
 if(audio.src!==t.src){audio.src=t.src;audio.load()}
 audio.currentTime=0;play();show();update()
}
function update(){
 const duration=audio.duration||0,t=audio.currentTime||0
 $('time').textContent=time(t)+' / '+time(duration)
 $('seek').value=duration?t/duration*1000:0
}
audio.onloadedmetadata=audio.ontimeupdate=update
audio.onplay=audio.onpause=show
audio.onended=()=>{if(mode===1)play();else if(mode===2&&ix+1<tracks.length)move(1);else stop()}
$('tones').onchange=()=>pick(tracks.findIndex(t=>t.code===$('tones').value),true)
$('toggle').onclick=()=>pending>=0?stop():playing()?audio.pause():play()
$('mode').onclick=()=>{$('mode').textContent=['单次','循环','连播'][mode=(mode+1)%3]}
$('speed').onchange=()=>audio.playbackRate=Number($('speed').value)
$('seek').oninput=()=>{if(audio.duration)audio.currentTime=$('seek').value*audio.duration/1000}
function move(dir){
 let n=ix<0?tracks.findIndex(t=>t.page>page):ix+dir
 if(ix<0&&dir<0)n=(n<0?tracks.length:n)-1
 if(n<0)n=dir<0?tracks.length-1:0
 n%=tracks.length
 goto(tracks[n].page,n,true)
}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1)
$('back').onclick=()=>goto(page-1);$('forward').onclick=()=>goto(page+1)
$('folio').onchange=()=>goto(Number($('folio').value))
$('zoom').onclick=()=>{$('zoom').textContent=main.classList.toggle('wide')?'整页显示':'放大谱面'}
let swipe
main.addEventListener('touchstart',e=>{swipe=e.touches.length===1?e.touches[0]:null},{passive:true})
main.addEventListener('touchend',e=>{
 if(!swipe||main.classList.contains('wide')||window.visualViewport?.scale>1.01||e.touches.length)return
 let dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY
 if(Math.abs(dx)>85&&Math.abs(dx)>Math.abs(dy)*2)goto(page+(dx>0?-1:1));swipe=null
},{passive:true})
// Place each small icon on blank paper. If the margin is crowded, only outline the clickable staff.
function positionIcons(canvas,ids){
 const sample=document.createElement('canvas')
 sample.width=520;sample.height=Math.round(canvas.height*520/canvas.width)
 const ctx=sample.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(canvas,0,0,520,sample.height)
 const pix=ctx.getImageData(0,0,520,sample.height).data
 const sx=5.2,sy=sample.height/100
 const zones=ids.map(i=>spots[i].rect.map((v,j)=>v*(j%2?sy:sx)))
 const placed=[]
 return (b,k)=>{
  const [x,y,w,h]=zones[k],icon=b.querySelector('i')
  for(const size of [16,13]){
   const r=Math.ceil((size/2+1.6)*520/Math.min(340,main.clientWidth))
   const tries=[]
   for(const f of [.5,.35,.65,.2,.8]){
    tries.push([x-r-1,y+h*f],[x+w+r+1,y+h*f])
   }
   for(const f of [.92,.08,.75,.25,.5]){
    tries.push([x+w*f,y-r-1],[x+w*f,y+r+1],[x+w*f,y+h+r+1])
   }
   for(let [a,c] of tries){
    a=Math.round(a);c=Math.round(c)
    if(a<r||a+r>=520||c<r||c+r>=sample.height)continue
    if(placed.some(([m,n])=>Math.hypot(a-m,c-n)<2*r+1))continue
    if(zones.some(([u,v,W,H],j)=>j!==k&&a+r>u&&a-r<u+W&&c+r>v&&c-r<v+H))continue
    let black=0
    for(let dy=-r;dy<=r&&black<2;dy++)for(let dx=-r;dx<=r;dx++)
      if(dx*dx+dy*dy<=r*r&&pix[4*((c+dy)*520+a+dx)]<218)black++
    if(black>=2)continue
    icon.style.cssText='left:'+((a-x)/w*100)+'%;top:'+((c-y)/h*100)+'%;width:'+size+'px;height:'+size+'px;transform:translate(-50%,-50%)'
    placed.push([a,c])
    return
   }
  }
  icon.style.display='none'
 }
}

async function goto(n,i=null,start=false,focus=null){
 if(!book||n<1||n>book.numPages)return
 const stamp=++rev;stop();page=n;ix=-1;document.body.dataset.loading=String(n)
 try{localStorage.setItem('harmony-folio',n)}catch{}
 $('folio').value=n;$('back').disabled=n===1;$('forward').disabled=n===book.numPages
 const c=chapters.filter(a=>a[0]<=n).at(-1)||chapters[0]
 $('chapter').textContent=c[1]+' ﹀'
 document.body.style.setProperty('--ink',colors[(Math.max(0,chapters.indexOf(c)-6))%colors.length])
 $('location').textContent='PDF '+n+' / '+book.numPages+' · '+release
 const groups=new Map()
 tracks.forEach((t,j)=>t.boxes.forEach(([p,...rect])=>{
  if(p!==n)return
  const key=rect.join(',')
  if(!groups.has(key))groups.set(key,{rect,indices:[]})
  groups.get(key).indices.push(j)
 }))
 spots=[...groups.values()]
 const ids=spots.map((s,k)=>k)
 pageRows=tracks.filter(t=>onPage(t,n))
 const within=tracks.findIndex(t=>t.page>n&&chapters.filter(a=>a[0]<=t.page).at(-1)===c)
 const hint=$('hint')
 emptyLabel=n<=8?'前置页 · 可从章节目录进入正文':n===426?'本页为调性布局图示':n>=424&&n<=426?'本章为文字与调性布局图':n===24||n===158||n===191?'本页为文字习题与说明':'本页为文字说明'
 hint.hidden=false
 hint.textContent=pageRows.length?'本页选听 · '+pageRows.length+' 段':within>=0?'本章下一处谱例 · '+fmt(tracks[within].page):'打开章节目录'
 hint.onclick=()=>pageRows.length?menu(4):within>=0?goto(tracks[within].page):menu(0)
 $('zones').replaceChildren()
 const valid=Number.isInteger(i)&&i>=0&&tracks[i]&&onPage(tracks[i],n)
 const first=spots.slice().sort((a,b)=>a.rect[1]-b.rect[1]||a.rect[0]-b.rect[0])[0]?.indices[0]??-1
 pick(valid?i:first,!!(valid&&start))
 const pre=spots.map(z=>z.indices[0])
 async function warm(){while(pre.length&&stamp===rev){await prepare(tracks[pre.shift()]).catch(()=>{})}}
 warm();warm()
 const sheet=await book.getPage(n)
 if(stamp!==rev)return
 const width=2082
 const viewport=sheet.getViewport({scale:width/sheet.getViewport({scale:1}).width})
 const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height
 const ctx=canvas.getContext('2d',{alpha:false})
 await sheet.render({canvasContext:ctx,viewport}).promise
 if(stamp!==rev)return
 const bitmap=new Image()
 bitmap.id='pdf';bitmap.alt=fmt(n)+'原书扫描页';bitmap.style.cssText='display:block;width:100%;height:auto'
 bitmap.src=canvas.toDataURL('image/png')
 await bitmap.decode()
 if(stamp!==rev)return
 $('pdf').replaceWith(bitmap)
 const place=ids.length?positionIcons(canvas,ids):null
 for(const k of ids){
  const {rect,indices}=spots[k],j=indices[0],t=tracks[j],b=document.createElement('button')
  b.dataset.i=j;b.dataset.ids=indices.join(',');b.dataset.code=t.code
  b.className=t.draft?'zone draft':'zone';b.setAttribute('aria-label',(t.draft?statusOf(t)+' · ':'')+'例 '+t.id+' '+t.title+'，播放或停止')
  b.innerHTML='<i><svg viewBox="0 0 12 12"><path d="M2 1L11 6L2 11Z"/></svg></i>'
  b.onclick=()=>pick(indices.includes(ix)?ix:j,true)
  const [x,y,w,h]=rect
  b.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%;z-index:'+Math.max(1,Math.round(10000/(w*h)))
  place(b,k);$('zones').appendChild(b)
 }
 show()
 document.body.dataset.rendered=String(n);delete document.body.dataset.loading
 const top=focus??(current()?current().boxes.find(b=>b[0]===n)?.[2]||0:0)
 const target=main.offsetTop-document.querySelector('header').offsetHeight+bitmap.offsetHeight*top/100-(window.innerHeight-150)*.32
 window.scrollTo(0,top?Math.max(0,target):0)
 main.scrollLeft=0
 sheet.cleanup();canvas.width=canvas.height=0
}
function populate(){
 const query=$('query').value.trim().toLowerCase(),box=$('items')
 box.replaceChildren();document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',Number(b.dataset.tab)===tab))
 $('draftNote').hidden=tab!==2
 let arr=tab===4?pageRows.map(t=>({...t,page})):tab===0?chapters.map(([page,title])=>({page,title})):tab===2?($('preview').checked?tracks:library.tracks):list.filter(x=>tab===3||x.work)
 if(query){
  const pdf=query.match(/^pdf\s*(\d+)$/),print=query.match(/^(?:第|印刷)\s*(\d+)\s*页?$/)
  arr=arr.filter(o=>pdf?o.page===+pdf[1]:print?o.page===+print[1]+8:[o.id,o.base,o.code,o.title,o.work,o.page-8].join(' ').toLowerCase().includes(query.replace(/^例\s*/,'')))
 }
 const p=document.createElement('p')
 p.textContent=arr.length+' 项　'+['选择章节跳到原页','点击作品查看原页，题名待核','点选即可在原页播放','无音高的图示仅定位原页','本页选听 · '+fmt(page)+' · 点选播放，原页再点停止'][tab]
 box.appendChild(p)
 for(const o of arr){
  const b=document.createElement('button'),v=document.createElement('small'),name=document.createElement('strong'),flag=document.createElement('em')
  let idx=tab===0?-1:tracks.findIndex(t=>(o.code?t.code===o.code:t.id===(o.track||o.id))&&t.boxes.some(b=>b[0]===o.page))
  if(idx<0&&o.id)idx=tracks.findIndex(t=>t.base===o.id&&t.boxes.some(b=>b[0]===o.page))
  name.textContent=(o.id?'例 '+o.id.replace(/-(exp|rev)$/,'')+'　':'')+(o.work||o.title||'')
  b.dataset.page=o.page;b.dataset.code=tracks[idx]?.code||'';v.textContent=fmt(o.page);flag.textContent=idx>=0?(tracks[idx].draft?statusOf(tracks[idx])+' ▶':'▶'):''
  b.append(v,name,flag);b.onclick=()=>{panel.close();if(tab===4){pick(idx,true);return}goto(o.page,idx>=0?idx:null,idx>=0,tab===0?0:o.y)}
  box.appendChild(b)
 }
}
function menu(i){tab=i;$('query').value='';populate();if(!panel.open)panel.showModal();panel.scrollTop=0}
$('query').oninput=populate;$('close').onclick=()=>panel.close();$('toc').onclick=()=>menu(1);$('chapter').onclick=()=>menu(0)
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>menu(Number(b.dataset.tab)))

async function boot(){
 const key=token?await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['decrypt']):await localKey().catch(()=>null)
 if(!key){$('status').textContent='首次使用请从原有私人入口打开。';return}
 $('status').textContent='正在载入原书和钢琴录音，首次请保持联网。'
 const [bytes,cat]=await Promise.all([load('book',key),load('catalog-cfx1',key)])
 if(token)await localKey(key).then(()=>stored=true).catch(()=>{});else stored=true
 library=JSON.parse(new TextDecoder().decode(cat))
 allTracks=library.tracks
 // The end of one line and start of the next belong to a single exercise.
 const bounds={"20-282-s4":[[126,57.4,80.1,36.4,5.65],[126,5.9,86.0,30.35,5.65]],"27-396-s3":[[178,79.9,13.7,14.6,13.8],[178,8.0,29.9,31.15,12.6]],"45-668-s2":[[315,67.15,32.1,26.7,6.4],[315,8.25,39.55,26.85,6.0]],"47-714-s2":[[334,66.1,80.6,27.3,5.8],[334,7.0,86.5,24.3,4.7]],"41-617-2":[[289,46.6,60.75,27.8,12.9]]}
 for(const t of allTracks)if(bounds[t.code]){t.boxes=bounds[t.code];t.rect=t.boxes[0].slice(1)}
 if(allTracks.length!==1897||new Set(allTracks.map(t=>t.code)).size!==1897)throw Error()
 const btn=$('saveAll'),badge=$('cached'),extra=allTracks.filter(t=>t.draft),manual=allTracks.filter(t=>!t.draft)
 library.tracks=manual
 async function save(set,button,label){
  const c=await audioCache()
  if(!c){button.textContent='缓存不可用';return}
  button.disabled=true
  let n=0,failed=0
  const queue=set.slice()
  async function worker(){
   while(queue.length){
    const t=queue.shift()
    try{
     const u=pathFor(t)
     if((await c.match(u))?.headers.get('X-CFX')!==t.sha)await getBytes(t)
     if(!(await c.match(u)))throw Error()
    }catch{failed++}
    button.textContent='缓存 '+(++n)+' / '+set.length
   }
  }
  await Promise.all([worker(),worker(),worker()])
  button.textContent=failed?'未缓存 '+failed+' 段 · 重试':label+'已缓存'
  button.disabled=!failed
 }
 function enable(set,b,label){
  b.disabled=false
  b.textContent='缓存'+label+' · '+Math.ceil(set.reduce((n,t)=>n+t.size,0)/1e6)+' MB'
  b.onclick=()=>save(set,b,label)
  audioCache().then(async c=>{
   if(!c)return
   const urls=new Set((await c.keys()).map(x=>x.url))
   if(set.every(t=>urls.has(pathFor(t)))){b.textContent=label+'已缓存';b.disabled=true}
  }).catch(()=>{})
 }
 if(stored&&'serviceWorker'in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(async reg=>{
   await navigator.serviceWorker.ready
   enable(manual,badge,'人工版');enable(extra,btn,'识谱稿')
   const prev=navigator.serviceWorker.controller
   const update=()=>{if(navigator.onLine)reg.update().catch(()=>{})}
   addEventListener('pageshow',e=>{if(e.persisted)update()})
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()})
   navigator.serviceWorker.addEventListener('controllerchange',()=>{if(prev){badge.disabled=false;badge.textContent='新版已就绪 · 刷新';badge.onclick=()=>location.reload()}})
  }).catch(()=>badge.textContent='在线阅读')
 }else badge.textContent='在线阅读'
 book=await pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useWasm:false,disableFontFace:true}).promise
 chapters=library.chapters;list=library.list;tracks=allTracks
 try{$('preview').checked=localStorage.getItem('cfx-list-filter-r3')!=='off'}catch{}
 $('preview').onchange=()=>{
  try{localStorage.setItem('cfx-list-filter-r3',$('preview').checked?'on':'off')}catch{}
  populate()
 }
 for(let i=1;i<=book.numPages;i++)$('folio').add(new Option(fmt(i),i))
 $('state').hidden=true;document.querySelectorAll('header,main,footer').forEach(el=>el.hidden=false)
 let n=69;try{n=Number(localStorage.getItem('harmony-folio'))||69}catch{}
 if(!Number.isInteger(n)||n<1||n>book.numPages)n=69
 await goto(n,n===69?tracks.findIndex(t=>t.id==='11-147'):null)
 if(!stored)$('cached').textContent='下次请用私人入口'
}
boot().catch(e=>{$('state').hidden=false;$('status').textContent=e.name==='OperationError'?'无法解密，请从私人入口 PDF 重新打开。':'未能打开原书，请联网后用私人入口重试。'})
