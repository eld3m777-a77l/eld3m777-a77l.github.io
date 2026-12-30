/* Service worker.
   - vendor/ (Firebase bundle, face-api, face models) is cached once and served from the cache, so the app opens and the camera/face match work without internet.
   - The rest of this site's own files are network-first (updates appear as soon as you are online); on a weak connection the cached copy is used after 4 s.
   - Cross-origin requests (Firebase servers, Excel libraries) are never touched. */
const V="agc-v37",SHELL=["./","index.html","app.js","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png"],
VEND=["vendor/firebase.js","vendor/face-api.js","vendor/model/tiny_face_detector_model-weights_manifest.json","vendor/model/tiny_face_detector_model.bin","vendor/model/face_landmark_68_tiny_model-weights_manifest.json","vendor/model/face_landmark_68_tiny_model.bin","vendor/model/face_recognition_model-weights_manifest.json","vendor/model/face_recognition_model.bin"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(async c=>{await c.addAll(SHELL);await Promise.all(VEND.map(u=>c.add(u).catch(()=>{})))}).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
const keep=(r,res)=>{if(res&&res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res};
const stored=r=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==="navigate"?caches.match("index.html"):undefined));
function netFirst(r){return new Promise(ok=>{let done=false;const give=x=>{if(!done){done=true;ok(x)}};
const t=setTimeout(()=>{stored(r).then(m=>{if(m)give(m)})},4000);
fetch(r).then(res=>{clearTimeout(t);keep(r,res);give(res)}).catch(()=>{clearTimeout(t);stored(r).then(m=>give(m||Response.error()))})})}
self.addEventListener("fetch",e=>{const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==location.origin)return;
if(u.pathname.indexOf("/vendor/")!==-1){e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||fetch(r).then(res=>keep(r,res))));return}
e.respondWith(netFirst(r))});

/* device notifications */
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch(x){}
e.waitUntil(self.registration.showNotification(d.title||"AGC",{body:d.body||"",icon:"icons/icon-192.png",badge:"icons/badge-96.png",tag:d.tag||undefined,dir:d.dir||"rtl",...(/^rem-/.test(d.tag||"")?{renotify:true,vibrate:[300,120,300],requireInteraction:true}:{}),data:{go:d.go||"ntf"}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const go=(e.notification.data||{}).go||"ntf";
e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{const c=l.find(x=>new URL(x.url).origin===location.origin);if(c){c.postMessage({go});return c.focus()}return self.clients.openWindow("./?go="+encodeURIComponent(go))}))});
