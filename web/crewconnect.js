// CrewVault Test (Android only): sign in to Crew Access on this phone and import the roster from the page you see.
// The airline's own sign-in page opens inside the app. Your ID, password and Authenticator approval go only to that
// page: CrewVault Test never sees, stores or sends them. As soon as a Crew Access page shows your flights, or you tap
// Crew Access's download (↓) button, the app reads it on the phone and imports it by itself (the "Import this roster"
// button is there too, as a fallback).
// Pages from other sites (the Microsoft sign-in, for example) are never read.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const KEY = "cvt-crew-url";
const BUILD = "121"; // the build number, filled in when the app is built
const DEFAULT_URL = "https://communityportal.flightservices.cae.com/nextgen/auth/login?goto=https%3A%2F%2Fcaw-ai.crew.flightservices.cae.com";
const CAE = /^https:\/\/([a-z0-9-]+\.)*flightservices\.cae\.com\//i; // only Crew Access pages are read
// IndiGo pilots sign in to iCrew instead: only IndiGo's own pages (…goindigo.in) are read, never a sign-in page.
const ICREW_KEY = "cvt-icrew-url", ICREW_URL = "https://icrew.goindigo.in/ecrew";
const ICREW = /^https:\/\/([a-z0-9-]+\.)*goindigo\.in\//i;
const indigo = () => { try { return (window.__contract && window.__contract.airline && window.__contract.airline()) === "indigo"; } catch(e){ return false; } };
// Akasa Air has its own Crew Access address (and its own saved copy, so the Air India one never takes its place).
const AKASA_KEY = "cvt-crew-url-akasa", AKASA_URL = "https://communityportal.flightservices.cae.com/nextgen/auth/login?goto=https%3A%2F%2Fcaw-qp.crew.flightservices.cae.com";
const akasa = () => { try { return (window.__contract && window.__contract.airline && window.__contract.airline()) === "akasa"; } catch(e){ return false; } };
const P = () => indigo() ? {name: "iCrew", key: ICREW_KEY, def: ICREW_URL, re: ICREW, site: "…goindigo.in"}
  : akasa() ? {name: "Crew Access", key: AKASA_KEY, def: AKASA_URL, re: CAE, site: "…flightservices.cae.com"}
  : {name: "Crew Access", key: KEY, def: DEFAULT_URL, re: CAE, site: "…flightservices.cae.com"};
const native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const get = () => { const p = P(); try { return localStorage.getItem(p.key) || p.def; } catch(e){ return p.def; } };
const put = v => { try { localStorage.setItem(P().key, v); } catch(e){} };
const msg = t => { const el = $("cvt-msg"); el.textContent = t; el.hidden = !t; };

// What runs inside the Crew Access page. Results come back through the browser's message channel
// (cordova_iab.postMessage), not through executeScript callbacks: those use eval(), which secure sites
// such as Crew Access block, so nothing ever came back. Runs only on flightservices.cae.com, never on
// sign-in pages (Crew Access login, Microsoft, any page with a password box).
function pageScript(){
  if (!/(^|\.)flightservices\.cae\.com$/i.test(location.hostname) || !document.body) return;
  if (!window.__cvBlobs){ window.__cvBlobs = {}; var mk = URL.createObjectURL;
    URL.createObjectURL = function(o){ var u = mk.apply(URL, arguments); try { if (o instanceof Blob) window.__cvBlobs[u] = o; } catch(e){} return u; }; }
  function send(o){ try { var c = window.cordova_iab || (window.webkit && webkit.messageHandlers && webkit.messageHandlers.cordova_iab); if (c) c.postMessage(JSON.stringify(o)); } catch(e){} }
  function text(){ var out = [];
    function grab(d){ try { var b = d.getElementById('cv-imp'), n = d.getElementById('cv-note');
      if (b) b.style.display = 'none'; if (n) n.style.display = 'none';
      out.push(d.body ? d.body.innerText : ''); if (b) b.style.display = ''; if (n) n.style.display = '';
      var f = d.querySelectorAll('iframe,frame'); for (var i = 0; i < f.length; i++){ try { grab(f[i].contentDocument); } catch(e){} } } catch(e){} }
    grab(document); return out.join('\n'); }
  var signin = /\/(auth|login|sso|saml|oauth)/i.test(location.pathname) || !!document.querySelector('input[type=password]');
  var old = document.getElementById('cv-imp');
  if (signin){ if (old) old.remove(); return; }
  if (!window.__cvHook){ window.__cvHook = 1; // always: what is recorded is masked, and helps build the full reader
    var mask = function(v){ return String(v).replace(/\p{L}/gu, 'A').replace(/\p{N}/gu, '9').slice(0, 20); };
    var shape = function(v, d){ if (d > 7) return '…';
      if (Array.isArray(v)) return v.length ? [shape(v[0], d + 1), '×' + v.length] : [];
      if (v && typeof v === 'object'){ var ks = Object.keys(v);
        // a table of records by ID number: show one record and how many there are (the ID numbers are masked)
        if (ks.length >= 2 && ks.every(function(k){ return /^\d+$/.test(k); })){ var m = {}; m['<id> ×' + ks.length] = shape(v[ks[0]], d + 1); return m; }
        var o = {}; ks.slice(0, 60).forEach(function(k){ o[/\d{3,}/.test(k) ? mask(k) : k] = shape(v[k], d + 1); }); return o; }
      return typeof v === 'string' ? mask(v) : typeof v; };
    var rec = function(url, body){ try { var u = new URL(url, location.href); if (!/(^|\.)flightservices\.cae\.com$/i.test(u.hostname)) return;
      var j = typeof body === 'string' ? JSON.parse(body) : body; var keys = []; u.searchParams.forEach(function(v, k){ keys.push(k + '=' + String(v).replace(/\p{L}/gu, 'A').replace(/\p{N}/gu, '9').slice(0, 40)); });
      try { var A = (j.schedule || j).activities; if (A && typeof A === 'object'){ var by = {};
        Object.keys(A).forEach(function(k){ var x = A[k], t = String(x.activityTypeCode || x.activityType || '?'); if (!by[t]) by[t] = shape(x, 1); });
        send({k: 'api', v: '[one of each activity type] ' + u.pathname, s: JSON.stringify(by).slice(0, 30000)}); } } catch(e){}
      send({k: 'api', v: u.hostname.split('.')[0] + u.pathname.split('/').map(function(g){ return /\d/.test(g) || g.length > 24 ? mask(g) : g; }).join('/') + (keys.length ? '?' + keys.join('&') : ''), s: JSON.stringify(shape(j, 0)).slice(0, 20000)}); } catch(e){} };
    var of = window.fetch; window.__cvFetch = of;
    window.fetch = function(){ var a = arguments;
      try { var fu = String((a[0] && a[0].url) || a[0]); if (/\/rest\//.test(fu)){ window.__cvSawRest = 1; var hh = a[1] && a[1].headers;
        if (hh){ var put = function(v, k){ if (!/^content-(type|length)$/i.test(k)) (window.__cvHdr = window.__cvHdr || {})[k] = v; }; if (hh.forEach) hh.forEach(put); else Object.keys(hh).forEach(function(k){ put(hh[k], k); }); } } } catch(e){}
      return of.apply(this, a).then(function(r){
      try { var c = r.clone(); if (/json/i.test(c.headers.get('content-type') || '')) c.text().then(function(t){ rec(c.url || (a[0] && a[0].url) || a[0], t); }); } catch(e){} return r; }); };
    var oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function(m, u){ this.__cvU = u; if (/\/rest\//.test(u)) window.__cvSawRest = 1; return oo.apply(this, arguments); };
    var oh = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function(k, v){ try { if (/\/rest\//.test(this.__cvU || '') && !/^content-(type|length)$/i.test(k)) (window.__cvHdr = window.__cvHdr || {})[k] = v; } catch(e){} return oh.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function(){ var x = this; x.addEventListener('load', function(){
      try { if (/json/i.test(x.getResponseHeader('content-type') || '')) rec(x.responseURL || x.__cvU, x.responseType === 'json' ? x.response : x.responseText); } catch(e){} }); return os.apply(this, arguments); };
    // data this page loaded before CrewVault arrived: asked for again, the same way
    try { performance.getEntriesByType('resource').forEach(function(e){ if (e.initiatorType !== 'xmlhttprequest' && e.initiatorType !== 'fetch') return;
      if (!/^https:\/\/([a-z0-9-]+\.)*flightservices\.cae\.com\//i.test(e.name)) return;
      of(e.name, {credentials: 'include'}).then(function(r){ if (/json/i.test(r.headers.get('content-type') || '')) return r.text().then(function(t){ rec(e.name, t); }); }).catch(function(){}); }); } catch(e){}
    send({k: 'step', v: 'Recording how Crew Access sends duties (masked)'}); }
  // The calendar subscription link: found on the page, in a copy-link button, or by opening the calendar option once.
  var CAL = /(webcals?:\/\/[^\s"'<>]+|https:\/\/[^\s"'<>]*(?:\.ics\b|ical)[^\s"'<>]*)/i;
  function cal(v){ var m = String(v || '').match(CAL); if (m && m[1] !== window.__cvCal){ window.__cvCal = m[1]; send({k: 'cal', v: m[1]}); } return !!m; }
  if (!window.__cvClip){ window.__cvClip = 1;
    try { var w = navigator.clipboard && navigator.clipboard.writeText;
      if (w) navigator.clipboard.writeText = function(t){ cal(t); return w.apply(navigator.clipboard, arguments); }; } catch(e){}
    document.addEventListener('copy', function(){ try { cal(String(document.getSelection())); } catch(e){} }, true); }
  var found = false, els = document.querySelectorAll('a[href],input,textarea');
  for (var i = 0; i < els.length && !found; i++) found = cal(els[i].href || els[i].value);
  if (!found) found = cal(document.body.innerText);
  if (!found && !window.__cvCalTried){
    var c = document.querySelectorAll('a,button,[role=button],[title],[aria-label],img[alt]');
    for (var j = 0; j < c.length; j++){ var el = c[j];
      var lab = [el.getAttribute('title'), el.getAttribute('aria-label'), el.getAttribute('alt'), (el.innerText || '').slice(0, 60)].join(' ');
      if (/subscri|ical|webcal|calendar (link|feed|sync)|sync (to|with) calendar|export to calendar|add to calendar|apple calendar|google calendar|outlook/i.test(lab)){
        window.__cvCalTried = 1; send({k: 'step', v: 'Opened the calendar option'}); try { el.click(); } catch(e){} break; } } }
  window.__cvSeen0 = window.__cvSeen0 || Date.now();
  if (!window.__cvLearnOnly && !window.__cvCAE && (window.__cvSawRest || Date.now() - window.__cvSeen0 > 5000)){ window.__cvCAE = 1;
    send({k: 'step', v: 'Reading duties, training and crew from Crew Access…'}); window.__cvReadCAE(); }
  // On the month calendar, tap Crew Access's download (↓) button once: its PDF is read like Choose file.
  window.__cvSeen = window.__cvSeen || Date.now(); // give the page a few seconds to load its data first
  if (!window.__cvLearn && !window.__cvDlTried && (window.__cvCAEfail || (!window.__cvCAE && Date.now() - window.__cvSeen > 60000)) && /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/.test(document.body.innerText || '')){
    var q = document.querySelectorAll('a,button,[role=button],[title],[aria-label],img,svg,i,span');
    for (var k = 0; k < q.length; k++){ var x = q[k];
      var lb = [x.getAttribute('title'), x.getAttribute('aria-label'), x.getAttribute('alt'), x.getAttribute('class'), x.getAttribute('src'), x.getAttribute('href'), x.getAttribute('ng-click'), x.getAttribute('onclick')].join(' ');
      if (/download|pdf|export/i.test(lb) && !/print/i.test(lb) && x.getBoundingClientRect().width > 0){
        window.__cvDlTried = 1; send({k: 'step', v: 'Tapped Crew Access\'s download button'});
        var hit = x.closest('a,button,[role=button]') || x; try { hit.click(); } catch(e){} break; } } }
  var t = text();
  if (!old && /\d{1,2}:\d{2}/.test(t)){
    var b = document.createElement('button'); b.id = 'cv-imp'; b.type = 'button';
    b.textContent = '⬇  Import this roster to CrewVault';
    b.style.cssText = 'position:fixed;z-index:2147483647;left:12px;right:12px;bottom:18px;padding:15px 12px;border:0;border-radius:14px;background:#0062d1;color:#fff;font:600 16px/1.2 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.35)';
    b.onclick = function(){ b.textContent = 'Reading the roster…'; send({k: 'tap', v: text()});
      setTimeout(function(){ b.textContent = '⬇  Import this roster to CrewVault'; }, 6000); };
    document.body.appendChild(b); }
  // Flights on the page: send it once (and again only if it changes) for the app to check.
  if (t !== window.__cvLast && /\d{1,2}:\d{2}/.test(t) && /\b[A-Z]{3}\s*[-–]\s*[A-Z]{3}\b/.test(t)){ window.__cvLast = t; send({k: 'peek', v: t}); }
}
// A file Crew Access offers for download (the ↓ button): fetched inside the page, with the page's own sign-in, and handed to the app.
// Crew Access's own data, read inside the page with its own sign-in. Only what CrewVault needs leaves the page:
// activities (type, airports, times, seat, training code and role; from a flight's key only its number, date and times) and, for flights, the cockpit crew's name, rank,
// staff number and pilot in command. Cabin crew, documents, dates of birth, phones and the rest never leave it.
function pageReader(){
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
  // A pilot on the flight's crew list who is travelling (deadhead, positioning, passenger), not operating it
  function dhCrew(c){ var hit = false;
    Object.keys(c).forEach(function(k){ if (k === 'crewMember' || k === 'trainings') return; var v = c[k];
      if (v === true && /dead|^dh|position|pax|passenger|travel/i.test(k)) hit = true;
      if (typeof v === 'string' && /^(DH|DHD|DHP|DHUP|DHT|DHF|PAX|POS|EXT|DEADHEAD|POSITIONING|PASSENGER)$/i.test(v.trim())) hit = true;
      if (v && typeof v === 'object' && !Array.isArray(v)){ var s = [v.code, v.type, v.description].join(' '); if (/^(DH|DHD|DHP|PAX)\b|DEADHEAD|POSITIONING/i.test(s)) hit = true; } });
    return hit; }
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
      // The fields a crew entry has, and their short codes (no names or staff numbers), so the deadhead field can be checked
      var CK = window.__cvCK = window.__cvCK || {};
      j.crewOnFlightList.forEach(function(c){ Object.keys(c).forEach(function(k){ if (k === 'crewMember' || k === 'trainings') return; var v = c[k];
        var t = typeof v === 'string' && v.length <= 8 && !/\d{4}/.test(v) ? v : typeof v === 'boolean' ? String(v) : v && typeof v === 'object' && !Array.isArray(v) && typeof v.code === 'string' ? v.code : '';
        CK[k] = CK[k] || {}; if (t) CK[k][t] = 1; }); });
      return j.crewOnFlightList.filter(pilotRank).map(function(c){ var m = c.crewMember || {};
        return {name: m.preferredName || ((m.firstName || '') + ' ' + (m.lastName || '')).trim(), rank: c.actingRankCode || m.rankCode || '', staff: m.staffNumber || '', pic: !!c.pilotInCommand,
          me: !!me && String(m.staffNumber) === String(me), dh: dhCrew(c)}; }); });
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
        var CK = window.__cvCK || {}; if (Object.keys(CK).length) send({k: 'step', v: 'Crew fields: ' + Object.keys(CK).map(function(k){ var vs = Object.keys(CK[k]).slice(0, 8); return k + (vs.length ? '=' + vs.join('/') : ''); }).join(', ')});
        send({k: 'step', v: 'Crew found for ' + got + ' of ' + fl.length + ' flights' + (w ? ' (crew requests that failed: ' + w + ')' : '') + '. Aircraft found for ' + fl.filter(function(a){ return a.ac || a.reg; }).length});
        send({k: 'step', v: 'Headers reused from Crew Access: ' + (Object.keys(window.__cvHdr || {}).join(', ') || 'none')});
        send({k: 'cae', v: out}); });
      });
    }).catch(function(e){ window.__cvCAEfail = 1; send({k: 'step', v: 'Couldn\'t read Crew Access\'s data (' + ((e && e.message) || e) + '): using the calendar PDF instead'}); });
  };
}
// What runs inside IndiGo iCrew pages. It never runs on a sign-in page (any page with a password box, or a
// login/auth address) and never on another site. It reads only what the roster page shows, the way Paste roster does,
// and sends the app the layout of the page's tables with every value masked (letters become A, digits 9), so the
// reading can be fitted to iCrew. Your ID and password are never touched.
function icrewScript(){
  if (!/(^|\.)goindigo\.in$/i.test(location.hostname) || !document.body) return;
  function send(o){ try { var c = window.cordova_iab || (window.webkit && webkit.messageHandlers && webkit.messageHandlers.cordova_iab); if (c) c.postMessage(JSON.stringify(o)); } catch(e){} }
  var docs = []; (function all(d){ try { if (!d || !d.body) return; docs.push(d); var f = d.querySelectorAll('iframe,frame'); for (var i = 0; i < f.length; i++){ try { all(f[i].contentDocument); } catch(e){} } } catch(e){} })(document);
  var signin = /\/(auth|login|logon|signin|sso|saml|oauth|adfs)/i.test(location.pathname) || docs.some(function(d){ return !!d.querySelector('input[type=password]'); });
  var old = document.getElementById('cv-imp');
  if (signin){ if (old) old.remove(); return; }
  if (!window.__cvBlobs){ window.__cvBlobs = {}; var mk = URL.createObjectURL;
    URL.createObjectURL = function(o){ var u = mk.apply(URL, arguments); try { if (o instanceof Blob) window.__cvBlobs[u] = o; } catch(e){} return u; }; }
  function text(){ return docs.map(function(d){ var b = d.getElementById('cv-imp'), n = d.getElementById('cv-note');
    if (b) b.style.display = 'none'; if (n) n.style.display = 'none'; var t = d.body.innerText;
    if (b) b.style.display = ''; if (n) n.style.display = ''; return t; }).join('\n'); }
  var mask = function(v){ return String(v).replace(/\s+/g, ' ').trim().replace(/\p{L}/gu, 'A').replace(/\p{N}/gu, '9').slice(0, 24); };
  // The page's layout, masked: column headings (short headings only, digits masked; anything like a name is masked)
  // and two rows of each table with every letter and digit masked.
  var shape = []; docs.forEach(function(d){ var tb = d.querySelectorAll('table'); for (var i = 0; i < tb.length && shape.length < 8; i++){ var t = tb[i];
    if (t.querySelector('table') || t.rows.length < 2) continue;
    var hd = Array.prototype.map.call(t.querySelectorAll('th'), function(c){ var x = c.innerText.replace(/\s+/g, ' ').trim();
      return x.length <= 18 && !/\b[A-Z][a-z]+ [A-Z][a-z]+\b/.test(x) ? x.replace(/\d/g, '9') : mask(x); }).slice(0, 30);
    var rows = []; for (var r = 0; r < t.rows.length && rows.length < 2; r++){ var cs = t.rows[r].cells; if (!cs.length || t.rows[r].querySelector('th')) continue;
      rows.push(Array.prototype.map.call(cs, function(c){ return mask(c.innerText); }).slice(0, 30).join(' | ')); }
    shape.push('table ' + t.rows.length + ' rows' + (hd.length ? '\n  headings: ' + hd.join(' | ') : '') + (rows.length ? '\n  ' + rows.join('\n  ') : '')); } });
  var all = text(), lines = all.split(/\n/).map(mask).filter(function(x){ return /9:99|9999/.test(x); }).slice(0, 6);
  var sh = location.pathname.split('/').map(function(g){ return /\d/.test(g) || g.length > 24 ? mask(g) : g; }).join('/') + '\n' + (shape.join('\n') || 'no tables')
    + (lines.length ? '\nlines with times:\n  ' + lines.join('\n  ') : '');
  if (sh !== window.__cvShape){ window.__cvShape = sh; send({k: 'shape', v: sh}); }
  if (!old && /\d{1,2}:?\d{2}/.test(all)){
    var b = document.createElement('button'); b.id = 'cv-imp'; b.type = 'button';
    b.textContent = '⬇  Import this roster to CrewVault';
    b.style.cssText = 'position:fixed;z-index:2147483647;left:12px;right:12px;bottom:18px;padding:15px 12px;border:0;border-radius:14px;background:#0062d1;color:#fff;font:600 16px/1.2 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.35)';
    b.onclick = function(){ b.textContent = 'Reading the roster…'; send({k: 'tap', v: text()});
      setTimeout(function(){ b.textContent = '⬇  Import this roster to CrewVault'; }, 6000); };
    document.body.appendChild(b); }
  // Flights on the page: sent once (and again only if it changes) for the app to check.
  if (all !== window.__cvLast && /\d{1,2}:?\d{2}/.test(all) && /\b[A-Z]{3}\b/.test(all)){ window.__cvLast = all; send({k: 'peek', v: all}); }
}
function pageFetch(url, name){
  function send(o){ try { var c = window.cordova_iab || (window.webkit && webkit.messageHandlers && webkit.messageHandlers.cordova_iab); if (c) c.postMessage(JSON.stringify(o)); } catch(e){} }
  var kept = window.__cvBlobs && window.__cvBlobs[url];
  (kept ? Promise.resolve(kept) : fetch(url, {credentials: 'include'}).then(function(r){ if (!r.ok) throw new Error('the server answered ' + r.status); return r.blob(); }))
    .then(function(b){ if (b.size > 15e6) throw new Error('the file is too big');
      var fr = new FileReader(); fr.onload = function(){ send({k: 'file', b64: String(fr.result).split(',')[1] || '', name: name, mime: b.type || ''}); };
      fr.onerror = function(){ send({k: 'fileerr', v: 'it could not be read'}); }; fr.readAsDataURL(b); })
    .catch(function(e){ send({k: 'fileerr', v: String((e && e.message) || e)}); });
}
// A short note at the bottom of the Crew Access page.
function pageNote(t){
  var n = document.getElementById('cv-note');
  if (!n){ n = document.createElement('div'); n.id = 'cv-note';
    n.style.cssText = 'position:fixed;z-index:2147483647;left:12px;right:12px;bottom:84px;padding:12px;border-radius:12px;background:#111c2e;color:#fff;font:500 14px/1.35 system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.35)';
    document.body.appendChild(n); }
  n.textContent = t; clearTimeout(window.__cvNoteT); window.__cvNoteT = setTimeout(function(){ n.remove(); }, 9000);
}
const call = (fn, ...args) => "(" + fn.toString() + ")(" + args.map(a => JSON.stringify(a)).join(",") + ")";

// Does this text hold flights? The same reading as Paste roster, without changing anything on the page.
function flightsIn(text){
  if (!/\d{1,2}:?\d{2}/.test(text)) return 0;
  try { const lines = text.replace(/\u00a0/g, " ").split(/\r?\n/).map(l => l.replace(/[\t ]+/g, " ").replace(/[\u2013\u2014\u2212]/g, "-").trim()).filter(Boolean);
    const n = /\b[A-Z]{3}\s*-\s*[A-Z]{3}\b/.test(lines.join("\n")) ? window.__roster.parse(lines).filter(e => e.kind === "flight").length : 0;
    return n || (indigo() ? window.__roster.parseLoose(lines).length : 0); } catch(e){ return 0; }
}
let ref = null, timer = null, done = false, log = [], apis = {}, learn = false;
const learn0 = () => !!($("cvt-learn") && $("cvt-learn").checked);
const host = u => { try { return new URL(u).hostname; } catch(e){ return String(u).split(":")[0]; } };
const step = t => { log.push(t); if (log.length > 80) log.shift(); const el = $("cvt-log"); if (el){ el.textContent = log.join("\n"); el.parentNode.hidden = false; } };
const kb = n => n < 1024 ? n + " bytes" : Math.round(n / 1024) + " KB";
// What kind of file is this? Only the first bytes and the type are looked at, never shown.
function kindOf(b64, mime){
  let head = ""; try { head = atob(b64.slice(0, 200)); } catch(e){}
  if (/^%PDF/.test(head)) return "pdf";
  if (/BEGIN:VCALENDAR/.test(head)) return "ics";
  if (/^PK/.test(head)) return "a spreadsheet or Office file";
  if (/<html|<!doctype/i.test(head) || /html/i.test(mime)) return "a web page";
  return (mime || "an unknown type") + " file";
}
const run = code => { try { ref && ref.executeScript({code}); } catch(e){} }; // no callback: works on sites that block eval()
const note = t => run(call(pageNote, t));
function finish(t){ done = true; clearInterval(timer); timer = null; try { ref.close(); } catch(e){} msg(t || "");
  setTimeout(() => { const r = $("rmsg"); if (r) r.scrollIntoView({block: "center", behavior: "smooth"}); }, 1200); }
function open(){
  const p = P(), ic = p.name === "iCrew";
  let url = $("cvt-url").value.trim();
  if (!url){ msg("Type the " + p.name + " address you use to see your roster in a browser, then tap Open."); $("cvt-url").focus(); return; }
  if (!/^https:\/\//i.test(url)) url = "https://" + url.replace(/^[a-z]+:\/\//i, "");
  if (!p.re.test(url)){ msg("Only " + p.name + " addresses (" + p.site + ") can be opened here."); return; }
  put(url); $("cvt-url").value = url;
  const IAB = window.cordova && window.cordova.InAppBrowser;
  if (!IAB){ msg("The sign-in browser isn't available in this build."); return; }
  done = false; log = []; step("Build " + BUILD + (learn0() ? ", learning mode" : "") + ": opened " + p.name);
  msg(ic ? "Sign in to iCrew, then open your roster. CrewVault Test reads the flights from the page by itself and closes iCrew when it's done. If it doesn't, tap Import this roster at the bottom of the page."
    : "Sign in on the airline page. CrewVault Test then reads your duties, training and the pilots on each flight by itself, and closes Crew Access when it's done (it can take a minute).");
  ref = IAB.open(url, "_blank", "location=yes,hideurlbar=no,toolbar=yes,toolbarcolor=#0b1220,closebuttoncolor=#ffffff,closebuttoncaption=Close,navigationbuttoncolor=#ffffff,clearcache=no,clearsessioncache=no,hardwareback=yes,zoom=no,useWideViewPort=yes,footer=no");
  learn = !!($("cvt-learn") && $("cvt-learn").checked); apis = {}; const ap = $("cvt-api"); if (ap) ap.textContent = "";
  const scan = () => { if (!done && ic){ run(call(icrewScript)); return; } if (!done){ if (learn) run("window.__cvLearn=1;window.__cvLearnOnly=1"); run(call(pageReader)); run(call(pageScript)); } };
  // A page that fails to load (often the phone's network not finding the address for a moment) is tried again,
  // up to 3 times, a few seconds apart. Only https pages are retried.
  let tries = 0;
  ref.addEventListener("loadstop", e => { tries = 0; step("Page loaded: " + host(e && e.url)); scan(); });
  ref.addEventListener("loaderror", e => {
    const u = e && e.url; step("Page failed: " + host(u) + " (" + ((e && e.message) || "error") + ")");
    msg("The page couldn't be loaded: " + ((e && e.message) || "check your connection") + ". Check the phone's internet connection, then try again.");
    if (u && /^https:\/\//i.test(u) && tries < 3){ tries++; setTimeout(() => run("location.replace(" + JSON.stringify(u) + ")"), 2500 * tries); }
  });
  const onMsg = e => { if (done) return; const d = (e && e.data) || {};
    if (d.k === "step"){ step(d.v); return; }
    if (d.k === "api"){ if (apis[d.v] === d.s) return; apis[d.v] = d.s; const el = $("cvt-api");
      if (el){ el.textContent = Object.entries(apis).map(([u, sh]) => "▸ " + u + "\n" + sh).join("\n\n"); el.closest("details").hidden = false; }
      step("Recorded: " + d.v); return; }
    if (d.k === "shape"){ if (apis["iCrew page"] === d.v) return; apis["iCrew page"] = d.v; const el = $("cvt-api");
      if (el){ el.textContent = Object.entries(apis).map(([u, sh]) => "▸ " + u + "\n" + sh).join("\n\n"); el.closest("details").hidden = false; }
      step("iCrew page layout recorded (values masked)"); return; }
    if (d.k === "cae"){ const v = d.v || {}, acts = (v.acts || []).length, fl = (v.acts || []).filter(a => a.fn).length, cr = (v.acts || []).filter(a => a.crew).length;
      step("Crew Access data received: " + acts + " activities, " + fl + " flights, crew for " + cr);
      if (!acts || !fl){ step((acts ? "No flights recognised in it" : "No activities in it") + ": using the calendar PDF instead"); run("window.__cvCAEfail=1"); return; }
      finish("Imported your roster straight from Crew Access: " + fl + " flights" + (cr ? ", with the pilots on " + cr : "") + ", plus simulator and other duties. Check them below.");
      window.__roster.loadCAE(v); return; }
    if (learn && (d.k === "peek" || d.k === "file")){ step(d.k === "file" ? "Download received (learning mode: not imported)" : "Page with times seen"); return; }
    if (d.k === "cal"){ const link = String(d.v || "").trim();
      if (!/^(webcals?|https):\/\/\S+$/i.test(link)) return;
      step("Calendar link found (" + host(link.replace(/^webcals?:/i, "https:")) + ")");
      finish("Found your Crew Access calendar link and saved it on this phone. Your roster is being fetched now, and from now on it updates by itself each time you open the app.");
      $("rlink").value = link; $("rlinksave").click();                 // saved like Settings → Save link
      setTimeout(() => { const b = $("rsync"); if (b) b.click(); }, 400);  // and fetched now, shown here
      return; }
    if (d.k === "peek"){ const n = flightsIn(String(d.v || "")); step("Page with times read: " + n + " flights found");
      if (n > 0){ const t = d.v; finish("Imported " + n + " flights from the " + p.name + " page. Check them below."); window.__roster.loadText(t); } }
    else if (d.k === "tap"){ const t = String(d.v || ""), n = flightsIn(t); step("Import tapped: " + n + " flights found");
      if (n > 0){ finish("Imported " + n + " flights from the " + p.name + " page. Check them below."); window.__roster.loadText(t); }
      else { note(ic ? "No flights found on this page. Open your roster (the month or schedule view with flight numbers and times) and tap Import again." : "No flight list on this page. Open the Schedule Summary, or tap the download (↓) button, and it will be imported.");
        if (ic) step("Import tapped, but the page layout wasn't recognised: send the Details to the developer"); } }
    else if (d.k === "file"){ const b64 = d.b64 || "", size = Math.floor(b64.length * 3 / 4), kind = b64 ? kindOf(b64, d.mime) : "an empty file";
      step("Download received: " + (kind === "pdf" ? "PDF" : kind === "ics" ? "calendar file" : kind) + ", " + kb(size));
      if (kind !== "pdf" && kind !== "ics"){
        note(p.name + "'s download was " + kind + " (" + kb(size) + "), not a PDF or calendar file. Try another download option, or open the Schedule Summary.");
        msg(p.name + "'s download was " + kind + ", not a PDF or calendar file."); return; }
      finish("Received your roster from " + p.name + " (" + (kind === "pdf" ? "PDF" : "calendar file") + ", " + kb(size) + "). The result is below.");
      window.__cvShare({b64, name: d.name || "roster", mime: d.mime || ""}); }
    else if (d.k === "fileerr"){ step("Download couldn't be read: " + d.v); note("Couldn't read the downloaded file (" + d.v + "). Open the Schedule Summary instead, or try again."); }
  };
  ref.addEventListener("message", onMsg);
  // A webcal:// link tapped in Crew Access arrives here (the scheme is allowed in capacitor.config.json).
  ref.addEventListener("customscheme", e => { const h = e && e.url; if (h && /^webcals?:/i.test(h)) onMsg({data: {k: "cal", v: h}}); });
  ref.addEventListener("download", e => { if (done || !e || !e.url) return;
    const u = e.url, name = ((e.contentDisposition || "").match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i) || [])[1] || "roster";
    if (!/^(blob:|data:)/i.test(u) && !p.re.test(u)){ note("That download isn't from " + p.name + ", so it wasn't read."); return; }
    step("Download started: " + (/^blob:/.test(u) ? "made in the page" : /^data:/.test(u) ? "data" : host(u)) + (e.mimetype ? ", " + e.mimetype : ""));
    note("Reading the downloaded roster…"); run(call(pageFetch, u, decodeURIComponent(name)));
  });
  ref.addEventListener("exit", () => { clearInterval(timer); timer = null; ref = null;
    if (!done){ step(p.name + " closed"); msg(p.name + " was closed before a roster was imported. What happened is listed under Details: a screenshot of it helps fix this."); } });
  clearInterval(timer); timer = setInterval(scan, 1500);
}

function add(){
  if (!native() || $("cvt-card")) return;
  const at = document.querySelector("#imp .imp-actions"); if (!at) return;
  const p = P(), ic = p.name === "iCrew";
  const card = document.createElement("div");
  card.id = "cvt-card"; card.className = "cvt-card";
  card.innerHTML = ic ? `<b>Sign in to iCrew on this phone</b>
    <p class="foot">For IndiGo pilots. Opens IndiGo's own iCrew sign-in page here. Your ID and password go only to IndiGo: CrewVault Test never sees or keeps them. Once you're signed in, open your roster: CrewVault Test reads the flights on that page, on this phone, and imports them. Nothing is sent anywhere.</p>
    <label class="foot" for="cvt-url">iCrew address</label>
    <input id="cvt-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…">
    <button type="button" class="btn-primary" id="cvt-open">Open iCrew</button>
    <button type="button" class="btn-plain" id="cvt-chrome">Sign-in page not showing? Open in Chrome instead</button>
    <p class="foot" id="cvt-msg" role="status" hidden></p>
    <details class="foot" hidden><summary>Details</summary><pre id="cvt-log" style="white-space:pre-wrap;font:12px/1.4 ui-monospace,monospace;margin:6px 0 0"></pre>
      <pre id="cvt-api" style="white-space:pre-wrap;word-break:break-all;font:11px/1.35 ui-monospace,monospace;margin:8px 0 0;max-height:50vh;overflow:auto"></pre>
      <button type="button" class="btn-plain" id="cvt-copy" style="margin-top:8px">Copy details</button></details>`
  : `<b>Sign in to Crew Access on this phone</b>
    <p class="foot">Opens your airline's own sign-in page here. Your ID, password and Authenticator approval go only to the airline: CrewVault Test never sees or keeps them. Once you're signed in, CrewVault Test finds your Crew Access calendar link and saves it on this phone. From then on your roster updates by itself every time you open the app, with no need to sign in again.</p>
    <label class="foot" for="cvt-url">Crew Access address</label>
    <input id="cvt-url" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…">
    <button type="button" class="btn-primary" id="cvt-open">Open Crew Access</button>
    <button type="button" class="btn-plain" id="cvt-chrome">Sign-in page not showing? Open in Chrome instead</button>
    <p class="foot" id="cvt-msg" role="status" hidden></p>
    <label class="foot cvt-learn"><input type="checkbox" id="cvt-learn"> Learning mode: keep Crew Access open and record how it sends your duties (field names only, every value masked)</label>
    <details class="foot" hidden><summary>Details</summary><pre id="cvt-log" style="white-space:pre-wrap;font:12px/1.4 ui-monospace,monospace;margin:6px 0 0"></pre>
      <pre id="cvt-api" style="white-space:pre-wrap;word-break:break-all;font:11px/1.35 ui-monospace,monospace;margin:8px 0 0;max-height:50vh;overflow:auto"></pre>
      <button type="button" class="btn-plain" id="cvt-copy" style="margin-top:8px">Copy details</button></details>`;
  at.parentNode.insertBefore(card, at);
  $("cvt-url").value = get();
  try { if (!ic && localStorage.getItem("srcdr-callink")) msg("Your calendar link is saved: your roster updates by itself each time you open the app. Open Crew Access only if the link stops working."); } catch(e){}
  $("cvt-open").addEventListener("click", open);
  $("cvt-copy").addEventListener("click", () => { const t = $("cvt-log").textContent + "\n\n" + $("cvt-api").textContent;
    const done2 = () => { if (window.toast) toast("Details copied. Paste them in your message to the developer."); };
    try { navigator.clipboard.writeText(t).then(done2, () => { fallback(); }); } catch(e){ fallback(); }
    function fallback(){ const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done2(); } catch(e){} ta.remove(); } });
  $("cvt-chrome").addEventListener("click", () => { // the phone's own browser: no automatic import there
    const IAB = window.cordova && window.cordova.InAppBrowser; const url = $("cvt-url").value.trim() || p.def;
    if (!p.re.test(url)){ msg("Only " + p.name + " addresses (" + p.site + ") can be opened here."); return; }
    if (IAB) IAB.open(url, "_system");
    msg(ic ? "iCrew opened in Chrome. Sign in there, save or export your roster (PDF or calendar file) if iCrew offers it, then come back and tap Choose file. (The automatic import works only inside this app.)"
      : "Crew Access opened in Chrome. Sign in there, download your Schedule Summary PDF or calendar file, then come back and tap Choose file. (The automatic import works only inside this app.)"); });
}
// iPhone (CrewVault Test web app): a web page can't open Crew Access and read it, so an Apple Shortcut does it.
// The "CrewVault Sync" shortcut runs this script in Safari, on the Crew Access page the pilot is signed in to,
// reads the same data as the Android app (duties, training, the pilots on each flight), and copies it.
// CrewVault Test then takes it from the clipboard. Nothing goes anywhere else; the password is never touched.
function syncScript(){
  // Shortcuts stops a script after a few seconds, so: the first run returns the duties at once and keeps fetching
  // the pilots in the background (saved in this Crew Access tab); a run a minute later returns everything.
  const body = function(){
    var K = 'cvSyncState', B = '__B__';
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
    delete window.__cvReadCAE; (__READER__)(); window.__cvReadCAE();
  };
  return "(function(){try{(" + body.toString().replace("__B__", BUILD).replace("__READER__", pageReader.toString()) + ")();}catch(x){completion('CVCAE1:'+JSON.stringify({err:'The sync script stopped: '+((x&&x.message)||x)+' (on '+location.hostname+')',b:" + JSON.stringify(BUILD) + "}));}})();";
}
// The shortcut fetches this (crewvault.pages.dev/crewvault-test/cvsync.js, made from syncScript when the web copy is built)
// and runs it as: var CVK = "<sync code taken from the clipboard, or empty>"; <this file>. It reads Crew Access like syncScript, then encrypts the result
// on the phone with the sync code (AES-GCM) before the shortcut sends it to the relay, which can't read it.
function syncFile(){
  const wrap = function(){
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
    (function(completion){ __SCRIPT__ })(lock);
  };
  return "// CrewVault Sync (build " + BUILD + "): reads your Crew Access roster in Safari and locks it with your sync code.\n(" +
    wrap.toString().replace("__SCRIPT__", () => syncScript()) + ")();\n";
}
window.__cvSyncFile = syncFile;
// The pilot's sync code: made on this phone, kept on this phone, put into the shortcut when it is added.
const SHORTCUT_URL = "https://www.icloud.com/shortcuts/e390e1e2db8947ccb6ee4c92f230fea9", SYNC_API = "https://roster-relay.sanjay7dudi.workers.dev/sync/";
const SYNC_KEY = "cvt-sync-code";
const te = new TextEncoder(), sha = t => crypto.subtle.digest("SHA-256", te.encode(t));
function syncCode(){
  let c = ""; try { c = localStorage.getItem(SYNC_KEY) || ""; } catch(e){}
  if (!c){ const r = crypto.getRandomValues(new Uint8Array(24)); c = "cvs1-" + btoa(String.fromCharCode(...r)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    try { localStorage.setItem(SYNC_KEY, c); } catch(e){} }
  return c;
}
const hasCode = () => { try { return !!localStorage.getItem(SYNC_KEY); } catch(e){ return false; } };
let takeSync = null, pulling = false, pollUntil = 0;
async function pullSync(){
  if (pulling || !hasCode() || !takeSync || document.hidden) return; pulling = true;
  try {
    const code = syncCode(), id = Array.from(new Uint8Array(await sha("cvsync-id:" + code))).map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
    const r = await fetch(SYNC_API + id, {cache: "no-store"});
    if (r.status !== 200) return;
    const [tag, rid, iv, ct] = (await r.text()).trim().split(".");
    if (tag !== "CVS1" || rid !== id) return;
    const un = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", await sha("cvsync-key:" + code), "AES-GCM", false, ["decrypt"]);
    const text = new TextDecoder().decode(await crypto.subtle.decrypt({name: "AES-GCM", iv: un(iv)}, key, un(ct)));
    pollUntil = 0;
    const opener = document.querySelector("[data-open-import]"); if (opener && !(document.getElementById("imp") || {}).open) opener.click();
    setTimeout(() => takeSync(text, true), 400);
  } catch(e){} finally { pulling = false; }
}
function watchSync(){
  pollUntil = Date.now() + 4 * 60000; pullSync();
}
setInterval(() => { if (Date.now() < pollUntil) pullSync(); }, 6000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && hasCode()) watchSync(); });
function addWeb(){
  if (native() || !window.__cvTestWeb || $("cvt-card")) return;
  const at = document.querySelector("#imp .imp-actions"); if (!at) return;
  if (indigo()){ addWebICrew(at); return; }
  const card = document.createElement("div");
  card.id = "cvt-card"; card.className = "cvt-card";
  card.innerHTML = `<b>Sync from Crew Access on iPhone</b> <small class="foot">build ${BUILD}</small>
    <p class="foot">Reads your duties, training and the pilots on each flight straight from Crew Access, like the Android app, and brings them here by itself. Your ID, password and Authenticator approval stay with the airline: CrewVault never sees them.</p>
    <div id="cvt-setup">
      <p class="foot cvt-h">Set up once (about 1 minute)</p>
      <ol class="foot cvt-steps">
        <li>Tap <b>Set up iPhone sync</b>. Apple's Shortcuts opens.</li>
        <li>Tap <b>Add Shortcut</b>. Nothing to type or paste: the shortcut picks up your sync code by itself the first time it runs.</li>
        <li>In the iPhone's <b>Settings → Apps → Shortcuts → Advanced</b>, turn on <b>Allow Running Scripts</b>.</li>
      </ol>
      <button type="button" class="btn-primary" id="cvt-setup-go">Set up iPhone sync</button>
    </div>
    <p class="foot cvt-h">Each time</p>
    <ol class="foot cvt-steps">
      <li>Tap <b>Open Crew Access in Safari</b> below and sign in. Wait until your roster shows.</li>
      <li>Tap Safari's <b>Share</b> button, then <b>CrewVault Sync</b>. Wait about 25 seconds until it says <i>Roster sent to CrewVault</i>.</li>
      <li>Come back to CrewVault: your duties, training and the pilots on each flight are imported by themselves.</li>
    </ol>
    <button type="button" class="btn-tinted" id="cvt-safari">Open Crew Access in Safari</button>
    <p class="foot" id="cvt-msg" role="status" hidden></p>
    <details class="foot" id="cvt-more"><summary>Sync code and other ways</summary>
      <p>Your sync code locks your roster on the phone before it is sent, and only this CrewVault can unlock it. Keep it to yourself.</p>
      <button type="button" class="btn-tinted" id="cvt-code">Copy my sync code again</button>
      <button type="button" class="btn-tinted" id="cvt-again">Set up the shortcut again</button>
      <p>If the roster doesn't arrive, tap <b>Check now</b>. Or, if your shortcut copies the roster instead, tap <b>Paste from Crew Access</b>.</p>
      <button type="button" class="btn-tinted" id="cvt-check">Check now</button>
      <button type="button" class="btn-tinted" id="cvt-paste">Paste from Crew Access</button>
    </details>
    <details class="foot" hidden><summary>Details</summary><pre id="cvt-log" style="white-space:pre-wrap;font:12px/1.4 ui-monospace,monospace;margin:6px 0 0"></pre>
      <button type="button" class="btn-tinted" id="cvt-copy" style="margin-top:8px">Copy details</button></details>
    <textarea id="cvt-pastebox" class="foot" rows="3" placeholder="If Paste doesn't work: touch and hold here, tap Paste" hidden></textarea>`;
  at.parentNode.insertBefore(card, at);
  const copy = (t, ok) => { const fb = () => { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); ok(); } catch(e){} ta.remove(); };
    try { navigator.clipboard.writeText(t).then(ok, fb); } catch(e){ fb(); } };
  const setup = () => { copy(syncCode(), () => {}); try { localStorage.setItem("cvt-sync-set", "1"); } catch(e){}
    $("cvt-setup").hidden = true; msg("In Shortcuts, tap Add Shortcut. Then come back and tap Open Crew Access in Safari: the shortcut picks up your sync code by itself."); setTimeout(() => window.open(SHORTCUT_URL, "_blank"), 300); };
  $("cvt-setup-go").addEventListener("click", setup);
  $("cvt-again").addEventListener("click", setup);
  $("cvt-code").addEventListener("click", () => copy(syncCode(), () => { if (window.toast) toast("Sync code copied"); }));
  $("cvt-check").addEventListener("click", () => { msg("Checking for a roster from CrewVault Sync…"); watchSync(); setTimeout(() => { if ($("cvt-msg").textContent.startsWith("Checking")) msg("Nothing has arrived yet. Run CrewVault Sync from Safari's Share button on your Crew Access roster, then come back."); }, 5000); });
  try { if (localStorage.getItem("cvt-sync-set")) $("cvt-setup").hidden = true; } catch(e){}
  $("cvt-safari").addEventListener("click", () => { copy(syncCode(), () => {}); window.open(get(), "_blank"); }); // hands the sync code to the shortcut through the clipboard
  $("cvt-copy").addEventListener("click", () => copy($("cvt-log").textContent, () => { if (window.toast) toast("Details copied. Paste them in your message to the developer."); }));
  const take = (text, auto) => {
    text = String(text || "").trim();
    if (/^CVSYNC-NOCODE/.test(text)){ msg("CrewVault Sync didn't get your sync code. Tap Open Crew Access in Safari here (it hands the shortcut your code), then run CrewVault Sync again."); return; }
    if (/__cvReadCAE|cordova_iab/.test(text) && !/^CVCAE1:/.test(text)){ msg("The clipboard holds the sync script itself, not your roster. In Shortcuts, the script must be inside a \"Run JavaScript on Web Page\" action (not a Text action), followed by \"Copy to Clipboard\". Then run CrewVault Sync from Safari's Share button while your Crew Access roster is open."); return; }
    if (!/^CVCAE1:/.test(text)){ msg(text ? "The clipboard doesn't hold a Crew Access sync. Run CrewVault Sync from Safari's Share button on your Crew Access roster first, then tap Paste again." : "The clipboard is empty. Run CrewVault Sync from Safari's Share button on your Crew Access roster first."); return; }
    let o; try { o = JSON.parse(text.slice(7)); } catch(e){ msg("The sync was cut short. Run CrewVault Sync again, then tap Paste."); return; }
    log = []; step("Shortcut sync (build " + (o.b || "?") + ")"); (o.steps || []).forEach(step);
    if (o.err){ msg(o.err); return; }
    const v = o.v || {}, acts = (v.acts || []).length, fl = (v.acts || []).filter(a => a.fn).length, cr = (v.acts || []).filter(a => a.crew).length;
    step("Received: " + acts + " activities, " + fl + " flights, crew for " + cr + (o.part ? " (pilots still being fetched)" : ""));
    if (!acts){ msg("Crew Access sent no duties. Open your roster in Safari, wait for it to show, and run CrewVault Sync again."); return; }
    $("cvt-pastebox").hidden = true; $("cvt-pastebox").value = "";
    msg(o.part
      ? "Imported your duties from Crew Access: " + fl + " flights, plus simulator and other duties" + (cr ? " (pilots so far on " + cr + ")" : "") + ". The pilots' names were still being fetched: run CrewVault Sync again from Safari" + (auto ? " and come back." : ", then tap Paste again.")
      : "Imported your roster from Crew Access: " + fl + " flights" + (cr ? ", with the pilots on " + cr : "") + ", plus simulator and other duties. Check them below.");
    window.__roster.loadCAE(v);
    if (!auto && hasCode()) setTimeout(() => msg($("cvt-msg").textContent + " This came from an old-style CrewVault Sync shortcut, which can't send your roster by itself: delete it in the Shortcuts app, then tap Sync code and other ways → Set up the shortcut again."), 50);
    if (!auto) try { navigator.clipboard.writeText("").catch(() => {}); } catch(e){}   // the crew list doesn't stay on the clipboard
    setTimeout(() => { const r = $("rmsg"); if (r) r.scrollIntoView({block: "center", behavior: "smooth"}); }, 900);
  };
  takeSync = take; if (hasCode()) watchSync();
  $("cvt-paste").addEventListener("click", () => {
    let got = false;
    const box = () => { if (got) return; $("cvt-pastebox").hidden = false; msg("Touch and hold the box below, then tap Paste."); };
    $("cvt-pastebox").hidden = false;
    msg("Reading the clipboard… If a small Paste button appears, tap it.");
    setTimeout(box, 4000);
    try { navigator.clipboard.readText().then(t => { got = true; take(t); }, box); } catch(e){ box(); } });
  $("cvt-pastebox").addEventListener("input", e => { const t = e.target.value; if (t.length > 8) take(t); else if (t.length) msg("That's too short to be a Crew Access sync. Run CrewVault Sync from Safari's Share button first."); });
}
// iPhone, IndiGo: Safari can't be read by a web page, so the pilot copies the iCrew roster page and pastes it here.
// It is read on the phone like Paste roster; nothing is sent anywhere.
function addWebICrew(at){
  const card = document.createElement("div");
  card.id = "cvt-card"; card.className = "cvt-card";
  card.innerHTML = `<b>Import from iCrew on iPhone</b> <small class="foot">build ${BUILD}</small>
    <p class="foot">For IndiGo pilots. Your ID and password stay with IndiGo: CrewVault Test never sees them. The roster you copy is read on this phone only.</p>
    <ol class="foot cvt-steps">
      <li>Tap <b>Open iCrew in Safari</b> and sign in. Open your roster (the month view with flight numbers and times).</li>
      <li>Touch and hold the roster text, tap <b>Select All</b>, then <b>Copy</b>.</li>
      <li>Come back here and tap <b>Paste from iCrew</b>.</li>
    </ol>
    <button type="button" class="btn-primary" id="cvt-paste">Paste from iCrew</button>
    <button type="button" class="btn-tinted" id="cvt-safari">Open iCrew in Safari</button>
    <p class="foot" id="cvt-msg" role="status" hidden></p>
    <textarea id="cvt-pastebox" class="foot" rows="3" placeholder="If Paste doesn't work: touch and hold here, tap Paste" hidden></textarea>`;
  at.parentNode.insertBefore(card, at);
  $("cvt-safari").addEventListener("click", () => { window.open(get(), "_blank"); });
  const take = text => { text = String(text || "");
    if (!text.trim()){ msg("The clipboard is empty. In iCrew, select all of your roster and copy it first."); return; }
    const n = flightsIn(text);
    if (!n){ msg("No flights found in what you copied. Open your roster in iCrew (the view with flight numbers, stations and times), select all, copy, and tap Paste again."); return; }
    $("cvt-pastebox").hidden = true; $("cvt-pastebox").value = "";
    msg("Imported " + n + " flights from iCrew. Check them below."); window.__roster.loadText(text);
    try { navigator.clipboard.writeText("").catch(() => {}); } catch(e){}
    setTimeout(() => { const r = $("rmsg"); if (r) r.scrollIntoView({block: "center", behavior: "smooth"}); }, 900); };
  $("cvt-paste").addEventListener("click", () => {
    let got = false; const box = () => { if (got) return; $("cvt-pastebox").hidden = false; msg("Touch and hold the box below, then tap Paste."); };
    msg("Reading the clipboard… If a small Paste button appears, tap it."); setTimeout(box, 4000);
    try { navigator.clipboard.readText().then(t => { got = true; take(t); }, box); } catch(e){ box(); } });
  $("cvt-pastebox").addEventListener("input", e => { if (e.target.value.length > 20) take(e.target.value); });
}
// First open of the test app: after the airline, ask the rank, then Line Captain or Trainer (Senior Commander, Commander).
// The answers are set with the app's own rank and role buttons, so everything else follows as if chosen in Settings.
function ask(title, text, opts, done){
  const d = document.createElement("dialog"); d.className = "al-dlg cvt-ask";
  d.innerHTML = `<h2></h2><p></p><div class="al-btns"></div>`;
  d.querySelector("h2").textContent = title; d.querySelector("p").textContent = text;
  const box = d.querySelector(".al-btns");
  for (const o of opts){ const b = document.createElement("button"); b.type = "button"; b.textContent = o.label; b.dataset.v = o.v; box.appendChild(b); }
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; d.close(); d.remove(); done(b.dataset.v); });
  d.addEventListener("cancel", e => e.preventDefault()); // an answer is needed
  document.body.appendChild(d); d.showModal();
}
// Then a photo (or PDF) of the salary contract, read on the phone by the annexure reader, as on the Calculator page.
function onboard(){
  try { if (localStorage.getItem("cvt-onboarded")) return; } catch(e){}
  if (/[?&](restore|add|moved)=1/.test(location.search)) return; // moving from the old address: the restored data brings these answers
  const C = window.__contract || {};
  const airline = () => C.airline ? C.airline() || "aix" : "aix";
  const builtIn = () => C.builtIn ? C.builtIn(airline()) : airline() === "aix" || airline() === "ai";
  const mark = msg => { try { localStorage.setItem("cvt-onboarded", "1"); } catch(e){} if (window.toast) toast(msg || "All set. You can change your airline, rank and role in Settings."); };
  const pick = () => { // the file picker must open straight from the tap
    const f = $("ax-file"); if (f) f.click();
    location.hash = "#calc";
    mark("Reading happens on this phone. Check each pay item on the Calculator page when it's done.");
  };
  const ownContract = () => ask("Upload your salary contract", "Take clear, straight photos of your salary annexure (several pages at once is fine), or choose its PDF. It is read on this phone: the picture is not uploaded or saved. CrewVault then fills in your pay items for you to check.",
      [{label: "Choose photos or PDF", v: "pick"}, {label: "Later", v: "later"}], v => {
        if (v === "pick") pick(); else mark("All set. Add your contract any time on the Calculator page."); });
  const contract = rankName => {
    if (builtIn()){
      const al = airline() === "ai" ? "Air India" : "Air India Express";
      ask("Your salary contract", `${al} pay figures${rankName ? " for " + rankName + "s" : ""} are built in. You can also read your own salary annexure from a photo or PDF and work out your pay from it instead. It is read on this phone: nothing is uploaded or saved.`,
        [{label: "Use the built-in figures", v: "built"}, {label: "Read my contract (photo or PDF)", v: "own"}], v => {
          if (v !== "own"){ mark(); return; }
          if (C.setOwn) C.setOwn(true); pick(); });
      return;
    }
    ask("Upload your salary contract", "Take clear, straight photos of your salary annexure (several pages at once is fine), or choose its PDF. It is read on this phone: the picture is not uploaded or saved. CrewVault then fills in your pay items for you to check.",
      [{label: "Choose photos or PDF", v: "pick"}, {label: "Later", v: "later"}], v => {
        if (v === "pick") pick(); else mark("All set. Add your contract any time on the Calculator page."); });
  };
  // The rank, from one grouped list: "Choose your rank", Pilots, then Cabin crew where the airline has them.
  const pickRank = done => {
    const RK = window.__ranks, a = airline();
    if (RK.free && RK.free(a)){ // IndiGo and Others: Pilot or Cabin crew, then the rank as they write it
      const d = document.createElement("dialog"); d.className = "al-dlg cvt-ask cvt-rank";
      d.innerHTML = `<h2>What's your rank?</h2><p>You can change it later in Settings.</p><div class="seg wide cvt-kind" role="radiogroup" aria-label="I am"><button type="button" role="radio" data-k="pilot" aria-checked="false">Pilot</button><button type="button" role="radio" data-k="cabin" aria-checked="false">Cabin crew</button></div><input id="cvt-rk-txt" class="cvt-rk-sel" type="text" maxlength="60" autocomplete="off" placeholder="Write your rank, e.g. Captain" aria-label="Rank"><div class="al-btns"><button type="button" id="cvt-rk-go" disabled>Continue</button></div>`;
      let kind = "", txt = d.querySelector("#cvt-rk-txt"), btn = d.querySelector("#cvt-rk-go");
      const ok = () => { btn.disabled = !(kind && txt.value.trim()); };
      d.querySelector(".cvt-kind").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; kind = b.dataset.k;
        d.querySelectorAll(".cvt-kind button").forEach(x => x.setAttribute("aria-checked", x === b)); txt.placeholder = kind === "cabin" ? "Write your rank, e.g. Cabin Crew" : "Write your rank, e.g. Captain"; ok(); txt.focus(); });
      txt.addEventListener("input", ok);
      btn.addEventListener("click", () => { if (btn.disabled) return; d.close(); d.remove(); RK.freeApply(kind, txt.value); done(kind === "cabin" ? "cc-free" : "free", txt.value.trim()); });
      d.addEventListener("cancel", e => e.preventDefault());
      document.body.appendChild(d); d.showModal(); return;
    }
    const d = document.createElement("dialog"); d.className = "al-dlg cvt-ask cvt-rank";
    d.innerHTML = `<h2>What's your rank?</h2><p></p><select id="cvt-rk" class="cvt-rk-sel" aria-label="Rank">${RK.options(a, "")}</select><div class="al-btns"><button type="button" id="cvt-rk-go" disabled>Continue</button></div>`;
    d.querySelector("p").textContent = builtIn() ? "Pilots: CrewVault uses it for your pay rates. You can change it later in Settings." : "You can change it later in Settings.";
    const sel = d.querySelector("select"), btn = d.querySelector("#cvt-rk-go");
    sel.addEventListener("change", () => { btn.disabled = !sel.value; });
    btn.addEventListener("click", () => { if (!sel.value) return; const v = sel.value; d.close(); d.remove(); RK.apply(a, v); done(v); });
    d.addEventListener("cancel", e => e.preventDefault()); // an answer is needed
    document.body.appendChild(d); d.showModal();
  };
  const go = () => {
    if (window.__cvRestoring) return; // restoring from the old address instead
    if (!window.__ranks){ contract(); return; }
    // After the rank: the base (for Flight & Leave Swap), then the contract.
    const baseThen = f => window.__cvBase && !window.__cvBase.get() ? window.__cvBase.ask(() => setTimeout(f, 250)) : f();
    pickRank((v, typed) => {
      const RK = window.__ranks, R = (window.Engine && window.Engine.RANKS) || {}, name = typed || RK.name(airline(), v);
      if (RK.isCabin(v)){ baseThen(ownContract); return; } // cabin crew pay isn't built in: from their own contract
      if (!builtIn() || !R[v] || !R[v].trainer){ baseThen(() => contract(name)); return; }
      ask("Line Captain or Trainer?", "Trainer covers TRI, TRE, LTC and DE. It adds training hours (simulator duties and training flights are ticked as Training by themselves) and your monthly trainer allowance.",
        [{label: "Line Captain", v: "line"}, {label: "Trainer (TRI, TRE, LTC, DE)", v: "trainer"}], s2 => {
          const sb = document.querySelector(`#sub button[data-sub="${s2}"]`); if (sb) sb.click();
          try { localStorage.setItem("aix-sc-sub", s2); } catch(e){} baseThen(() => contract(name)); });
    });
  };
  const al = $("al-dlg");
  if (al && al.open) al.addEventListener("close", () => setTimeout(go, 250), {once: true}); else setTimeout(go, 400);
}
// Android test app: a newer test build on crewvault.pages.dev? Say so on Home, with a Download button.
// (An APK installed by hand is never updated by the phone itself.) Only the build number is fetched: nothing is sent.
const APK_URL = "https://crewvault.pages.dev/CrewVault-Test.apk", BUILD_URL = "https://crewvault.pages.dev/crewvault-test/build.json";
function updateCheck(manual){
  if (!/^\d+$/.test(BUILD)) return;
  const say = t => { const v = $("ver-state"); if (v) v.textContent = t; };
  if (manual) say("Checking for updates…");
  fetch(BUILD_URL + "?t=" + Date.now(), {cache: "no-store"}).then(r => r.ok ? r.json() : null).then(j => {
    const n = j && +j.build;
    if (!n){ say("Couldn't check for updates. Try again later."); return; }
    if (n <= +BUILD){ say("You have the latest test build."); if (manual && window.toast) window.toast("You have the latest version"); return; }
    say("New test build " + n + " is available. Download it from the card on Home.");
    if (manual){ try { sessionStorage.removeItem("cvt-upd-later"); } catch(e){} const old = $("cvt-upd"); if (old) old.remove(); window.__cvUpdShown = 0; }
    if (window.__cvUpdShown || $("cvt-upd")) return;
    try { if (sessionStorage.getItem("cvt-upd-later") === String(n)) return; } catch(e){}
    window.__cvUpdShown = 1;
    const c = document.createElement("div"); c.id = "cvt-upd"; c.className = "card mv-card"; c.setAttribute("role", "status");
    c.innerHTML = `<img src="cv-icon-180.png" width="52" height="52" alt=""><div><b></b><p></p><div class="mv-btns">
      <button type="button" class="btn-tinted" id="cvt-upd-go">Download build ${n}</button><button type="button" class="pill" id="cvt-upd-x">Later</button></div></div>`;
    c.querySelector("b").textContent = "New test build " + n + " available";
    c.querySelector("p").textContent = "You have build " + BUILD + ". Download the new one, then tap Install when Android asks. Your data stays as it is.";
    const home = $("v-home"); if (!home) return; const at = home.querySelector(".card"); if (at && at.parentNode) at.parentNode.insertBefore(c, at); else home.prepend(c);
    $("cvt-upd-go").addEventListener("click", () => { const IAB = window.cordova && window.cordova.InAppBrowser;
      if (IAB) IAB.open(APK_URL, "_system"); else window.open(APK_URL, "_blank");
      c.querySelector("p").textContent = "The download opened in your browser. When it finishes, open it and tap Install (allow installing from the browser if Android asks)."; });
    $("cvt-upd-x").addEventListener("click", () => { try { sessionStorage.setItem("cvt-upd-later", String(n)); } catch(e){} c.remove(); });
    if (manual && location.hash !== "#home") location.hash = "#home";
  }).catch(() => say(navigator.onLine === false ? "You're offline. Connect to check for updates." : "Couldn't check for updates. Try again later.")); // try again next time
}
window.__cvNativeCheck = manual => { if (native()) updateCheck(manual); };
function start(){
  const web = !native() && !!window.__cvTestWeb; // the CrewVault Test web copy (iPhone / browser)
  if (!native() && !web) return;
  document.documentElement.classList.add("cvt");
  try { localStorage.setItem("cv-test-noreport", "1"); } catch(e){} // test app: no error reports
  const b = document.createElement("div"); b.className = "cvt-banner"; b.textContent = "CrewVault TEST " + (web ? "web app" : "app (Android)") + " · build " + BUILD + " · not a release"; document.body.prepend(b);
  const put = web ? addWeb : add; put(); // the card follows the airline: iCrew for IndiGo, Crew Access for the others
  let was = indigo(); const redo = () => { if (indigo() === was) return; was = indigo(); const c = $("cvt-card"); if (c) c.remove(); put(); };
  document.addEventListener("change", e => { if (e.target && e.target.id === "airline") setTimeout(redo, 0); }, true);
  document.addEventListener("click", () => setTimeout(redo, 50), true);
  onboard();
  if (!web){ updateCheck(); document.addEventListener("visibilitychange", () => { if (!document.hidden) updateCheck(); }); }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
