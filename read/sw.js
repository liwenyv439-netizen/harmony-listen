const name='harmony-book-f24f8109c36ceb5e'
const files=['./','./reader-cfx1.js','./pdf.min.mjs','./pdf.worker.min.mjs','./book.bin','./catalog-cfx1.bin','./app.webmanifest','./icon.png']
self.oninstall=e=>e.waitUntil((async()=>{
 const dst=await caches.open(name)
 for(const file of files){
  let res=file==='./book.bin'?await caches.match(new URL(file,self.registration.scope)):null
  if(!res)res=await fetch(file,{cache:'reload'})
  if(!res.ok)throw Error(file)
  await dst.put(file,res)
 }
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('harmony-book-')&&k!==name)await caches.delete(k)
 await self.clients.claim()
})())
self.onfetch=e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return
 e.respondWith(caches.open(name).then(c=>c.match(e.request.mode==='navigate'?'./':e.request)).then(r=>r||fetch(e.request)))
}
