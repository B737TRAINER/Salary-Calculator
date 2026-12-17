const V='crewvault-test-104';
const NAME='Test build 104';
const FILES=['./',"./app.css","./stmt-icon.png","./cv-icon-180.png","./faq.html","./fatigue.js","./cv-logo.png","./weather.js","./family.webmanifest","./friends.js","./app.js","./flightcalc.js","./glance.js","./cvsync.js","./share.js","./cv-icon-maskable-512.png","./cv-icon-512.png","./now.js","./routes.css","./report.js","./index.html","./notam.js","./docs.js","./profile.js","./swap.js","./festive.css","./build.json","./brief.js","./routes-data.js","./sky.js","./account.js","./contract.js","./crewconnect.js","./cv2.css","./festive.js","./engine.js","./dash.js","./logbook.js","./fdtl.js","./lib/pdf.min.js","./lib/firebase/NOTICE.txt","./lib/firebase/firebase-app-compat.js","./lib/firebase/firebase-auth-compat.js","./lib/qrcode.js","./lib/pdf.worker.min.js","./roster.js","./fixedblock.js","./routes.js","./move.js","./family.html","./manifest.webmanifest","./faq/u7.jpg","./faq/f7-family.jpg","./faq/f5-link.jpg","./faq/u2.jpg","./faq/u8.jpg","./faq/f6-friends.jpg","./faq/f3-name.jpg","./faq/d1-empty.jpg","./faq/r5-roster.jpg","./faq/l1-empty.jpg","./faq/h1-bd.jpg","./faq/rs2.jpg","./faq/f2-famsection.jpg","./faq/k2-read.jpg","./faq/d6-home.jpg","./faq/u1.jpg","./faq/l2-read.jpg","./faq/l4-month.jpg","./faq/k1-calc.jpg","./faq/h4-adddlg.jpg","./faq/pdf2.jpg","./faq/r3-read.jpg","./faq/hs1.jpg","./faq/d5-edit.jpg","./faq/u3.jpg","./faq/r2-sheet.jpg","./faq/u4.jpg","./faq/l3-list.jpg","./faq/h2-save.jpg","./faq/l5-edit.jpg","./faq/h5-hist.jpg","./faq/hs3.jpg","./faq/k4-edit.jpg","./faq/d4-list.jpg","./faq/f4-who.jpg","./faq/l6-prior.jpg","./faq/pdf3.jpg","./faq/a1-card.jpg","./faq/r4-list.jpg","./faq/h6-saved.jpg","./faq/u6.jpg","./faq/rs3.jpg","./faq/r7-detail.jpg","./faq/d2-quick.jpg","./faq/k5-pay.jpg","./faq/u5.jpg","./faq/hs2.jpg","./faq/k3-items.jpg","./faq/rs1.jpg","./faq/r1-home.jpg","./faq/l7-dl.jpg","./faq/c1-link.jpg","./faq/f1-homecard.jpg","./briefparse.js","./annexure.js","./cv-icon-192.png","./statement.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))));});
self.addEventListener('message',e=>{const d=e.data||{};
  if(d.type==='version'&&e.ports[0])e.ports[0].postMessage(104);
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
