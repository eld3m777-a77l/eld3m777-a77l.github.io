/* Backup and restore - the admin only. Loaded from Settings when needed.
   The data goes straight from Firestore to a file on this device; nothing is sent anywhere else.
   File: "AGCBAK01" + salt(16) + parts. A part = length(4) + iv(12) + AES-256-GCM(flag(1) + JSON, gzipped when the browser can).
   The part's number and whether it is the last one are authenticated, so a cut, reordered or edited file is refused. */
export const PHOTOS=["proofs","eimg","shots","rlimg"];
/* order matters in a restore: what other records depend on comes first */
export const COLS=[["companies","الشركات"],["workers","العمال"],["wface","بصمات وجوه العمال"],["wpic","صور العمال"],["employees","الموظفون"],["faces","بصمات وجوه الموظفين"],["devices","الأجهزة المربوطة"],["logins","أسماء الدخول"],["ros","قوائم شيتات الشهور"],["att","الحضور"],["tpl","ملفات الشيت المرفوعة"],["wsal","رواتب العمال"],["pay","كشوف الرواتب"],["pos","أوامر الشراء"],["pof","ملفات أوامر الشراء"],["adv","السلف"],["invs","الفواتير المحفوظة"],["invf","صور الفواتير"],["lockm","الشهور المقفلة"],["hist","سجل التعديلات"],["eatt","حضور الموظفين"],["eloc","مواقع بصمة الموظفين"],["rlate","العمل المتأخر"],["custody","العهدة"],["housing","السكن"],["hcust","عهدة السكن"],["msgs","الرسائل"],["meets","الاجتماعات"],["busy","مواعيد الاجتماعات"],["acc","الإنجازات"],["issues","البلاغات"],["resets","طلبات كلمة المرور"],["pad","مفكرة الأدمن"],["proofs","صور بصمات العمال"],["eimg","صور بصمات الموظفين"],["shots","صور المناديب"],["rlimg","صور العمل المتأخر"]];
/* never overwritten, only put back when missing: an old copy could lock somebody out of his account */
const ONLYNEW=new Set(["logins","resets",...PHOTOS]);
const MAGIC="AGCBAK01",ITER=600000,E=new TextEncoder(),D=new TextDecoder(),sleep=t=>new Promise(r=>setTimeout(r,t));
export function api(project,token){const root="projects/"+project+"/databases/(default)/documents",base="https://firestore.googleapis.com/v1/"+root;let fresh=false;
async function call(path,o={},n=0){let r;try{r=await fetch(base+path,{method:o.body?"POST":"GET",headers:{Authorization:"Bearer "+await token(fresh),...(o.body?{"Content-Type":"application/json"}:{})},body:o.body?JSON.stringify(o.body):undefined,cache:"no-store"})}catch(e){if(n<3){await sleep(1000*2**n);return call(path,o,n+1)}throw Object.assign(new Error("net"),{code:"net"})}
if(r.ok)return r.json();if(r.status===401&&!n){fresh=true;try{return await call(path,o,3)}finally{fresh=false}}
let m="";try{const j=await r.json(),x=Array.isArray(j)?j[0]:j;m=(x.error&&x.error.status)||""}catch(e){}
if((r.status>=500||(r.status===429&&!/EXHAUSTED/.test(m)))&&n<3){await sleep(1000*2**n);return call(path,o,n+1)}
throw Object.assign(new Error(m||String(r.status)),{code:r.status===403?"denied":r.status===429?"quota":String(r.status)})}
return{root,
async list(c,each,ids){let t="";do{const j=await call("/"+c+"?pageSize="+(ids?300:PHOTOS.includes(c)||c==="tpl"||c==="pof"?20:200)+(ids?"&mask.fieldPaths=__name__":"")+(t?"&pageToken="+encodeURIComponent(t):""));if(j.documents)await each(j.documents.map(d=>({i:d.name.slice(d.name.lastIndexOf("/")+1),f:d.fields||{},u:d.updateTime})));t=j.nextPageToken||""}while(t)},
async count(c){const j=await call(":runAggregationQuery",{body:{structuredAggregationQuery:{aggregations:[{alias:"n",count:{}}],structuredQuery:{from:[{collectionId:c}]}}}});return+j[0].result.aggregateFields.n.integerValue},
commit:w=>call(":commit",{body:{writes:w}})}}
const key=async(pw,salt)=>crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITER},await crypto.subtle.importKey("raw",E.encode(pw.normalize("NFC")),"PBKDF2",false,["deriveKey"]),{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
const pipe=async(b,s)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
const aad=(n,last)=>{const a=new Uint8Array(5);new DataView(a.buffer).setUint32(0,n);a[4]=last?1:0;return a};
async function seal(k,o,n,last){let b=E.encode(JSON.stringify(o)),z=0;if(typeof CompressionStream==="function")try{b=await pipe(b,new CompressionStream("gzip"));z=1}catch(e){}
const p=new Uint8Array(b.length+1);p[0]=z;p.set(b,1);const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(n,last)},k,p)),o2=new Uint8Array(16+c.length);new DataView(o2.buffer).setUint32(0,c.length);o2.set(iv,4);o2.set(c,16);return o2}
/* one backup file. say(text) shows the progress */
export async function make(A,project,pw,photos,say){const salt=crypto.getRandomValues(new Uint8Array(16)),k=await key(pw,salt),out=[E.encode(MAGIC),salt],N={},skip=[];let n=0,tot=0;
const add=async(o,last)=>out.push(new Blob([await seal(k,o,n++,last)]));
await add({v:1,project,at:Date.now(),photos:!!photos});
for(const[c,name]of COLS){if(!photos&&PHOTOS.includes(c))continue;let buf=[],sz=0;N[c]=0;const out1=async()=>{if(buf.length)await add({c,d:buf});buf=[];sz=0};
try{await A.list(c,async L=>{for(const d of L){const x={i:d.i,f:d.f};buf.push(x);sz+=JSON.stringify(x).length;N[c]++;tot++;if(sz>4e6)await out1()}say(name+": "+N[c]+" · المجموع "+tot)});await out1()}
catch(e){if(e.code!=="denied")throw e;delete N[c];skip.push(c)}}
await add({end:1,N,skip},true);return{blob:new Blob(out,{type:"application/octet-stream"}),N,skip,tot}}
/* reads a file part by part; each(o) gets every part. Throws "pw" for a wrong password, "file" for a damaged file */
export async function read(file,pw,each){const get=async(a,b)=>new Uint8Array(await file.slice(a,b).arrayBuffer()),bad=c=>Object.assign(new Error(c),{code:c});
const h=await get(0,24);if(h.length<24||D.decode(h.slice(0,8))!==MAGIC)throw bad("file");const k=await key(pw,h.slice(8,24));let at=24,n=0,end=false;
while(at<file.size){const q=await get(at,at+16);if(q.length<16)throw bad("file");const len=new DataView(q.buffer).getUint32(0),last=at+16+len===file.size;if(at+16+len>file.size)throw bad("file");
let p;try{p=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:q.slice(4,16),additionalData:aad(n,last)},k,await get(at+16,at+16+len)))}catch(e){throw bad(n?"file":"pw")}
let o;try{o=JSON.parse(D.decode(p[0]?await pipe(p.slice(1),new DecompressionStream("gzip")):p.slice(1)))}catch(e){throw bad("file")}
if(last!==!!o.end)throw bad("file");end=last;await each(o);at+=16+len;n++}
if(!end)throw bad("file")}
/* same content whatever the order of the fields */
const canon=v=>Array.isArray(v)?"["+v.map(canon)+"]":v&&typeof v==="object"?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canon(v[k]))+"}":JSON.stringify(v);
/* compares the file with what is in the app now, and writes nothing. -> {at, C:[{c,name,miss:[],diff:[],n}]} */
export async function plan(A,project,file,pw,say){
/* the whole file is checked first */
let head=null,N=null;await read(file,pw,o=>{if(!head){head=o;if(o.v!==1||o.project!==project)throw Object.assign(new Error("project"),{code:"project"})}if(o.end)N=o.N});
const C=[];let cur=null,now=null;const names=Object.fromEntries(COLS);
await read(file,pw,async o=>{if(!o.c||!names[o.c])return;if(!cur||cur.c!==o.c){cur={c:o.c,name:names[o.c],miss:[],diff:[],n:0};C.push(cur);now=new Map();const ids=ONLYNEW.has(o.c);say("مقارنة "+cur.name);try{await A.list(o.c,L=>{for(const d of L)now.set(d.i,ids?1:{f:canon(d.f),u:d.u})},ids)}catch(e){if(e.code!=="denied")throw e;cur.denied=true}}
for(const d of o.d){if(typeof d.i!=="string"||!d.i||d.i.includes("/")||d.i==="."||d.i==="..")continue;cur.n++;if(cur.denied)continue;const x=now.get(d.i);if(!x)cur.miss.push(d);else if(x!==1&&x.f!==canon(d.f))cur.diff.push({...d,u:x.u})}});
return{at:head.at,photos:head.photos,N,C}}
/* writes what was chosen. A record that changed after the comparison is left alone */
export async function restore(A,todo,say){const R={ok:0,skip:0,denied:[]};let all=0;for(const t of todo)all+=t.d.length;
for(const t of todo){const W=t.d.map(d=>({update:{name:A.root+"/"+t.c+"/"+d.i,fields:d.f},currentDocument:d.u?{updateTime:d.u}:{exists:false}}));let no=false;
const go=async L=>{if(!L.length||no)return;try{await A.commit(L);R.ok+=L.length;say(R.ok+" من "+all)}catch(e){if(!["denied","409","400","404"].includes(e.code))throw e;
if(L.length===1){if(e.code==="denied"){no=true;R.denied.push(t.name)}else R.skip++;return}
if(e.code==="denied"){await go(L.slice(0,1));return go(L.slice(1))}const h=L.length>>1;await go(L.slice(0,h));await go(L.slice(h))}};
let b=[],s=0;for(const w of W){const z=JSON.stringify(w).length;if(b.length&&(b.length>=100||s+z>4e6)){await go(b);b=[];s=0}b.push(w);s+=z}await go(b)}
return R}
