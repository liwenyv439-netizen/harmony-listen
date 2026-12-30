const name='harmony-book-6fb0222ce3acb553'
const files=['./','./reader-cfx1.js?v=r4','./pdf.min.mjs','./pdf.worker.min.mjs','./pages-r4.bin','./index-r4.json','./app.webmanifest','./icon.png']
self.oninstall=e=>e.waitUntil((async()=>{
 const dst=await caches.open(name)
 for(const file of files){
  let res=file==='./pages-r4.bin'?await caches.match(new URL(file,self.registration.scope)):null
  if(!res)res=await fetch(file,{cache:'no-store'})
  if(!res.ok)throw Error(file)
  if(file==='./'&&!(await res.clone().text()).includes('reader-cfx1.js?v=r4'))throw Error('Incomplete release')
  if(file.includes('.js?')&&!(await res.clone().text()).includes("const release='R4'"))throw Error('Incomplete script')
  await dst.put(file,res)
 }
 await self.skipWaiting()
})())
self.onactivate=e=>e.waitUntil((async()=>{
 const outdated=(await caches.keys()).some(k=>k.startsWith('harmony-book-')&&k!==name)
 const open=outdated?await self.clients.matchAll({type:'window'}):[]
 await self.clients.claim()
 // Only upgrade already controlled reader tabs. Never pass fragments, private keys or parameters to the network.
 for(const win of open){
  const u=new URL(win.url)
  if(u.origin+u.pathname!==self.registration.scope||u.search||u.hash)continue
  win.navigate(self.registration.scope).catch(()=>{})
 }
 for(const k of await caches.keys())if(k.startsWith('harmony-book-')&&k!==name)await caches.delete(k)
})())
self.onfetch=e=>{
 const u=new URL(e.request.url)
 if(e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return
 e.respondWith(caches.open(name).then(c=>c.match(e.request.mode==='navigate'?'./':e.request)).then(r=>r||fetch(e.request)))
}
