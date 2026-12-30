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
async function load(name,key){
 const res=await fetch(name+'.bin')
 if(!res.ok)throw Error('download')
 const b=new Uint8Array(await res.arrayBuffer())
 return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:new TextEncoder().encode(name)},key,b.subarray(12))
}
let book,library,list,tracks,chapters,page=0,ix=-1,mode=0,rev=0,tab=0,stored=false
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const fmt=p=>p>8?'第 '+(p-8)+' 页':'前页 '+p
const current=()=>tracks[ix]
const playing=()=>!audio.paused&&!audio.ended
function show(){
 const item=current()
 const tones=$('tones')
 tones.hidden=!item?.tones
 if(item?.tones){
  if(tones.dataset.group!==item.id){
   tones.dataset.group=item.id
   tones.replaceChildren(new Option('整组 / 分听',''))
   item.tones.forEach((tone,n)=>tones.add(new Option((n+1)+' · '+tone.label,String(n))))
  }
  const index=item.tones.findIndex(x=>x.src===audio.src)
  tones.value=index<0?'':String(index)
 }
 $('alt').hidden=!item?.alt
 const alternate=item?.alt&&audio.src===item.alt
 $('alt').textContent=item?.optional?(alternate?'听正体':'听括号音'):item?.groupTitle?(alternate?'听首列':'听整组'):alternate?'听降 E':'听还原 E'
 $('toggle').textContent=playing()?'Ⅱ 暂停':'▶ 播放'
 $('toggle').disabled=!item
 $('label').textContent=item?(item.draft?'机器未校 · ':'')+'例 '+item.id.replace(/-exp$/,'')+'　'+(alternate?(item.groupTitle||(item.optional?'括号音读法':'C 大调 · 还原 E')):item.title):'本页暂未配音 · 可从目录选择有声页'
 document.querySelectorAll('.zone').forEach(z=>z.classList.toggle('live',Number(z.dataset.i)===ix&&playing()))
}
function stop(){audio.pause();audio.currentTime=0;show()}
function play(){
 if(!current())return
 if(!current().src){pick(ix,true);return}
 audio.playbackRate=Number($('speed').value)
 audio.play().catch(e=>{if(e.name!=='AbortError')$('label').textContent='当前浏览器未播放，请再点谱例'})
}
let access,allTracks,request=0
const requests=new Map()
function prepare(t){
 const media=t?.draft||t?.piano
 if(!media||t.src)return Promise.resolve()
 if(!requests.has(media))requests.set(media,load(media,access).then(bytes=>{
  t.src=URL.createObjectURL(new Blob([bytes],{type:'audio/mp4'}))
 }).finally(()=>requests.delete(media)))
 return requests.get(media)
}
function pick(i,run){
 const job=++request
 const t=tracks[i]
 if(t&&!t.src){
  audio.pause();audio.removeAttribute('src');audio.load();ix=i
  $('toggle').disabled=false
  $('label').textContent=(t.draft?'正在读取机器试听 · ':'正在读取钢琴录音 · ')+t.id
  prepare(t).then(()=>{if(job===request){ix=-1;pick(i,run)}}).catch(()=>{if(job===request)$('label').textContent='此段尚未缓存，请联网后再点'})
  return
 }
 if(ix===i&&playing()){stop();return}
 if(ix!==i||t?.alt&&audio.src===t.alt||t?.tones&&audio.src!==t.src){
  audio.pause();ix=i
  if(current()){audio.src=current().src;audio.load()}else{audio.removeAttribute('src');audio.load()}
 }
 if(run){audio.currentTime=0;play()}
 show();update()
}
function update(){
 const duration=audio.duration||0,t=audio.currentTime||0
 $('time').textContent=time(t)+' / '+time(duration)
 $('seek').value=duration?t/duration*1000:0
}
audio.onloadedmetadata=audio.ontimeupdate=update
audio.onplay=audio.onpause=show
audio.onended=()=>{if(mode===1)play();else if(mode===2&&ix+1<tracks.length)move(1);else stop()}
$('tones').onchange=()=>{
 const t=current(),v=$('tones').value
 if(!t?.tones||!t.src)return
 audio.pause();audio.src=v===''?t.src:t.tones[Number(v)].src;audio.load();play();show()
}
$('alt').onclick=()=>{const t=current();if(!t?.alt)return;audio.pause();audio.src=audio.src===t.alt?t.src:t.alt;audio.load();play();show()}
$('toggle').onclick=()=>playing()?audio.pause():play()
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
 const zones=ids.map(i=>tracks[i].rect.map((v,j)=>v*(j%2?sy:sx)))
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
 const stamp=++rev;stop();page=n
 try{localStorage.setItem('harmony-folio',n)}catch{}
 $('folio').value=n;$('back').disabled=n===1;$('forward').disabled=n===book.numPages
 const c=chapters.filter(a=>a[0]<=n).at(-1)||chapters[0]
 $('chapter').textContent=c[1]+' ﹀'
 document.body.style.setProperty('--ink',colors[(Math.max(0,chapters.indexOf(c)-6))%colors.length])
 $('location').textContent='PDF '+n+' / '+book.numPages
 const ids=tracks.map((t,i)=>t.page===n?i:-1).filter(i=>i!==-1)
 $('hint').hidden=$('preview').checked||!allTracks.some(t=>t.page===n&&t.draft)
 $('zones').replaceChildren()
 pick(i??ids[0]??-1,start)
 for(const i of ids)prepare(tracks[i]).catch(()=>{})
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
 for(const [k,j] of ids.entries()){
  const t=tracks[j],b=document.createElement('button')
  b.dataset.i=j;b.className=t.draft?'zone draft':'zone';prepare(t).catch(()=>{});b.setAttribute('aria-label','例 '+t.id+' '+t.title+'，播放或停止')
  b.innerHTML='<i><svg viewBox="0 0 12 12"><path d="M2 1L11 6L2 11Z"/></svg></i>'
  b.onclick=()=>pick(j,true)
  let [x,y,w,h]=t.rect
  b.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'
  place(b,k)
  $('zones').appendChild(b)
  if(t.again){
   const aux=b.cloneNode(false)
   aux.setAttribute('aria-label','重听这一组 · '+t.id)
   aux.onclick=b.onclick
   const [u,v,w,h]=t.again
   aux.style.cssText='left:'+u+'%;top:'+v+'%;width:'+w+'%;height:'+h+'%'
   $('zones').appendChild(aux)
  }
 }
 show()
 const top=focus??(current()?current().rect[1]:0)
 const target=main.offsetTop-document.querySelector('header').offsetHeight+bitmap.offsetHeight*top/100-(window.innerHeight-150)*.32
 window.scrollTo(0,top?Math.max(0,target):0)
 main.scrollLeft=0
 sheet.cleanup();canvas.width=canvas.height=0
}
function populate(){
 const query=$('query').value.trim().toLowerCase(),box=$('items')
 box.replaceChildren();document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',Number(b.dataset.tab)===tab))
 let arr=tab===0?chapters.map(([page,title])=>({page,title})):tab===2?tracks:list.filter(x=>tab===3||x.work)
 if(query)arr=arr.filter(o=>[o.id,o.title,o.work,o.page-8].join(' ').toLowerCase().includes(query))
 const p=document.createElement('p')
 p.textContent=arr.length+' 项　'+['选择章节跳到原页','未配音的作品可定位原页，题名初识待核','点选即可在原页播放','未配音例号只定位原页'][tab]
 box.appendChild(p)
 for(const o of arr){
  const b=document.createElement('button'),v=document.createElement('small'),name=document.createElement('strong'),flag=document.createElement('em')
  const idx=tracks.findIndex(t=>t.id===(o.track||o.id))
  name.textContent=(o.id?'例 '+o.id.replace(/-exp$/,'')+'　':'')+(o.work||o.title||'')
  v.textContent=fmt(o.page);flag.textContent=idx>=0?(tracks[idx].draft?'待校 ▶':'▶'):''
  b.append(v,name,flag);b.onclick=()=>{panel.close();goto(o.page,idx>=0?idx:-1,idx>=0,o.y)}
  box.appendChild(b)
 }
}
function menu(i){tab=i;$('query').value='';populate();if(!panel.open)panel.showModal();panel.scrollTop=0}
$('query').oninput=populate;$('close').onclick=()=>panel.close();$('toc').onclick=()=>menu(1);$('chapter').onclick=()=>menu(0)
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>menu(Number(b.dataset.tab)))
$('hint').onclick=()=>menu(2)
async function boot(){
 const offline=async()=>{
  const badge=$('cached')
  if(!stored){badge.textContent='下次请重新扫码';return}
  if(!('serviceWorker' in navigator)){badge.textContent='在线阅读';return}
  try{
   const prev=navigator.serviceWorker.controller
   const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
   function changed(){
    if(prev&&navigator.serviceWorker.controller!==prev){
     badge.disabled=false;badge.textContent='新版已就绪 · 刷新';badge.onclick=()=>location.reload();return true
    }
   }
   navigator.serviceWorker.addEventListener('controllerchange',changed)
   await navigator.serviceWorker.ready
   if(!reg.scope.endsWith('/read/'))throw Error()
   const versions=await caches.keys()
   const version=versions.reverse().find(x=>x.startsWith('harmony-book-'))
   if(!version)throw Error()
   const cache=await caches.open(version)
   const saved=await cache.keys()
   const ok=['./','reader.js','pdf.min.mjs','pdf.worker.min.mjs','book.bin','library.bin','drafts.bin','icon.png','app.webmanifest'].every(x=>saved.some(req=>req.url===new URL(x,reg.scope).href))
   if(!ok)throw Error()
   const piano=await caches.open('harmony-piano-v1')
   const queue=library.tracks.filter(t=>t.piano)
   const total=queue.length
   let count=0,failed=0
   const check=async()=>{
    while(queue.length){
     const t=queue.shift()
     try{
      const path=new URL(t.piano+'.bin',reg.scope)
      const r=await piano.match(path)
      if(!r){
       const response=await fetch(path)
       if(!response.ok)throw Error()
       const bytes=await response.clone().arrayBuffer()
       if(bytes.byteLength!==t.size+28)throw Error()
       await piano.put(path,response)
      }
      if(!await piano.match(path))throw Error()
     }catch{failed++}
     count++
     if(!changed())badge.textContent='离线准备 '+count+'/'+total
    }
   }
   await Promise.all([check(),check(),check()])
   if(!changed()){
    badge.textContent=failed?'缓存未齐 · 点击重试':'原书与 CFX 已缓存'
    if(failed){badge.disabled=false;badge.onclick=()=>location.reload()}
   }
  }catch{if(badge.disabled)badge.textContent='在线阅读'}
 }
 const key=token?await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['decrypt']):await localKey().catch(()=>null)
 if(!key){$('status').textContent='请用私人二维码在此设备上首次打开原书。';return}
 $('status').textContent='正在载入原书和钢琴录音，首次请保持联网。'
 const [bytes,cat]=await Promise.all([load('book',key),load('library',key)])
 if(token)await localKey(key).then(()=>stored=true).catch(()=>{});else stored=true
 library=JSON.parse(new TextDecoder().decode(cat))
 access=key
 offline()
 let additional=[]
 try{additional=JSON.parse(new TextDecoder().decode(await load('drafts',key)))}catch{}
 $('draftNote').hidden=!additional.length
 $('saveAll').textContent='缓存 '+additional.length+' 段初识音频 · 约 '+Math.ceil(additional.reduce((n,x)=>n+x.size,0)/1e6)+' MB'
 $('saveAll').onclick=async()=>{
  const btn=$('saveAll');btn.disabled=true;let count=0,failed=0
  try{
   const cache=await caches.open('harmony-omr-preview-v1')
   for(const x of additional){
    try{
     const path=new URL(x.draft+'.bin',location.href)
     if(!await cache.match(path)){
      const r=await fetch(path)
      if(!r.ok)throw Error()
      await cache.put(path,r)
     }
    }catch{failed++}
    btn.textContent='已检查 '+(++count)+' / '+additional.length
   }
   btn.textContent=failed?'未缓存 '+failed+' 段，点击重试':'初识音频已缓存'
  }catch{btn.textContent='缓存不可用'}
  btn.disabled=false
 }
 
 book=await pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useWasm:false,disableFontFace:true}).promise
 chapters=library.chapters;list=library.list;tracks=library.tracks
 tracks.forEach(t=>{for(const x of t.tones||[]){x.src=URL.createObjectURL(new Blob([from64(x.sound)],{type:'audio/mp4'}));delete x.sound}if(t.sound)t.src=URL.createObjectURL(new Blob([from64(t.sound)],{type:'audio/mp4'}));delete t.sound;if(t.alternate){t.alt=URL.createObjectURL(new Blob([from64(t.alternate)],{type:'audio/mp4'}));delete t.alternate}})
 allTracks=tracks.concat(additional).sort((a,b)=>a.page-b.page||a.rect[1]-b.rect[1])
 try{$('preview').checked=localStorage.getItem('show-drafts')==='on'}catch{}
 function apply(){tracks=$('preview').checked?allTracks:library.tracks}
 apply()
 $('preview').onchange=()=>{
  try{localStorage.setItem('show-drafts',$('preview').checked?'on':'off')}catch{}
  stop();apply();ix=-1;goto(page);populate()
 }
 for(let i=1;i<=book.numPages;i++)$('folio').add(new Option(fmt(i),i))
 $('state').hidden=true;document.querySelectorAll('header,main,footer').forEach(el=>el.hidden=false)
 let n=69;try{n=Number(localStorage.getItem('harmony-folio'))||69}catch{}
 await goto(n,n===69?tracks.findIndex(t=>t.id==='11-147'):null)
 if(!stored)$('cached').textContent='下次请重新扫码'
}
boot().catch(e=>{$('state').hidden=false;$('status').textContent=e.name==='OperationError'?'无法解密，请使用完整的私人二维码。':'未能打开原书，请联网后用原二维码重试。'})
