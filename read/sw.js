const name='harmony-book-f717a16e8438744b'
const files=['./','./reader.js','./pdf.min.mjs','./pdf.worker.min.mjs','./book.bin','./library.bin','./app.webmanifest','./icon.png']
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
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
 const cache=await caches.open(name)
 return (await cache.match(e.request.mode==='navigate'?'./':e.request))||fetch(e.request)
 })())
}
