// CrewVault Sync (build live): reads your Crew Access roster in Safari and locks it with your sync code.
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
    var K = 'cvSyncState', B = 'live';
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
})(); window.__cvReadCAE();
  })();}catch(x){completion('CVCAE1:'+JSON.stringify({err:'The sync script stopped: '+((x&&x.message)||x)+' (on '+location.hostname+')',b:"live"}));}})(); })(lock);
  })();
