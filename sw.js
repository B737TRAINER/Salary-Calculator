const V='salary-sr-cmdr-v78'; // app version 77: keep APP_VERSION in app.js the same
const NAME='Beta v74'; // the version name pilots see: keep VERSION_NAME in app.js the same; raise it with every release
const FILES=['./','./index.html','./roster.js','./glance.js','./profile.js','./report.js','./fixedblock.js','./engine.js','./app.js','./app.css','./festive.css','./routes.css','./cv2.css','./dash.js','./vaultkb.js','./vaultai.js','./brief.js','./briefparse.js','./cv-logo.png','./festive.js','./routes-data.js','./routes.js','./fdtl.js','./logbook.js','./docs.js','./account.js','./friends.js','./swap.js','./weather.js','./notam.js','./fatigue.js','./now.js','./flightcalc.js','./statement.js','./stmt-icon.png','./lib/qrcode.js','./contract.js','./annexure.js','./welcome.js','./move.js','./crewconnect.js','./manifest.webmanifest','./manifest-move.webmanifest','./cv-icon-180.png','./cv-icon-192.png','./cv-icon-512.png','./cv-icon-maskable-512.png','./lib/pdf.min.js','./lib/pdf.worker.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))));}); // a new version waits until the pilot taps Update (or every window of the app is closed)
self.addEventListener('message',e=>{const d=e.data||{};
  if(d.type==='version'&&e.ports[0])e.ports[0].postMessage(+V.match(/v(\d+)$/)[1]);
  if(d.type==='name'&&e.ports[0])e.ports[0].postMessage(NAME);
  if(d.type==='update')self.skipWaiting();
});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('salary-sr-cmdr')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin||/\.apk$/i.test(new URL(r.url).pathname))return; // the Android test app downloads as itself
  // The PDF reader never changes at this path: use the saved copy.
  if(r.url.includes('/lib/')){e.respondWith(caches.match(r).then(h=>h||fetch(r)));return;}
  // Everything else: newest version when online, saved copy when offline.
  const key=r.mode==='navigate'?'./index.html':r;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(key,c));}return res;}).catch(()=>caches.match(key,{ignoreSearch:true})));
});
