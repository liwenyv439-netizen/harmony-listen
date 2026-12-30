const prefix='listen-'+self.registration.scope+'-',name=prefix+'1274490c58f3'
self.oninstall=e=>e.waitUntil(caches.open(name).then(c=>c.addAll(['./','./icon.png','./manifest.webmanifest'])).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==name).map(k=>caches.delete(k)))).then(()=>clients.claim()))
self.onfetch=e=>{
 const u=new URL(e.request.url)
 if(u.href.startsWith(self.registration.scope+'dry/')||u.href.startsWith(self.registration.scope+'read/')||e.request.method!=='GET'||!u.href.startsWith(self.registration.scope))return
 const key=e.request.mode==='navigate'?'./':e.request
 e.respondWith(caches.open(name).then(c=>c.match(key)).then(hit=>hit||fetch(e.request)))
}
