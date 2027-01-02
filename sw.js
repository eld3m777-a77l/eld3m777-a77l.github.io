/* Service worker.
   - The app itself (index.html, app.js, backup.js ...) opens at once from this phone, always as one complete version: the files of one version are downloaded
     together and checked, and only then replace the old ones. The next version is fetched in the background while the app is in use.
   - vendor/ (Firebase bundle, face-api, face models) is kept between versions, so an update downloads only what changed.
   - Cross-origin requests (Firebase servers, Excel libraries) are never touched. */
const V="agc-v60",VC="agc-vendor",SHELL=["./","index.html","app.js","backup.js","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png"],
VEND=["vendor/firebase-10.14.1.js","vendor/face-api.js","vendor/model/tiny_face_detector_model-weights_manifest.json","vendor/model/tiny_face_detector_model.bin","vendor/model/face_landmark_68_tiny_model-weights_manifest.json","vendor/model/face_landmark_68_tiny_model.bin","vendor/model/face_recognition_model-weights_manifest.json","vendor/model/face_recognition_model.bin"];
const PATHS=new Set(SHELL.map(u=>new URL(u,self.location).pathname));
self.addEventListener("install",e=>{e.waitUntil((async()=>{const c=await caches.open(V);
await Promise.all(SHELL.map(async u=>{const r=await fetch(new Request(u,{cache:"reload"}));if(!r.ok)throw new Error(u);if(/^(\.\/|index\.html|app\.js)$/.test(u)&&!(await r.clone().text()).includes('"'+V+'"'))throw new Error("old "+u);await c.put(u,r)}));
/* what this phone already has is copied from the older version, never downloaded again. Without the Firebase bundle the app cannot open: then the old version stays */
const v=await caches.open(VC);await Promise.all(VEND.map(async u=>{if(await v.match(u))return;const o=await caches.match(new URL(u,self.location).href,{ignoreSearch:true});if(o)return v.put(u,o);await v.add(u).catch(e=>{if(/firebase/.test(u))throw e})}));
await self.skipWaiting()})())});
self.addEventListener("activate",e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==V&&k!==VC)await caches.delete(k);const v=await caches.open(VC),ok=new Set(VEND.map(u=>new URL(u,self.location).href));for(const r of await v.keys())if(/\/firebase/.test(r.url)&&!ok.has(r.url))await v.delete(r);await self.clients.claim()})())});
const net=(r,c)=>fetch(r).then(res=>{if(res&&res.ok&&c){const cp=res.clone();caches.open(c).then(x=>x.put(r,cp))}return res});
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==location.origin)return;
if(u.pathname.includes("/vendor/"))return e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||net(r,VC)));
if(r.mode==="navigate"&&PATHS.has(u.pathname))return e.respondWith(caches.open(V).then(c=>c.match("index.html")).then(m=>m||net(r)));
if(PATHS.has(u.pathname))return e.respondWith(caches.open(V).then(c=>c.match(r,{ignoreSearch:true})).then(m=>m||net(r)));
/* everything else: the network first, the kept copy when there is none */
e.respondWith(net(r,V).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||Response.error())))});

/* device notifications */
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(x){}
e.waitUntil(self.registration.showNotification(d.title||"AGC",{body:d.body||"",icon:"icons/icon-192.png",badge:"icons/badge-96.png",tag:d.tag||undefined,dir:d.dir||"rtl",...(/^rem-/.test(d.tag||"")?{renotify:true,vibrate:[300,120,300],requireInteraction:true}:{}),data:{go:d.go||"ntf"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const go=(e.notification.data||{}).go||"ntf";
e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{const c=l.find(x=>new URL(x.url).origin===location.origin);if(c){c.postMessage({go});return c.focus()}return self.clients.openWindow("./?go="+encodeURIComponent(go))}))});
