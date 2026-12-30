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
 $('toggle').textContent=playing()?'Ⅱ 暂停':'▶ 播放'
 $('toggle').disabled=!item
 $('label').textContent=item?'例 '+item.id+'　'+item.title:'本页暂未配音 · 可从目录选择有声页'
 document.querySelectorAll('.zone').forEach(z=>z.classList.toggle('live',Number(z.dataset.i)===ix&&playing()))
}
function stop(){audio.pause();audio.currentTime=0;show()}
function play(){
 if(!current())return
 audio.playbackRate=Number($('speed').value)
 audio.play().catch(e=>{if(e.name!=='AbortError')$('label').textContent='当前浏览器未播放，请再点谱例'})
}
function pick(i,run){
 if(ix===i&&playing()){stop();return}
 if(ix!==i){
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
 $('zones').replaceChildren()
 pick(i??ids[0]??-1,start)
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
 for(const j of ids){
  const t=tracks[j],b=document.createElement('button')
  b.dataset.i=j;b.className='zone';b.setAttribute('aria-label','例 '+t.id+' '+t.title+'，播放或停止')
  b.innerHTML='<i><svg viewBox="0 0 12 12"><path d="M2 1L11 6L2 11Z"/></svg></i>'
  b.onclick=()=>pick(j,true)
  let [x,y,w,h]=t.rect
  b.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'
  if(x*main.clientWidth/100<20)b.querySelector('i').style.cssText='left:auto;right:0;top:0;transform:translateY(-105%)'
  $('zones').appendChild(b)
 }
 show()
 const top=focus??(current()?current().rect[1]:0)
 const target=main.offsetTop-document.querySelector('header').offsetHeight+bitmap.offsetHeight*top/100-(window.innerHeight-150)*.32
 window.scrollTo(0,top?Math.max(0,target):0)
 main.scrollLeft=0
 if(n>1&&book.numPages>20&&n%8===0)sheet.cleanup()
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
  name.textContent=(o.id?'例 '+o.id+'　':'')+(o.work||o.title||'')
  v.textContent=fmt(o.page);flag.textContent=idx>=0?'▶':''
  b.append(v,name,flag);b.onclick=()=>{panel.close();goto(o.page,idx>=0?idx:-1,idx>=0,o.y)}
  box.appendChild(b)
 }
}
function menu(i){tab=i;$('query').value='';populate();if(!panel.open)panel.showModal();panel.scrollTop=0}
$('query').oninput=populate;$('close').onclick=()=>panel.close();$('toc').onclick=()=>menu(1);$('chapter').onclick=()=>menu(0)
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>menu(Number(b.dataset.tab)))
async function boot(){
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(async reg=>{
  if(!reg.scope.endsWith('/read/'))return
  const cached=await caches.match(new URL('./book.bin',location.href))
  $('cached').textContent=cached?'已缓存原书':'缓存中'
 }).catch(()=>$('cached').textContent='在线阅读')
 const key=token?await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['decrypt']):await localKey().catch(()=>null)
 if(!key){$('status').textContent='请用私人二维码在此设备上首次打开原书。';return}
 $('status').textContent='正在载入原书和钢琴录音，首次请保持联网。'
 const [bytes,cat]=await Promise.all([load('book',key),load('library',key)])
 if(token)await localKey(key).then(()=>stored=true).catch(()=>{});else stored=true
 library=JSON.parse(new TextDecoder().decode(cat))
 book=await pdfjs.getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useWasm:false,disableFontFace:true}).promise
 chapters=library.chapters;list=library.list;tracks=library.tracks
 tracks.forEach(t=>{t.src=URL.createObjectURL(new Blob([from64(t.sound)],{type:'audio/mp4'}));delete t.sound})
 for(let i=1;i<=book.numPages;i++)$('folio').add(new Option(fmt(i),i))
 $('state').hidden=true;document.querySelectorAll('header,main,footer').forEach(el=>el.hidden=false)
 let n=69;try{n=Number(localStorage.getItem('harmony-folio'))||69}catch{}
 await goto(n,n===69?tracks.findIndex(t=>t.id==='11-147'):null)
 if(!stored)$('cached').textContent='下次请重新扫码'
}
boot().catch(e=>{$('state').hidden=false;$('status').textContent=e.name==='OperationError'?'无法解密，请使用完整的私人二维码。':'未能打开原书，请联网后用原二维码重试。'})
