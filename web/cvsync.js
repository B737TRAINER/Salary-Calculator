if (/(^|\.)dgca\.gov\.in$/i.test(location.hostname)) { (function(){var q=null;try{var t=typeof CVK==="string"?CVK.trim():"";if(t.indexOf("cveg1-")===0){var b=t.slice(6).replace(/-/g,"+").replace(/_/g,"/");while(b.length%4)b+="=";q=JSON.parse(decodeURIComponent(escape(atob(b))));}}catch(x){}
(function pageBar(q, idx, cred, opts){
  opts = opts || {};
  if (!/(^|\.)dgca\.gov\.in$/i.test(location.hostname) || !document.body) return;
  function send(o){ try { var c = window.cordova_iab || (window.webkit && webkit.messageHandlers && webkit.messageHandlers.cordova_iab); if (c) c.postMessage(JSON.stringify(o)); } catch(e){} }
  var unpack = function(t){ t = String(t || '').trim(); if (t.indexOf('cveg1-') !== 0) return null;
    try { var b = t.slice(6).replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '='; var v = JSON.parse(decodeURIComponent(escape(atob(b)))); return Array.isArray(v) ? v : null; } catch(x){ return null; } };
  var keep = function(){ try { localStorage.setItem('cv-egca-q', JSON.stringify(window.__cvEgQ || [])); } catch(x){} };
  if (q === 'restore'){ q = null; try { q = JSON.parse(localStorage.getItem('cv-egca-q') || 'null'); } catch(x){} window.__cvEgPaste = 1; q = q || []; }
  window.__cvEgQ = q; keep(); if (window.__cvEgI == null || window.__cvEgI >= q.length) window.__cvEgI = idx || 0;
  function vis(el){ var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; }
  function fields(){ var out = [];
    function grab(d){ try { var els = d.querySelectorAll('input,select,textarea');
      for (var i = 0; i < els.length; i++){ var e = els[i], t = (e.type || '').toLowerCase();
        if (/^(hidden|password|submit|button|reset|file|image)$/.test(t) || e.disabled || !vis(e) || e.closest('#cv-eg')) continue; out.push(e); }
      var f = d.querySelectorAll('iframe,frame'); for (var j = 0; j < f.length; j++){ try { grab(f[j].contentDocument); } catch(x){} } } catch(x){} }
    grab(document); return out; }
  // A field's label: its <label>, aria label, placeholder, title, name and id, and the text just before it.
  function label(e){ var d = e.ownerDocument, s = [];
    try { if (e.id){ var l = d.querySelector('label[for="' + e.id.replace(/"/g, '\\"') + '"]'); if (l) s.push(l.innerText); } } catch(x){}
    var pl = e.closest('label'); if (pl) s.push(pl.innerText);
    ['aria-label', 'placeholder', 'title', 'name', 'id', 'formcontrolname', 'ng-model'].forEach(function(a){ var v = e.getAttribute(a); if (v) s.push(v); });
    var lb = e.getAttribute('aria-labelledby'); if (lb) lb.split(/\s+/).forEach(function(i){ var x = d.getElementById(i); if (x) s.push(x.innerText); });
    var cell = e.closest('td,th'); if (cell && cell.previousElementSibling) s.push(cell.previousElementSibling.innerText);
    var p = e, k = 0; while (p && k < 3 && !s.join('').replace(/[^a-z]/gi, '')){ var pv = p.previousElementSibling; if (pv && pv.innerText) { s.push(pv.innerText); break; } p = p.parentElement; k++; }
    return s.join(' | ').replace(/\s+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase().slice(0, 200); }
  // eGCA's "Fill E-Log Book" form (Scheduled / Current entry), field by field as eGCA labels them. Dependent lists
  // (registration after operator) are given a few seconds to load. Never touches the Undertaking box, Verification
  // only if you saved your verifier in CrewVault, and never presses Add, Submit or Save as Draft.
  var nrm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  function own(e){ var d = e.ownerDocument, t = '';
    try { if (e.id){ var l = d.querySelector('label[for="' + e.id.replace(/"/g, '\\"') + '"]'); if (l) t = l.innerText; } } catch(x){}
    if (!t){ var pl = e.closest('label'); if (pl) t = pl.innerText; }
    if (!t){ var n = e.nextSibling; while (n && !t){ t = (n.textContent || '').trim(); n = n.nextSibling; } }
    return String(t).replace(/\s+/g, ' ').trim(); }
  function byLabel(re, not){ return fields().filter(function(e){ var t = (e.type || '').toLowerCase(); if (t === 'radio' || t === 'checkbox') return false;
    var l = label(e); return re.test(l) && !(not && not.test(l)); })[0]; }
  function mark(e){ e.style.outline = '3px solid #1f9d55'; e.style.outlineOffset = '1px'; }
  function fire(e){ var w = e.ownerDocument.defaultView || window; ['input', 'change', 'blur'].forEach(function(t){ try { e.dispatchEvent(new w.Event(t, {bubbles: true})); } catch(x){} }); }
  function type(e, v){ var w = e.ownerDocument.defaultView || window, proto = e.tagName === 'TEXTAREA' ? w.HTMLTextAreaElement.prototype : w.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, v); fire(e); mark(e); return true; }
  function tick(re){ var hit = fields().filter(function(e){ var t = (e.type || '').toLowerCase(); return (t === 'radio' || t === 'checkbox') && re.test(own(e)) && !/undertak/i.test(own(e) + label(e)); })[0];
    if (!hit) return false; if (!hit.checked) hit.click(); mark(hit.closest('label') || hit); return true; }
  async function choose(e, score){ for (var k = 0; k < 12; k++){ var best = -1, bs = 0;
      for (var i = 0; i < e.options.length; i++){ var sc = score(e.options[i].text + ' ' + e.options[i].value); if (sc > bs){ bs = sc; best = i; } }
      if (best >= 0){ e.selectedIndex = best; fire(e); mark(e); return true; } await wait(400); }
    return false; }
  async function pick(re, score, not){ for (var k = 0; k < 8; k++){ var e = byLabel(re, not); if (e && e.tagName === 'SELECT') return choose(e, score); await wait(400); } return false; }
  var has = function(v){ return function(t){ var a = nrm(t), b = nrm(v); return b && a.indexOf(b) >= 0 ? 10 + b.length : 0; }; };
  var airport = function(icao, iata){ return function(t){ var u = ' ' + String(t).toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
    return icao && u.indexOf(' ' + icao + ' ') >= 0 ? 20 : iata && u.indexOf(' ' + iata + ' ') >= 0 ? 10 : 0; }; };
  var acType = function(v){ return function(t){ var a = nrm(t), b = nrm(v); if (!b) return 0; if (a === b) return 30; if (a.indexOf(b) >= 0) return 20;
    var m = /(\d{3})(\d*)/.exec(b.replace(/^[a-z]+/, '')); if (!m || a.indexOf(m[1]) < 0) return 0; return m[2] && a.indexOf(m[1] + m[2]) >= 0 ? 15 : 5; }; };
  async function fill(){ var s = window.__cvEgQ[window.__cvEgI]; if (!s || window.__cvEgBusy) return; window.__cvEgBusy = 1; draw();
    var done = [], miss = [], lay = fields().map(function(e){ var t = (e.type || '').toLowerCase(); return (t === 'radio' || t === 'checkbox' ? t + ': ' + own(e) + ' | ' : '') + label(e); });
    var ok = function(name, r, v){ (r ? done : miss).push(r ? name : [name, v]); };
    try {
      // Entry type page: Scheduled / Non-Scheduled / General Aviation, Current entry. You press Next.
      if (tick(/^scheduled/i)){ await wait(300); tick(/^current entry/i); done.push('Entry type');
        window.__cvEgMiss = []; send({k: 'fill', done: 1, miss: 0, layout: lay.slice(0, 120)}); window.__cvEgBusy = 0; draw(); return; }
      ok('Performed on', tick(/^aircraft$/i), 'Aircraft');
      ok('Operator', s.op ? await pick(/fto|operator/, has(s.op)) : false, s.op);
      await wait(500);
      ok('Registration', s.reg ? await pick(/registration/, has(s.reg)) : false, s.reg);
      await wait(500);
      var te = byLabel(/type of aircraft/); if (te && te.tagName === 'SELECT' && te.selectedIndex > 0) done.push('Type'); else ok('Type', s.type ? await pick(/type of aircraft/, acType(s.type)) : false, s.type);
      ok('Class', tick(/^multi.?engine$/i), 'Multi-Engine'); ok('Category', tick(/^aeroplane$/i), 'Aeroplane');
      var fn = s.role === 'PIC' ? /^pic$/i : s.role === 'Co-pilot' ? /^co.?pilot$/i : s.role === 'PI(US)' ? /^p1.?us$/i : null;
      ok('Pilot function', fn ? tick(fn) : false, s.role); if (s.ins) ok('Instructor', tick(/^instructor$/i), 'Instructor');
      ok('Flight details', tick(/^commercial$/i), 'Commercial');
      ok('Take off airport', await pick(/take ?off airport/, airport(s.from, s.fromA)), s.from);
      var dd = byLabel(/departure date/); ok('Departure date', dd ? type(dd, s.dmy) : false, s.dmy);
      var dt = byLabel(/departure time/); ok('Departure time', dt ? type(dt, s.atd) : false, s.atd);
      ok('Landing airport', await pick(/landing airport/, airport(s.to, s.toA)), s.to);
      var ad = byLabel(/arrival date/); ok('Arrival date', ad ? type(ad, s.admy) : false, s.admy);
      var at = byLabel(/arrival time/); ok('Arrival time', at ? type(at, s.ata) : false, s.ata);
      if (s.lands !== ''){ var nl = byLabel(/number of landings/); ok('Landings', nl ? type(nl, s.lands) : false, s.lands); }
      else miss.push(['Landings', 'not marked in CrewVault']);
      ok('Shift', tick(new RegExp('^' + s.shift + '$', 'i')), s.shift); await wait(400);
      if (s.dayDur){ var dy = byLabel(/duration of flight day|day duration/); ok('Day duration', dy ? type(dy, s.dayDur) : false, s.dayDur); }
      if (s.nightDur){ var ng = byLabel(/duration of flight night|night duration/); ok('Night duration', ng ? type(ng, s.nightDur) : false, s.nightDur); }
      if (s.vRole) ok('Verifier', await pick(/authori[sz]ed person for verification/, has(s.vRole)), s.vRole);
      if (s.vName){ await wait(600); ok('Verifier name', await pick(/name of authori[sz]ed person/, function(t){ return has(s.vName)(t) || has(String(s.vName).replace(/\s*\(?[A-Z]{4,6}\d{8,}\)?\s*$/, ''))(t); }), s.vName); }
    } catch(x){ miss.push(['Stopped', String(x && x.message || x).slice(0, 80)]); }
    window.__cvEgMiss = miss; window.__cvEgBusy = 0;
    send({k: 'fill', done: done.length, miss: miss.length, layout: lay.slice(0, 120)}); draw(); }
  function copy(t){ try { navigator.clipboard.writeText(t); } catch(x){ var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch(y){} a.remove(); } }
  function draw(){ var Q = window.__cvEgQ, s = Q[window.__cvEgI], b = document.getElementById('cv-eg');
    if (!b){ b = document.createElement('div'); b.id = 'cv-eg'; document.body.appendChild(b);
      b.style.cssText = 'position:fixed;z-index:2147483647;left:8px;right:8px;bottom:10px;padding:10px 12px;border-radius:14px;background:#0b1220;color:#fff;font:14px/1.35 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.4)'; }
    if (!s){ b.innerHTML = '<div>CrewVault: no sectors to fill.' + (window.__cvEgPaste ? ' Copy them in CrewVault (eGCA Upload), then tap Paste.</div><button data-a="paste" style="border:0;border-radius:10px;padding:9px 12px;margin-top:8px;font:600 14px system-ui,sans-serif;background:#0062d1;color:#fff">Paste sectors</button>' : '</div>');
      b.onclick = function(ev){ var t = ev.target.closest('button'); if (!t || t.getAttribute('data-a') !== 'paste') return;
        navigator.clipboard.readText().then(function(x){ var v = unpack(x); if (!v || !v.length){ b.firstChild.textContent = 'The clipboard has no sectors from CrewVault. Copy them in CrewVault first.'; return; } window.__cvEgQ = v; window.__cvEgI = 0; keep(); draw(); })
          .catch(function(){ b.firstChild.textContent = 'Safari didn\'t allow pasting. Try again.'; }); };
      return; }
    var btn = 'border:0;border-radius:10px;padding:9px 12px;margin:6px 6px 0 0;font:600 14px system-ui,sans-serif;';
    var miss = (window.__cvEgMiss || []).map(function(m, i){ return '<button data-cp="' + i + '" style="' + btn + 'background:#273449;color:#fff;font-weight:400">' + m[0] + ': ' + String(m[1]).replace(/</g, '') + '</button>'; }).join('');
    b.innerHTML = '<div style="display:flex;align-items:center;gap:6px"><button data-a="prev" style="' + btn + 'background:#273449;color:#fff;margin-top:0">‹</button>'
      + '<div style="flex:1"><b>' + String(s.label).replace(/</g, '') + '</b><br><small>' + (window.__cvEgI + 1) + ' of ' + Q.length + ' · ' + String(s.atd) + '–' + String(s.ata) + ' UTC · ' + String(s.block) + (s.role ? ' · ' + s.role : '') + '</small></div>'
      + '<button data-a="next" style="' + btn + 'background:#273449;color:#fff;margin-top:0">›</button></div>'
      + '<div><button data-a="fill" style="' + btn + 'background:#0062d1;color:#fff">Fill this sector</button><button data-a="sent" style="' + btn + 'background:#1f9d55;color:#fff">Mark sent</button><button data-a="auto" style="' + btn + 'background:#273449;color:#fff">' + (window.__cvEgAuto === false ? 'Resume auto' : 'Pause auto') + '</button></div>'
      + (window.__cvEgNote ? '<div style="margin-top:6px"><b>' + window.__cvEgNote + '</b></div>' : '')
      + (miss ? '<div style="margin-top:6px"><small>Not filled, tap to copy:</small><br>' + miss + '</div>' : '')
      + '<div style="margin-top:4px"><small>' + (window.__cvEgBusy ? 'Filling…' : 'Check every field, press Add, choose your verifier if needed, tick the Undertaking and press Submit yourself.') + '</small></div>';
    b.onclick = function(ev){ var t = ev.target.closest('button'); if (!t) return; var a = t.getAttribute('data-a'), cp = t.getAttribute('data-cp');
      if (cp != null){ copy(String((window.__cvEgMiss[+cp] || [])[1] || '')); t.style.background = '#1f9d55'; return; }
      if (a === 'prev' && window.__cvEgI > 0){ window.__cvEgI--; window.__cvEgMiss = []; draw(); }
      if (a === 'next' && window.__cvEgI < Q.length - 1){ window.__cvEgI++; window.__cvEgMiss = []; draw(); }
      if (a === 'fill'){ window.__cvEgDone = s.key; fill(); }
      if (a === 'auto'){ window.__cvEgAuto = window.__cvEgAuto === false; draw(); }
      if (a === 'sent'){ send({k: 'sent', key: s.key}); Q.splice(window.__cvEgI, 1); keep(); if (window.__cvEgI >= Q.length) window.__cvEgI = Math.max(0, Q.length - 1); window.__cvEgMiss = []; draw(); } };
  }
  // ---- Run mode (eGCA Upload screens in CrewVault): eGCA's page works out of sight; its captcha and OTP are asked in CrewVault. ----
  var pw = document.querySelector('input[type=password]');
  function capField(){ return fields().filter(function(e){ return /captcha/.test(label(e)); })[0]; }
  function capImg(){ var c = capField(), box = c, im = null;
    for (var k = 0; k < 5 && box && !im; k++){ box = box.parentElement; if (box) im = box.querySelector('img,canvas'); }
    if (!im) im = document.querySelector('img[src*=aptcha],img[id*=aptcha],canvas[id*=aptcha]'); if (!im) return '';
    try { if (im.tagName === 'CANVAS') return im.toDataURL('image/png'); if (!im.complete || !im.naturalWidth) return '';
      var cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; cv.getContext('2d').drawImage(im, 0, 0); return cv.toDataURL('image/png'); } catch(x){ return 'tainted'; } }
  function errText(){ var m = (document.body.innerText || '').match(/[^\n]{0,60}(invalid|incorrect|wrong|expired|not match|mismatch)[^\n]{0,60}/i); return m ? m[0].trim() : ''; }
  if (opts.run){
    var otp = fields().filter(function(e){ return /otp|one time/.test(label(e)) && e !== pw; })[0];
    if (pw && vis(pw)){
      if (opts.capReq && window.__cvEgCapReq !== opts.capReq){ window.__cvEgCapReq = opts.capReq;
        if (opts.capReq.indexOf('r') === 0){ var rf = null, cc = capField(), bx = cc; for (var k2 = 0; k2 < 5 && bx && !rf; k2++){ bx = bx.parentElement; if (bx) rf = bx.querySelector('[class*=refresh],[class*=reload],[title*=efresh],[onclick*=aptcha],i.fa-refresh,img[src*=efresh]'); }
          if (rf) try { rf.click(); } catch(x){} }
        setTimeout(function(){ var d = capImg(); send({k: 'captcha', img: d, err: errText()}); }, 900); }
      if (opts.login && window.__cvEgLoginN !== opts.login.n && cred && cred.id && cred.pw){ window.__cvEgLoginN = opts.login.n;
        var user = fields().filter(function(e){ var t = (e.type || '').toLowerCase(); return (t === 'text' || t === 'email' || !t) && e !== pw && /user|login|egca|id|email/.test(label(e)) && !/captcha/.test(label(e)); })[0];
        if (user) type(user, cred.id); type(pw, cred.pw); var cf = capField(); if (cf) type(cf, opts.login.cap);
        setTimeout(function(){ var lb = btn(/^(log ?in|sign ?in|submit)$/i); if (lb) lb.click(); else send({k: 'loginerr', text: 'The Login button wasn\'t found on eGCA\'s page.'});
          setTimeout(function(){ if (document.querySelector('input[type=password]') && !fields().some(function(e){ return /otp/.test(label(e)); })) send({k: 'loginerr', text: errText() || 'eGCA didn\'t sign you in. Check the captcha and try again.'}); }, 4000); }, 300); }
      if (!window.__cvEgSaidLogin){ window.__cvEgSaidLogin = 1; send({k: 'loginpage'}); }
      return; }
    if (otp && vis(otp)){
      if (window.__cvEgSaidOtp !== location.href){ window.__cvEgSaidOtp = location.href; send({k: 'otppage'}); }
      if (opts.otp && window.__cvEgOtpN !== opts.otp.n){ window.__cvEgOtpN = opts.otp.n; type(otp, opts.otp.code);
        setTimeout(function(){ var vb = btn(/^(verify|submit|confirm|log ?in|validate)( otp)?$/i); if (vb) vb.click();
          setTimeout(function(){ var still = fields().filter(function(e){ return /otp/.test(label(e)); })[0]; if (still && vis(still)) send({k: 'otperr', text: errText() || 'eGCA didn\'t accept the OTP.'}); }, 4000); }, 300); }
      return; }
    if (!window.__cvEgIn){ window.__cvEgIn = 1; send({k: 'signedin'}); }
  }
  // ---- Sign-in page: your saved eGCA ID and password (Android, from the Keystore). You type the captcha and tap Login. ----
  if (pw && vis(pw)){
    var b0 = document.getElementById('cv-eg'); if (!b0){ b0 = document.createElement('div'); b0.id = 'cv-eg'; document.body.appendChild(b0); }
    b0.style.cssText = 'position:fixed;z-index:2147483647;left:8px;right:8px;bottom:10px;padding:10px 12px;border-radius:14px;background:#0b1220;color:#fff;font:14px/1.35 system-ui,sans-serif';
    if (cred && cred.id && cred.pw && window.__cvEgLogin !== location.href){ window.__cvEgLogin = location.href;
      var user = fields().filter(function(e){ var t = (e.type || '').toLowerCase(); return (t === 'text' || t === 'email' || !t) && e !== pw && /user|login|egca|id|email/.test(label(e)) && !/captcha/.test(label(e)); })[0];
      if (user) type(user, cred.id); type(pw, cred.pw);
      var cap = fields().filter(function(e){ return /captcha/.test(label(e)); })[0]; if (cap) try { cap.focus(); cap.scrollIntoView({block: 'center'}); } catch(x){} }
    b0.innerHTML = cred && cred.id ? 'CrewVault filled your eGCA ID and password. Type the captcha and tap Login, then type the OTP.' : 'Sign in to eGCA, then type the OTP. CrewVault takes over after that.';
    return; }
  // ---- Autopilot: open Fill E-Log Book, pick Scheduled and Current entry, fill each sector and press Add. ----
  // It stops at the Undertaking: you tick it and press Submit. When eGCA confirms, the sector is marked sent and the next one starts.
  function btn(re){ var l = document.querySelectorAll('button,a,input[type=button],input[type=submit],[role=button],[role=menuitem],li,span');
    for (var i = 0; i < l.length; i++){ var e = l[i], t = String(e.innerText || e.value || '').trim(); if (t.length < 40 && re.test(t) && vis(e) && !(e.closest && e.closest('#cv-eg'))) return e; } return null; }
  if (!window.__cvEgWatch){ window.__cvEgWatch = 1;
    document.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest && ev.target.closest('button,input,a'); if (!t || t.closest('#cv-eg')) return;
      if (/^submit/i.test(String(t.innerText || t.value || '').trim())){ window.__cvEgSubAt = Date.now(); window.__cvEgSubTxt = (document.body.innerText.match(/success/gi) || []).length; } }, true); }
  function autopilot(){
    var Q = window.__cvEgQ, s = Q[window.__cvEgI], now = Date.now(); if (!s || window.__cvEgAuto === false || window.__cvEgBusy) return;
    if (window.__cvEgSubAt){
      if (now - window.__cvEgSubAt > 90000){ window.__cvEgSubAt = 0; return; }
      if (opts.run){ var okb = btn(/^(ok|okay|close)$/i); if (okb && (document.body.innerText.match(/success/gi) || []).length > window.__cvEgSubTxt) setTimeout(function(){ try { okb.click(); } catch(x){} }, 600); }
      if (opts.run && now - window.__cvEgSubAt > 6000 && /error|invalid|required|mandatory|already exist|duplicate/i.test(errText() + ' ' + (document.body.innerText.match(/[^\n]{0,80}(already exist|duplicate|mandatory|required)[^\n]{0,40}/i) || [''])[0]) && !((document.body.innerText.match(/success/gi) || []).length > window.__cvEgSubTxt)){
        window.__cvEgSubAt = 0; send({k: 'needyou', key: s.key, text: errText() || 'eGCA didn\'t take this sector.'}); window.__cvEgAuto = false; return; }
      if ((document.body.innerText.match(/success/gi) || []).length > window.__cvEgSubTxt){ window.__cvEgSubAt = 0;
        send({k: 'sent', key: s.key}); Q.splice(window.__cvEgI, 1); keep(); if (window.__cvEgI >= Q.length) window.__cvEgI = Math.max(0, Q.length - 1);
        window.__cvEgDone = null; window.__cvEgMiss = []; window.__cvEgNote = 'eGCA took it. Marked sent.'; }
      return; }
    if (window.__cvEgLast && now - window.__cvEgLast < 2500) return;
    var form = !!byLabel(/registration number/), type0 = !form && fields().some(function(e){ return /^scheduled/i.test(own(e)); });
    if (type0){ window.__cvEgLast = now; tick(/^scheduled/i); setTimeout(function(){ tick(/^current entry/i); setTimeout(function(){ var nx = btn(/^next$/i); if (nx) nx.click(); }, 500); }, 400); return; }
    if (form){ if (window.__cvEgDone === s.key) return; window.__cvEgDone = s.key; window.__cvEgLast = now;
      fill().then(function(){ var bad = (window.__cvEgMiss || []).some(function(m){ return /^(Take off airport|Landing airport|Departure|Arrival|Registration|Stopped)/.test(m[0]); });
        if (bad){ window.__cvEgNote = 'Some fields need you (listed below). Fill them, press Add, then tick the Undertaking and Submit.'; draw();
          if (opts.run){ window.__cvEgAuto = false; send({k: 'needyou', key: s.key, text: 'Some fields need you: ' + window.__cvEgMiss.map(function(m){ return m[0]; }).join(', ')}); } return; }
        setTimeout(function(){ var ad = btn(/^add$/i); if (ad) ad.click();
          setTimeout(function(){ var u = fields().filter(function(e){ return /undertak/i.test(own(e) + label(e)) || /hereby undertake/i.test(own(e)); })[0]; if (u) try { u.scrollIntoView({block: 'center'}); } catch(x){}
            window.__cvEgNote = 'Added. Check the entry, tick the Undertaking and press Submit.'; draw();
            // Run mode: you ticked the Undertaking for this sector in CrewVault, so it is ticked here and the entry submitted.
            if (opts.run && !u){ window.__cvEgAuto = false; send({k: 'needyou', key: s.key, text: 'The Undertaking box wasn\'t found on eGCA\'s page.'}); }
            if (opts.run && opts.ok && opts.ok.indexOf(s.key) >= 0 && u){ if (!u.checked) u.click();
              setTimeout(function(){ var sb = btn(/^submit$/i); if (sb){ sb.click(); send({k: 'submitting', key: s.key}); } else { window.__cvEgAuto = false; send({k: 'needyou', key: s.key, text: 'The Submit button wasn\'t found.'}); } }, 700); }
            }, 800); }, 600); });
      return; }
    var fl = btn(/^fill e-?log ?book$/i); if (fl && (!window.__cvEgNav || now - window.__cvEgNav > 15000)){ window.__cvEgNav = now; fl.click(); return; }
    if (!fl && (!window.__cvEgMenu || now - window.__cvEgMenu > 15000)){ var eb = btn(/^e-?log ?book$/i); if (eb){ window.__cvEgMenu = now; eb.click(); } }
  }
  try { autopilot(); } catch(x){}
  draw();
})(q&&q.length?q:"restore",0);if(q&&q.length)window.__cvEgPaste=1;})();
try { completion("CVEGCA-READY"); } catch(e){} } else {
// CrewVault Sync (build 118): reads your Crew Access roster in Safari and locks it with your sync code.
(function(){
    var real = completion, te = new TextEncoder();
    var b64 = function(u8){ var s = ""; for (var i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
    var hex = function(b){ return Array.from(new Uint8Array(b)).map(function(x){ return ("0" + x.toString(16)).slice(-2); }).join(""); };
    var ok = function(c){ return /^cvs1-[A-Za-z0-9_-]{20,}$/.test(c); }, SK = "crewvault-sync-code";
    var code = typeof CVK === "string" ? CVK.trim() : "";
    // The shortcut passes the code from the clipboard; it is remembered in Safari for this Crew Access site, so later runs need no clipboard.
    try { if (ok(code)) localStorage.setItem(SK, code); else code = localStorage.getItem(SK) || ""; } catch(e){}
    var lock = function(text){
      if (!ok(code)){ real("CVSYNC-NOCODE"); return; }
      var iv = crypto.getRandomValues(new Uint8Array(12));
      crypto.subtle.digest("SHA-256", te.encode("cvsync-key:" + code))
        .then(function(k){ return crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt"]); })
        .then(function(key){ return crypto.subtle.encrypt({name: "AES-GCM", iv: iv}, key, te.encode(text)); })
        .then(function(ct){ return crypto.subtle.digest("SHA-256", te.encode("cvsync-id:" + code)).then(function(h){ real("CVS1." + hex(h).slice(0, 32) + "." + b64(iv) + "." + b64(new Uint8Array(ct))); }); })
        .catch(function(e){ real("CVSYNC-ERR " + ((e && e.message) || e)); });
    };
    (function(completion){ (function(){try{(function(){
    var K = 'cvSyncState', B = '118';
    function give(o){ o.b = B; completion('CVCAE1:' + JSON.stringify(o)); }
    if (!/(^|\.)flightservices\.cae\.com$/i.test(location.hostname) || document.querySelector('input[type=password]')){
      give({err: 'Open your Crew Access roster in Safari and sign in first, then run CrewVault Sync from the Share button.'}); return; }
    var st = null; try { st = JSON.parse(sessionStorage.getItem(K) || 'null'); } catch(e){}
    var now = Date.now(), fresh = st && now - st.t < 30 * 60000;
    if (fresh && st.done && (!st.dt || now - st.dt < 180000)){ if (!st.dt){ st.dt = now; try { sessionStorage.setItem(K, JSON.stringify(st)); } catch(e){} }
      give({v: st.v, steps: st.steps, got: st.got, total: st.total}); return; }
    if (fresh && st.done) sessionStorage.removeItem(K);   // collected more than 3 minutes ago: read afresh
    if (fresh && now - st.hb < 45000){ give({v: st.v, steps: st.steps, part: 1, got: st.got, total: st.total}); return; }
    var steps = [], first = true, S = {t: now, hb: now, done: false, v: null, steps: steps, got: 0, total: 0};
    var save = function(){ S.hb = Date.now(); try { sessionStorage.setItem(K, JSON.stringify(S)); } catch(e){} };
    var count = function(fl){ return fl.filter(function(a){ return a.crew; }).length; };
    window.cordova_iab = {postMessage: function(m){ try { var o = JSON.parse(m);
      if (o.k === 'step'){ steps.push(o.v);
        if (/^Couldn't read/.test(o.v)){ sessionStorage.removeItem(K); if (first){ first = false; give({err: o.v.replace(/: using the calendar PDF instead$/, '') + ' on ' + location.hostname + location.pathname.replace(/[0-9]+/g, '9') + '. Open your roster on the Crew Access page (not the sign-in page) and run CrewVault Sync again.', steps: steps}); } } }
      if (o.k === 'cae'){ S.v = o.v; S.done = true; S.got = (o.v.acts || []).filter(function(a){ return a.crew; }).length;
        if (first){ first = false; S.dt = Date.now(); save(); give({v: S.v, steps: steps, got: S.got, total: S.total}); } else save(); } } catch(e){} }};
    var late = false, part = function(){ if (first && S.v){ first = false; give({v: S.v, steps: steps, part: 1, got: S.got, total: S.total}); } };
    setTimeout(function(){ late = true; part(); }, 4000);   // Shortcuts allows only a few seconds: hand over what's ready
    window.__cvPar = 12;
    window.__cvOnActs = function(out, fl){ S.v = out; S.total = fl.length; save(); if (late) part(); };
    window.__cvOnCrew = function(out, fl){ S.v = out; S.got = count(fl); save(); };
    delete window.__cvReadCAE; (function pageReader(){
  if (window.__cvReadCAE) return;
  function send(o){ try { var c = window.cordova_iab || (window.webkit && webkit.messageHandlers && webkit.messageHandlers.cordova_iab); if (c) c.postMessage(JSON.stringify(o)); } catch(e){} }
  var F = function(){ return (window.__cvFetch || window.fetch).apply(window, arguments); };
  var why = {};
  function get(u){
    var t = new Promise(function(_, no){ setTimeout(function(){ no(new Error('no answer in 20 s')); }, 20000); });
    return Promise.race([t, F(u, {credentials: 'include', headers: Object.assign({'Accept': 'application/json'}, window.__cvHdr || {})})
      .then(function(r){ if (!r.ok) throw new Error('the server answered ' + r.status); return r.json(); })]); }
  var VT = /^VT-?[A-Z]{3}$/;   // an Indian aircraft registration (VT-BXO, VTBXO): the tail number, whatever the field is called
  function pick(o, re){ for (var k in o) if (re.test(k) && o[k] != null && typeof o[k] !== 'object' && String(o[k]) !== '') return o[k]; return null; }
  // The aircraft on a flight, wherever Crew Access keeps it (for example aircraftType, equipment.type, tailNumber, aircraft.registration).
  function aircraft(a){
    var o = {}, seen = 0;
    (function walk(x, path, d){
      if (!x || typeof x !== 'object' || d > 3 || seen++ > 400) return;
      Object.keys(x).forEach(function(k){
        if (/crew|training|pairing|hotel|document/i.test(k)) return;
        var v = x[k], p = path ? path + '.' + k : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) return walk(v, p, d + 1);
        if (v == null || typeof v === 'object' || String(v) === '' || String(v).length > 14) return;
        if (!o.reg && (/tail(number|no|num|reg)?$|regist/i.test(k) || VT.test(String(v)))) o.reg = String(v);
        else if (!o.ac && ((/aircraft|equip|fleet/i.test(p) && /(type|model|code)$/i.test(k)) || /^ac(Type|SubType|Model)$/.test(k) || /^(aircraft|equipment)$/i.test(k))) o.ac = String(v);
      });
    })(a, '', 0);
    return o;
  }
  // Tail numbers Crew Access keeps outside the duty itself (a list of flights or legs, for example): by flight number and date.
  function tails(root){
    var m = {}, n = 0, fnOf = function(v){ return String(v).replace(/^[A-Z]{2}(?=\d)/i, '').replace(/^0+/, ''); };
    (function walk(x, d){
      if (!x || typeof x !== 'object' || d > 7 || n++ > 30000) return;
      if (Array.isArray(x)){ x.forEach(function(v){ walk(v, d + 1); }); return; }
      var fn = pick(x, /flight.?(number|no|num)$/i), dt = pick(x, /((flight|departure|leg|operat\w*).?date|^date)$/i), r = null, ac = null;
      Object.keys(x).forEach(function(k){ var v = x[k]; if (v == null || typeof v === 'object') return; var t = String(v);
        if (!r && ((/tail(number|no|num|reg)?$|regist/i.test(k) && /^[A-Z0-9-]{3,8}$/i.test(t)) || VT.test(t))) r = t;
        else if (!ac && /^(equipment|aircraft)(Type|Code|SubType|TypeCode)?$/i.test(k) && t.length <= 8) ac = t; });
      if (!r && fn){ // the tail number one level down (an "aircraft" or "equipment" object)
        Object.keys(x).forEach(function(k){ var v = x[k]; if (r || !v || typeof v !== 'object' || Array.isArray(v) || !/aircraft|equip|tail|plane/i.test(k)) return;
          var q = pick(v, /tail(number|no|num|reg)?$|regist/i); if (q && /^[A-Z0-9-]{3,8}$/i.test(String(q))) r = String(q);
          if (!r) Object.keys(v).some(function(k2){ return VT.test(String(v[k2])) && (r = String(v[k2])); }); if (!ac) ac = pick(v, /(type|code|model)$/i); }); }
      if (r && fn) m[fnOf(fn) + '|' + String(dt || '').slice(0, 10)] = {reg: r, ac: ac ? String(ac) : null};
      Object.keys(x).forEach(function(k){ if (/crew|document|hotel|profile/i.test(k)) return; var v = x[k]; if (v && typeof v === 'object') walk(v, d + 1); });
    })(root, 0);
    return m;
  }
  // And as Crew Access shows it on the page: "Flight: IX1364  Tail Number: VTBXO  Equipment Type: 7MK".
  function pageTails(){
    var t = ''; try { t = document.body.innerText || ''; } catch(e){}
    var m = {}; t.split(/Flight:\s*/i).slice(1).forEach(function(blk){ blk = blk.slice(0, 400);
      var f = blk.match(/^([A-Z0-9]{2})?\s*0*(\d{1,5})\b/i), r = blk.match(/Tail\s*Number:\s*([A-Z0-9-]{3,8})\b/i) || blk.match(/\b(VT-?[A-Z]{3})\b/), ac = blk.match(/Equipment\s*Type:\s*([A-Z0-9-]{2,8})\b/i);
      if (!f || !r) return; var k = f[2], o = {reg: r[1], ac: ac ? ac[1] : null}, dp = blk.match(/Departs\s*([A-Z]{3})\s*(\d{1,2}:\d{2})/i);
      if (dp) m[k + '|' + dp[1].toUpperCase() + '|' + ('0' + dp[2]).slice(-5)] = o;   // flight, airport and local time: one flight
      if (m[k] === undefined) m[k] = o; else if (m[k] && m[k].reg !== r[1]) m[k] = null; }); // the same flight on two days, two aircraft: can't tell which
    return m;
  }
  var MON = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  function pilotRank(c){ return /COCKPIT|FLIGHT.?DECK|PILOT/i.test(String(c.crewType || '') + ' ' + String(c.crewCategory || '')) || /^(CP|CAPT?|FO|SFO|JFO|TRI|TRE|LTC|DE|CDR|SCDR|CMDR)$/i.test(String(c.actingRankCode || (c.crewMember && c.crewMember.rankCode) || '')); }
  var me = '';
  function crewFor(a){
    var fk = a.fk || {}, ds = String(fk.date || a.sl || a.s || '').slice(0, 10).split('-'); if (ds.length < 3) return Promise.resolve(null);
    var iso = function(t){ var d = new Date(t); return isNaN(d) ? '' : d.toISOString(); };
    var dep = a.from2 || a.from, arr = a.to2 || a.to;
    var q = '?arrivalAirportCode=' + encodeURIComponent(arr) + '&legSequenceNumber=' + (a.leg || 1) +
      '&scheduledDepartureTime=' + encodeURIComponent(iso(fk.dep || a.s)) + '&scheduledArrivalTime=' + encodeURIComponent(iso(fk.arr || a.e));
    var mon = MON[+ds[1] - 1], tries = [mon, mon.charAt(0) + mon.slice(1).toLowerCase()];
    if (window.__cvCase === 1) tries.reverse();   // the month style Crew Access accepted last time goes first
    var go = function(i){ if (i >= tries.length) return Promise.resolve(null);
      return get('/rest/crewonflight/' + encodeURIComponent(String(a.fn)) + '/' + ds[0] + '-' + tries[i] + '-' + ds[2] + '/' + dep + '/' + encodeURIComponent(a.al || 'IX') + q)
        .then(function(j){ window.__cvCase = /[a-z]/.test(tries[i]) ? 1 : 0; return j; })
        .catch(function(e){ var m = (e && e.message) || String(e); why[m] = (why[m] || 0) + 1; return go(i + 1); }); };
    return go(0).then(function(j){ if (!j || !j.crewOnFlightList) return null;
      // your own entry's trainings on this flight (the month data doesn't always carry them)
      j.crewOnFlightList.forEach(function(c){ var m = c.crewMember || {};
        if (me && String(m.staffNumber) === String(me) && (c.trainings || []).length && !(a.tr || []).length)
          a.tr = c.trainings.map(function(t){ return {code: t.code || t.trainingCode, role: t.role || ''}; }); });
      // The aircraft (type, registration) usually comes with the flight's crew details, not the month's data.
      if (!a.ac || !a.reg){ var x = aircraft(j); if (!a.ac && x.ac) a.ac = x.ac; if (!a.reg && x.reg) a.reg = x.reg;
        if (!x.ac && !x.reg && !window.__cvAcKeys){ window.__cvAcKeys = 1; var ks = []; (function list(o, p, d){ if (!o || typeof o !== 'object' || d > 2) return;
          Object.keys(o).forEach(function(k){ if (/crew/i.test(k)) return; ks.push(p + k); if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) list(o[k], p + k + '.', d + 1); }); })(j, '', 0);
          send({k: 'step', v: 'No aircraft in the crew details. Their fields: ' + ks.slice(0, 60).join(', ')}); } }
      return j.crewOnFlightList.filter(pilotRank).map(function(c){ var m = c.crewMember || {};
        return {name: m.preferredName || ((m.firstName || '') + ' ' + (m.lastName || '')).trim(), rank: c.actingRankCode || m.rankCode || '', staff: m.staffNumber || '', pic: !!c.pilotInCommand,
          me: !!me && String(m.staffNumber) === String(me)}; }); });
  }
  window.__cvReadCAE = function(){
    get('/rest/batch?includeUnpublished=true').then(function(b){
      var sc = b.schedule || b, A = sc.activities || {}, P = sc.pairings || {}, out = {acts: [], base: null}; me = (b.profile && b.profile.staffNumber) || '';
      var bases = {}; Object.keys(P).forEach(function(k){ var c = P[k].baseCode; if (c) bases[c] = (bases[c] || 0) + 1; });
      out.base = Object.keys(bases).sort(function(x, y){ return bases[y] - bases[x]; })[0] || (b.profile && b.profile.crewBases && b.profile.crewBases.currentCrewBase && b.profile.crewBases.currentCrewBase.baseCode) || null;
      Object.keys(A).forEach(function(k){ var a = A[k], K = a.flightKey || {};
        if (a.canceled) return;                                    // cancelled flights are left out
        var ac = K.flightNumber || pick(a, /flight.?(number|no|num)$/i) ? aircraft(a) : {};
        out.acts.push({ac: ac.ac, reg: ac.reg, fk: K.flightNumber ? {date: K.flightDate, dep: K.schDepartureTime, arr: K.schArrivalTime} : null, type: a.activityTypeCode, act: a.activityType, sub: a.activitySubType, desc: a.activityTypeDescription, from: a.startAirportCode, to: a.endAirportCode, pos: a.position,
          s: a.scheduledStartDateTime, e: a.scheduledEndDateTime, sl: a.scheduledStartDateTimeLocal, el: a.scheduledEndDateTimeLocal, as: a.startTime, ae: a.endTime,
          fn: K.flightNumber || pick(a, /flight.?(number|no|num)$/i), al: K.airlineCode || pick(a, /airline.?(code|designator)/i), leg: K.legSequenceNumber || pick(a, /legSeq/i),
          from2: K.departureAirportCode, to2: K.arrivalAirportCode, tr: (a.trainings || []).map(function(t){ return {code: t.trainingCode || t.code, role: (t.trainingDetails && t.trainingDetails.trainingRole) || t.role || ''}; })}); });
      var fl = out.acts.filter(function(a){ return a.fn && a.from && a.to && a.s && a.e; }), n = 0;
      var urls = []; try { performance.getEntriesByType('resource').forEach(function(e){ var u = String(e.name || '');
        if (u.indexOf(location.origin + '/rest/') === 0 && !/\/rest\/(batch|crewonflight)\b/.test(u) && urls.indexOf(u) < 0) urls.push(u); }); } catch(e){}
      urls = urls.slice(-12);
      var quick = function(u){ return Promise.race([new Promise(function(ok){ setTimeout(function(){ ok(null); }, 6000); }), get(u).catch(function(){ return null; })]); };
      return Promise.all(urls.map(quick)).then(function(more){
      var tm = tails(b), pt = pageTails(), fnk = function(a){ return String(a.fn).replace(/^0+/, ''); }, src = {data: 0, other: 0, page: 0};
      var tm2 = {}; more.forEach(function(j){ if (j){ var t = tails(j); Object.keys(t).forEach(function(k){ if (!tm[k]) tm2[k] = t[k]; }); } });
      var paths = []; (function list(o, p, d){ if (!o || typeof o !== 'object' || d > 7 || paths.length > 12) return;
        if (Array.isArray(o)){ if (o.length) list(o[0], p + '[]', d + 1); return; }
        Object.keys(o).forEach(function(k){ if (/crew|document|profile/i.test(k)) return; var q = p ? p + '.' + k : k;
          if ((/tail(number|no|num|reg)?$|regist/i.test(k) || (typeof o[k] !== 'object' && VT.test(String(o[k])))) && paths.indexOf(q) < 0) paths.push(q); if (o[k] && typeof o[k] === 'object') list(o[k], q, d + 1); }); })({batch: b, other: more}, '', 0);
      fl.forEach(function(a){ var had = !!a.reg; if (had){ src.data++; return; } var f = fnk(a), hit = null, from = 'data';
        [a.fk && a.fk.date, a.sl, a.s].some(function(d){ d = String(d || '').slice(0, 10); return d && (hit = tm[f + '|' + d] || null); });
        if (!hit) hit = tm[f + '|'] || null;
        if (!hit){ from = 'other'; [a.fk && a.fk.date, a.sl, a.s].some(function(d){ d = String(d || '').slice(0, 10); return d && (hit = tm2[f + '|' + d] || null); }); if (!hit) hit = tm2[f + '|'] || null; }
        if (!hit){ from = 'page'; hit = pt[f + '|' + String(a.from2 || a.from || '').toUpperCase() + '|' + String(a.sl || '').slice(11, 16)] || null;
          if (!hit && pt[f] && fl.filter(function(o){ return fnk(o) === f; }).length === 1) hit = pt[f]; }
        if (hit){ src[from]++; a.reg = hit.reg; if (!a.ac && hit.ac) a.ac = hit.ac; } });
      send({k: 'step', v: 'Registration found for ' + (src.data + src.other + src.page) + ' of ' + fl.length + ' flights (roster data ' + src.data + ', other Crew Access data ' + src.other + ', page ' + src.page + '). Other data read: ' +
        (urls.map(function(u){ return u.slice(location.origin.length).split('?')[0].replace(/[0-9]+/g, '9'); }).join(', ') || 'none') + '. Tail number fields: ' + (paths.join(', ') || 'none')});
      if (window.__cvOnActs) window.__cvOnActs(out, fl);   // iPhone shortcut: hand the duties over at once
      send({k: 'step', v: 'Read ' + out.acts.length + ' activities (' + fl.length + ' flights, ' + fl.filter(function(a){ return (a.tr || []).length; }).length + ' with training). Fetching the crew…'});
      var withAc = fl.filter(function(a){ return a.ac || a.reg; }).length, k0 = Object.keys(A).map(function(k){ return A[k]; }).find(function(a){ return a.flightKey; });
      // Field names only (never their values), so the aircraft fields can be found if Crew Access names them differently.
      send({k: 'step', v: 'Aircraft type or registration found for ' + withAc + ' of ' + fl.length + ' flights' + (withAc || !k0 ? '' : '. A flight\'s fields: ' + Object.keys(k0).join(', '))});
      var next = function(){ var a = fl[n++]; if (!a) return Promise.resolve();
        return crewFor(a).then(function(c){ if (c) a.crew = c; }).catch(function(){}).then(function(){ if (window.__cvOnCrew) window.__cvOnCrew(out, fl); }).then(next); };
      var par = []; for (var pi = 0; pi < (window.__cvPar || 4); pi++) par.push(next());
      var all = Promise.all(par);
      var cap = new Promise(function(ok){ setTimeout(ok, 90000); });   // at most 90 s for the crew
      return Promise.race([all, cap]).then(function(){
        var got = fl.filter(function(a){ return a.crew; }).length, w = Object.keys(why).map(function(k){ return k + ' ×' + why[k]; }).join(', ');
        send({k: 'step', v: 'Crew found for ' + got + ' of ' + fl.length + ' flights' + (w ? ' (crew requests that failed: ' + w + ')' : '') + '. Aircraft found for ' + fl.filter(function(a){ return a.ac || a.reg; }).length});
        send({k: 'step', v: 'Headers reused from Crew Access: ' + (Object.keys(window.__cvHdr || {}).join(', ') || 'none')});
        send({k: 'cae', v: out}); });
      });
    }).catch(function(e){ window.__cvCAEfail = 1; send({k: 'step', v: 'Couldn\'t read Crew Access\'s data (' + ((e && e.message) || e) + '): using the calendar PDF instead'}); });
  };
})(); window.__cvReadCAE();
  })();}catch(x){completion('CVCAE1:'+JSON.stringify({err:'The sync script stopped: '+((x&&x.message)||x)+' (on '+location.hostname+')',b:"118"}));}})(); })(lock);
  })();
}
