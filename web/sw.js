const V='crewvault-test-66';
const NAME='Test build 66';
const FILES=['./',"./app.css","./cv-icon-180.png","./family.webmanifest","./friends.js","./app.js","./glance.js","./share.js","./cv-icon-maskable-512.png","./cv-icon-512.png","./routes.css","./report.js","./index.html","./docs.js","./profile.js","./festive.css","./build.json","./routes-data.js","./account.js","./contract.js","./crewconnect.js","./festive.js","./engine.js","./logbook.js","./fdtl.js","./lib/pdf.min.js","./lib/firebase/NOTICE.txt","./lib/firebase/firebase-app-compat.js","./lib/firebase/firebase-auth-compat.js","./lib/qrcode.js","./lib/pdf.worker.min.js","./roster.js","./fixedblock.js","./routes.js","./move.js","./family.html","./manifest.webmanifest","./annexure.js","./cv-icon-192.png"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))));});
self.addEventListener('message',e=>{const d=e.data||{};
  if(d.type==='version'&&e.ports[0])e.ports[0].postMessage(66);
  if(d.type==='name'&&e.ports[0])e.ports[0].postMessage(NAME);
  if(d.type==='update')self.skipWaiting();
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('crewvault-test')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||/\.apk$/i.test(new URL(r.url).pathname))return; // the Android test app downloads as itself
  if(r.url.includes('/lib/')){e.respondWith(caches.match(r).then(h=>h||fetch(r)));return;}
  const key=r.mode==='navigate'?'./index.html':r;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(key,c));}return res;}).catch(()=>caches.match(key,{ignoreSearch:true})));
});
