// CrewVault Test (Android only): fill your sectors into the DGCA eGCA e-Logbook ("Current Entry").
// eGCA has no upload link for apps, so its own site opens inside the app. You sign in there yourself: your eGCA ID,
// password and OTP go only to eGCA's page, and CrewVault never sees, stores or sends them. On eGCA's entry page a
// CrewVault bar at the bottom fills the form with one sector at a time. It never presses Submit or Save: you check the
// entry and submit it on eGCA yourself, then tap Mark sent. Only pages on dgca.gov.in are touched, and never a page
// with a password box.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const URL_KEY = "cv-egca-url", SENT_KEY = "cv-egca-sent", LAYOUT_KEY = "cv-egca-layout";
const DEF_URL = "https://www.dgca.gov.in/digigov-portal/";
const DGCA = /^https:\/\/([a-z0-9-]+\.)*dgca\.gov\.in(\/|$)/i;
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const native = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const getJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch(e){ return d; } };
const putJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
const hm = m => { m = Math.round(m || 0); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const day = d => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const sent = () => getJ(SENT_KEY, {});
let SHOW_SENT = false, ref = null, timer = null, IDX = 0, QUEUE = [];

// The period to upload (at most 31 days at a time, like Wingman, so nothing is entered twice by mistake).
const ymd = t => new Date(t).toISOString().slice(0, 10);
let FROM = "", TO = "";
function period(all){
  const S = sent(), unsent = all.filter(r => !S[r.key]).map(r => r.d).sort();
  if (!TO) TO = ymd(Date.now());
  if (!FROM) FROM = unsent.length ? unsent[0] : ymd(Date.now() - 30 * 864e5);
  if (Date.parse(TO) - Date.parse(FROM) > 30 * 864e5) TO = ymd(Date.parse(FROM) + 30 * 864e5);
}
const inPeriod = r => r.d >= FROM && r.d <= TO;
// The checks before upload: what eGCA's form needs, no sector twice, and times that add up.
function checks(list){
  const S = sent(), m = s => { const x = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return x ? +x[1] * 60 + +x[2] : -1; };
  const timing = r => { const a = m(r.atd), b = m(r.ata); if (a < 0 || b < 0 || !r.block) return true; let d = b - a; if (d < 0) d += 1440; return Math.abs(d - r.block) > 5; };
  const c = [
    ["All mandatory fields filled", list.filter(r => !r.reg || !r.type || !r.fromI || !r.toI || !r.atd || !r.ata).length, "missing registration, type, airport or times"],
    ["Landings marked", list.filter(r => r.ld == null && r.ln == null).length, "without landings marked"],
    ["No sector marked sent already", list.filter(r => S[r.key]).length, "already marked sent"],
    ["No timing errors", list.filter(timing).length, "where departure, arrival and block time don't add up"]];
  return c.map(([t, n, why]) => ({t, n, why, ok: !n}));
}
// Sectors eGCA can still take by Current Entry: the last 6 months up to today, newest first.
function rows(){
  if (!window.CVLog || !window.CVLog.egcaRows) return [];
  const t = new Date(), today = t.toISOString().slice(0, 10), from = new Date(t.getFullYear(), t.getMonth() - 6, t.getDate()).toISOString().slice(0, 10);
  return window.CVLog.egcaRows().filter(r => r.d >= from && r.d <= today).reverse();
}
const missing = r => [r.ld == null && r.ln == null && "landings", !r.fromI && r.from, !r.toI && r.to, !r.reg && "registration", !r.atd && "times"].filter(Boolean);

// eGCA IDs other pilots shared in CrewVault: matched to a sector by flight number, day (India time, or the UTC day) and name.
const toks = n => String(n || "").toUpperCase().replace(/[^A-Z]+/g, " ").split(" ").filter(w => w.length > 1 && !/^(CAPT|CAPTAIN|FO|SFO|MR|MRS|MS|DR)$/.test(w));
const sameName = (a, b) => { const x = toks(a), y = toks(b), sh = x.filter(w => y.includes(w)).length; return sh >= 2 || (sh === 1 && x.length === 1 && y.length === 1); };
let SHARED = null, SHARED_AT = 0, SHARED_NOTE = "", FIND = {};
async function shared(){
  const A = window.__cvAccount; if (!A || !A.crewEgca || Date.now() - SHARED_AT < 10 * 60e3) return;
  SHARED_AT = Date.now(); const r = await A.crewEgca(); SHARED = r.list || []; SHARED_NOTE = r.note || "";
  let n = 0; const dayAfter = d => new Date(Date.parse(d + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  for (const row of rows().filter(x => !x.otherId && x.other)){
    const m = SHARED.find(p => (p.day === row.d || p.day === dayAfter(row.d)) && String(p.flight || "").replace(/\s+/g, "").toUpperCase() === String(row.fno || "").replace(/\s+/g, "").toUpperCase() && (sameName(p.crewName, row.other) || sameName(p.name, row.other)));
    if (m){ window.CVLog.learnId(row.key, m.egca); n++; } }
  render(); if (n && window.toast) toast(`Filled ${n} eGCA ${n === 1 ? "ID" : "IDs"} shared by pilots in CrewVault.`);
}
async function find(key, name){
  const A = window.__cvAccount; FIND = {key, busy: true}; render();
  try { const res = await A.searchEgca(name); const hit = res.filter(x => sameName(x.name, name));
    if (hit.length === 1){ window.CVLog.learnId(key, hit[0].egca); FIND = {}; if (window.toast) toast(`Found ${hit[0].name}'s eGCA ID.`); }
    else FIND = {key, res: hit.length ? hit : res, note: res.length ? "" : `No pilot named ${name} shares an eGCA ID in CrewVault yet.`}; }
  catch(e){ FIND = {key, note: e.message}; }
  render();
}
function render(){
  const box = $("eg-box"); if (!box) return;
  if (SHARED === null) shared().catch(() => {});
  const all = rows(), S = sent(); period(all);
  const inP = all.filter(inPeriod), list = inP.filter(r => SHOW_SENT || !S[r.key]), nSent = inP.filter(r => S[r.key]).length;
  const n = $("sc-egca-n"), todo = all.filter(r => !S[r.key]).length; if (n){ n.textContent = todo; n.hidden = !todo; }
  box.hidden = !all.length; if (!all.length) return;
  const CK = checks(inP.filter(r => !S[r.key]));
  const url = (() => { try { return localStorage.getItem(URL_KEY) || DEF_URL; } catch(e){ return DEF_URL; } })();
  box.innerHTML = `<h2 class="group-h">Upload to eGCA</h2>
  <div class="card eg-card">
   <p class="foot top">Mark the landings on each sector, then tap <b>Open eGCA</b>. Sign in on eGCA's own page (you type the OTP), open E-Log Book, Fill E-Log Book. On the entry type page, Fill picks Scheduled and Current entry; press Next. A CrewVault bar at the bottom fills one sector at a time. Check it and press Submit on eGCA yourself: CrewVault never submits. Times are UTC.</p>
   <div class="list fields"><div class="field"><label for="eg-url">eGCA address</label><div class="ctl"><input id="eg-url" autocomplete="off" inputmode="url" value="${esc(url)}"></div></div>
    ${native() ? `<div class="field"><label for="eg-uid">Your eGCA ID</label><div class="ctl"><input id="eg-uid" autocomplete="username" autocapitalize="characters" placeholder="e.g. IPLTM2020012345" value="${esc(CRED_ID)}"></div></div>
    <div class="field"><label for="eg-pw">eGCA password</label><div class="ctl"><input id="eg-pw" type="password" autocomplete="current-password" placeholder="${HAS_PW ? "Saved on this phone" : "Saved on this phone only"}"></div></div>` : ""}
    <div class="field"><label for="eg-op">Operator on eGCA</label><div class="ctl"><input id="eg-op" data-set="cv-egca-op" autocomplete="off" placeholder="Air India Express" value="${esc(setting("cv-egca-op"))}"></div></div>
    ${verifierFields()}</div>
   <div class="lb-dates"><label>Start date<input type="date" id="eg-from" value="${esc(FROM)}"></label><label>End date<input type="date" id="eg-to" value="${esc(TO)}"></label></div>
   ${native() ? `<div class="imp-actions set-link"><button type="button" class="btn-tinted" id="eg-savecred">Save sign-in</button>${HAS_PW ? `<button type="button" class="btn-tinted danger" id="eg-clrcred">Remove sign-in</button>` : ""}</div>
   <p class="foot">Your eGCA password stays on this phone, locked by Android's Keystore. It isn't backed up or sent to CrewVault. eGCA's captcha and OTP are yours to type, and so are the Undertaking tick and Submit.</p>` : ""}
   <p class="foot">Up to 31 days at a time, so no flight is entered twice.</p>
   <div class="list eg-ck">${CK.map(c => `<div class="row"><span class="row-main"><span class="${c.ok ? "eg-ok" : "eg-miss"}">${c.ok ? "✓" : "✗"} ${esc(c.t)}</span>${c.ok ? "" : `<small>${c.n} ${c.n === 1 ? "sector" : "sectors"} ${esc(c.why)}</small>`}</span></div>`).join("")}</div>
   ${native() ? `<div class="imp-actions"><button type="button" class="btn-primary" id="eg-flow-go">Start eGCA Upload</button><button type="button" class="btn-tinted" id="eg-open">Open eGCA with ${inP.filter(r => !S[r.key]).length} ${inP.filter(r => !S[r.key]).length === 1 ? "sector" : "sectors"}</button></div>` : `<ol class="foot eg-how"><li>Tap <b>Copy sectors for eGCA</b>.</li><li>Tap <b>Open eGCA in Safari</b>, sign in (you type the OTP) and open E-Log Book, Fill E-Log Book.</li><li>Tap Safari's <b>Share</b> button, then <b>CrewVault Sync</b> (the same shortcut as the roster sync). The CrewVault bar appears at the bottom; if it asks, tap <b>Paste sectors</b>.</li></ol>
   <div class="imp-actions"><button type="button" class="btn-primary" id="eg-copy">Copy ${inP.filter(r => !S[r.key]).length} sectors for eGCA</button><a class="btn-tinted" id="eg-safari" href="${esc(url)}" target="_blank" rel="noopener">Open eGCA in Safari</a></div>`}
   <p class="foot lb-msg" id="eg-msg" role="status" aria-live="polite"></p>
   ${SHARED_NOTE ? `<p class="foot">${esc(SHARED_NOTE)}</p>` : ""}
  </div>
  <div class="list eg-list">${list.length ? list.map(r => { const m = missing(r), done = !!S[r.key];
    const land = (v, k, lab) => `<button type="button" class="eg-ld${v ? " on" : ""}" data-ld="${k}" data-k="${esc(r.key)}">${lab}</button>`;
    return `<div class="row eg-row${done ? " eg-done" : ""}"><span class="row-main">
      <span><b>${esc(day(r.d))}</b> ${esc(r.fno)} ${esc(r.from)}–${esc(r.to)} <small>${esc(r.atd)}–${esc(r.ata)} UTC · ${hm(r.block)}${r.role ? " · " + esc(r.role) : ""}</small></span>
      <small>${r.other ? esc(r.other) + (r.otherId ? " · " + esc(r.otherId) : " · eGCA ID not added") : "Other pilot not known"}${!r.otherId && r.other && window.__cvAccount && window.__cvAccount.searchEgca ? ` <button type="button" class="linkish" data-find="${esc(r.key)}" data-nm="${esc(r.other)}">${FIND.key === r.key && FIND.busy ? "Searching…" : "Find in CrewVault"}</button>` : ""}</small>
      ${FIND.key === r.key && !FIND.busy ? `<span class="eg-find">${FIND.note ? `<small>${esc(FIND.note)}</small>` : ""}${(FIND.res || []).map(x => `<button type="button" class="eg-ld" data-use="${esc(r.key)}" data-id="${esc(x.egca)}">${esc(x.name)}${x.airline ? " · " + esc(x.airline) : ""} · ${esc(x.egca)}</button>`).join("")}</span>` : ""}
      <span class="eg-lds">${land(r.ld === 1 && !r.ln, "d", "Day landing")}${land(r.ln === 1 && !r.ld, "n", "Night landing")}${land(r.ld === 0 && r.ln === 0, "x", "No landing")}</span>
      <small class="${m.length ? "eg-miss" : "eg-ok"}">${done ? "Marked sent on " + esc(S[r.key]) : m.length ? "Missing: " + esc(m.join(", ")) : "Ready to fill"}</small>
    </span><span class="eg-acts"><button type="button" class="btn-tinted eg-ed" data-ed="${esc(r.key)}">Edit</button><button type="button" class="btn-tinted eg-ed" data-sent="${esc(r.key)}">${done ? "Not sent" : "Sent"}</button></span></div>`; }).join("")
    : `<p class="foot">Every sector of the last 6 months is marked sent.</p>`}</div>
  <div class="list rv-del">${nSent ? `<button type="button" class="row link" id="eg-showsent"><span class="row-main">${SHOW_SENT ? "Hide" : "Show"} sectors marked sent (${nSent})</span></button>` : ""}</div>
  <details class="disclosure pf-box" id="eg-lay-box"${getJ(LAYOUT_KEY, null) ? "" : " hidden"}><summary><span class="pf-sum"><span>eGCA form layout</span><small>The field names CrewVault saw, no values</small></span></summary>
   <div class="pf-in"><pre class="eg-lay" id="eg-lay">${esc((getJ(LAYOUT_KEY, []) || []).join("\n"))}</pre>
   <p class="foot">If a field wasn't filled, copy this list and send it to the developer, so the bar learns that field.</p>
   <div class="imp-actions"><button type="button" class="btn-tinted" id="eg-lay-copy">Copy</button></div></div></details>`;
}

// Your own eGCA sign-in, on this phone only, locked in the Android Keystore (never in the backup or on a server).
const SEC = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CVSecure;
let CRED_ID = (() => { try { return localStorage.getItem("cv-egca-login") || ""; } catch(e){ return ""; } })(), HAS_PW = (() => { try { return localStorage.getItem("cv-egca-haspw") === "1"; } catch(e){ return false; } })();
async function loadCred(){ const S = SEC(); if (!S || !CRED_ID || !HAS_PW) return null; try { const r = await S.load({key: "egca-pw"}); return r && r.value ? {id: CRED_ID, pw: r.value} : null; } catch(e){ return null; } }
async function saveCred(){
  const S = SEC(), id = ($("eg-uid").value || "").trim().toUpperCase(), pw = $("eg-pw").value;
  if (!S){ msg("Saving the sign-in needs the CrewVault Test Android app."); return; }
  if (!id){ msg("Enter your eGCA ID."); return; }
  try { localStorage.setItem("cv-egca-login", id); } catch(e){} CRED_ID = id;
  if (pw){ try { await S.save({key: "egca-pw", value: pw}); HAS_PW = true; localStorage.setItem("cv-egca-haspw", "1"); } catch(e){ msg("Couldn't save the password on this phone."); return; } }
  $("eg-pw").value = ""; render(); msg(HAS_PW ? "Saved on this phone. eGCA's sign-in is filled for you; you type the captcha and the OTP." : "eGCA ID saved.");
}
async function clearCred(){ const S = SEC(); try { if (S) await S.clear({key: "egca-pw"}); localStorage.removeItem("cv-egca-haspw"); localStorage.removeItem("cv-egca-login"); } catch(e){} CRED_ID = ""; HAS_PW = false; render(); msg("Your eGCA sign-in was removed from this phone."); }
function msg(t){ const m = $("eg-msg"); if (m) m.textContent = t || ""; }
const run = code => { try { ref && ref.executeScript({code}); } catch(e){} };
const call = (fn, ...a) => `(${fn.toString()})(${a.map(x => JSON.stringify(x)).join(",")});`;

// One sector, worded and formatted for eGCA's form.
const OPS = {ai: "Air India", aix: "Air India Express", akasa: "Akasa", indigo: "IndiGo"};
// eGCA's "Authorized Person for Verification" roles, as its list shows them.
const VROLES = ["Instructor", "eLog Book Verifier", "Accountable Manager", "Examiner", "Quality Manager", "Continuing Airworthiness Manager", "Director Flight Operations",
  "Document Verifier", "Maintenance Manager", "Safety Manager", "CFI", "Deputy CFI", "Chief of Training", "Chief of Pilot Trainer", "Operation Officer/Manager", "Others", "CGI", "FATA", "SFI", "GI", "CI", "FOI"];
const airlineNow = () => { try { return window.__contract && window.__contract.airline() || "aix"; } catch(e){ return "aix"; } };
// Air India Express's verifier names (from egca-verifiers.js, in the Android app only).
const vList = role => { const V = window.__cvEgcaVerifiers; return V && airlineNow() === "aix" && V.aix && V.aix[role] || null; };
const AUTO = "auto"; // the PIC or FO eLogbook verifier, by your seat on each sector
const vRole = () => setting("cv-egca-vrole") || (vList("eLog Book Verifier") ? "eLog Book Verifier" : "");
const vNameSet = () => setting("cv-egca-vname") || (vList(vRole()) ? AUTO : "");
function vNameFor(role){ const v = vNameSet(); if (v !== AUTO) return v;
  const L = vList(vRole()) || [], m = L.find(x => x.seat === (role === "Co-pilot" ? "Co-pilot" : "PIC")); return m ? m.name + " " + m.id : ""; }
const verifierOk = () => !!(vRole() && vNameSet());
function verifierFields(){
  const r = vRole(), L = vList(r), n = vNameSet();
  return `<div class="field"><label for="eg-vr">Verifier role</label><div class="ctl"><select id="eg-vr" data-set="cv-egca-vrole"><option value="">Choose</option>${VROLES.map(x => `<option${x === r ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></div></div>
    <div class="field"><label for="eg-vn">Verifier</label><div class="ctl">${L ? `<select id="eg-vn" data-set="cv-egca-vname"><option value="${AUTO}"${n === AUTO ? " selected" : ""}>By my seat: IX PIC or IX FO verifier</option>${L.map(x => `<option value="${esc(x.name + " " + x.id)}"${n === x.name + " " + x.id ? " selected" : ""}>${esc(x.name)} (${esc(x.id)})</option>`).join("")}</select>`
      : `<input id="eg-vn" data-set="cv-egca-vname" autocomplete="off" placeholder="Name as eGCA lists it" value="${esc(n === AUTO ? "" : n)}">`}</div></div>`;
}
const setting = k => { try { return localStorage.getItem(k) || ""; } catch(e){ return ""; } };
function payload(r){
  const [y, m, d] = r.d.split("-"), dmy = x => `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(0, 4)}`;
  const arr = r.ata && r.atd && r.ata < r.atd ? new Date(Date.parse(r.d + "T00:00:00Z") + 864e5).toISOString().slice(0, 10) : r.d; // lands after midnight UTC
  const night = Math.min(r.night || 0, r.block || 0), dayM = (r.block || 0) - night;
  const al = (() => { try { return window.__contract && window.__contract.airline() || "aix"; } catch(e){ return "aix"; } })();
  return {key: r.key, label: `${day(r.d)} ${r.fno} ${r.from}–${r.to}`, iso: r.d, dmy: `${d}/${m}/${y}`, admy: dmy(arr), fno: r.fno, type: r.type, reg: r.reg,
    op: setting("cv-egca-op") || OPS[al] || "", fromA: r.from, toA: r.to, lands: r.ld == null && r.ln == null ? "" : String((r.ld || 0) + (r.ln || 0)),
    shift: !night ? "Day" : !dayM ? "Night" : "Both", dayDur: dayM ? hm(dayM) : "", nightDur: night ? hm(night) : "",
    vRole: vRole(), vName: vNameFor(r.role),
    from: r.fromI || r.from, to: r.toI || r.to, atd: r.atd, ata: r.ata, block: hm(r.block), night: r.night ? hm(r.night) : "",
    ins: r.ins ? hm(r.ins) : "", ifa: r.ifa ? hm(r.ifa) : "", role: r.role, other: r.other, otherId: r.otherId,
    ld: r.ld == null ? "" : String(r.ld), ln: r.ln == null ? "" : String(r.ln)};
}

// What runs inside eGCA's page: a bar at the bottom with the current sector, ‹ › to move, Fill and Mark sent.
// Fill puts each value in the field whose label matches it, marks the filled fields green and lists what it couldn't
// place (tap one to copy it). Never on a page with a password box, never outside dgca.gov.in, never presses a button.
function pageBar(q, idx, cred, opts){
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
}

// ---- eGCA Upload, Wingman style: sign-in, OTP, conditions, dates, checks, confirm and upload, all on CrewVault screens ----
// eGCA's own site does the work out of sight in the app's browser. Its captcha and OTP are shown here for you to type.
// Each sector is submitted only after you tick eGCA's Undertaking for that sector on the Confirm screen.
const LOGIN_URL = "https://dgca.gov.in/digigov-portal/jsp/dgca/common/login.jsp";
const UNDERTAKING = "I hereby undertake that the entries made herein above are true and correct to the best of my knowledge and exactly as per the actual flying undertaken by me. I also undertake that I am liable to be punished for furnishing wrong/incorrect information under the relevant provisions of Aircraft Rules, 1937.";
let FL = null, OPTS = {}, FCRED = null;
function flowEl(){
  let d = $("eg-flow"); if (d) return d;
  d = document.createElement("dialog"); d.id = "eg-flow"; d.className = "fd eg-flow"; d.innerHTML = `<div id="eg-fl-in"></div>`; document.body.appendChild(d);
  d.addEventListener("click", flowClick); d.addEventListener("cancel", e => { e.preventDefault(); endFlow(); });
  return d;
}
function fset(o){ Object.assign(FL, o); drawFlow(); }
function drawFlow(){
  const box = $("eg-fl-in"); if (!box || !FL) return;
  const head = (t, n) => `<div class="eg-fl-top"><button type="button" class="linkish" data-fl="close">Close</button><b>${esc(t)}</b><small>${n} of 6</small></div>`;
  const err = FL.err ? `<p class="foot eg-miss">${esc(FL.err)}</p>` : "", show = `<button type="button" class="linkish" data-fl="show">Show eGCA's page</button>`;
  let h = "";
  if (FL.step === "login"){
    h = head("Sign in to eGCA", 1) + `<div class="list fields">
      <div class="field"><label for="fl-id">eGCA ID</label><div class="ctl"><input id="fl-id" autocomplete="username" autocapitalize="characters" value="${esc(FL.id || CRED_ID)}"></div></div>
      <div class="field"><label for="fl-pw">Password</label><div class="ctl"><input id="fl-pw" type="password" autocomplete="current-password" placeholder="${HAS_PW ? "Saved on this phone" : "Your eGCA password"}"></div></div>
      </div>
      <div class="eg-cap">${FL.cap && FL.cap !== "tainted" ? `<img alt="eGCA captcha" src="${esc(FL.cap)}">` : `<p class="foot">${FL.cap === "tainted" ? "The captcha can't be shown here." : "Loading eGCA's captcha…"}</p>`}<button type="button" class="linkish" data-fl="cap">New captcha</button></div>
      <div class="list fields"><div class="field"><label for="fl-cap">Captcha</label><div class="ctl"><input id="fl-cap" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type the characters above"></div></div></div>
      ${err}<div class="imp-actions"><button type="button" class="btn-primary" data-fl="login"${FL.busy ? " disabled" : ""}>${FL.busy ? "Signing in…" : "Sign in"}</button></div>
      <p class="foot">Your eGCA ID and password are saved on this phone only, locked by Android, and filled in for you next time. ${show}</p>`;
  }
  if (FL.step === "otp"){
    h = head("Enter the OTP", 2) + `<p class="foot top">eGCA sent a one-time code to the mobile number and email registered with it.</p>
      <div class="list fields"><div class="field"><label for="fl-otp">OTP</label><div class="ctl"><input id="fl-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="6-digit code"></div></div></div>
      ${err}<div class="imp-actions"><button type="button" class="btn-primary" data-fl="otp"${FL.busy ? " disabled" : ""}>${FL.busy ? "Checking…" : "Continue"}</button></div><p class="foot">${show}</p>`;
  }
  if (FL.step === "terms"){
    h = head("Conditions", 3) + `<div class="card eg-terms"><p>CrewVault fills eGCA's Fill E-Log Book form with your sectors, one entry per sector, and presses Add. Each entry is submitted to eGCA only after you tick eGCA's Undertaking for that sector on the Confirm screen.</p>
      <p>Entries approved by your verifier can't be amended on eGCA, so check every sector before you confirm it. You stay responsible for each entry, as on eGCA's own page.</p>
      <p>Your eGCA password stays on this phone. Nothing about your eGCA account is sent to CrewVault.</p></div>
      <label class="row eg-tick"><input type="checkbox" id="fl-terms"> <span>I've read these conditions</span></label>
      ${err}<div class="imp-actions"><button type="button" class="btn-primary" data-fl="terms">Continue</button></div>`;
  }
  if (FL.step === "dates"){
    const all = rows(), S = sent(); period(all); const inP = all.filter(r => inPeriod(r) && !S[r.key]), CK = checks(inP);
    const ver = verifierOk();
    h = head("Select dates", 4) + `<div class="lb-dates"><label>Start date<input type="date" id="fl-from" value="${esc(FROM)}"></label><label>End date<input type="date" id="fl-to" value="${esc(TO)}"></label></div>
      <p class="foot">Up to 31 days at a time, so no flight is entered twice.</p>
      <div class="list"><div class="row"><span class="row-main"><span>Flights selected for upload</span></span><b class="num">${inP.length}</b></div></div>
      <div class="list eg-ck">${CK.concat([{t: "Verifier chosen", ok: ver, n: 1, why: "Add your verifier under eGCA Upload on the Logbook page"}]).map(c => `<div class="row"><span class="row-main"><span class="${c.ok ? "eg-ok" : "eg-miss"}">${c.ok ? "✓" : "✗"} ${esc(c.t)}</span>${c.ok ? "" : `<small>${c.n === 1 && c.t === "Verifier chosen" ? esc(c.why) : c.n + " " + (c.n === 1 ? "sector" : "sectors") + " " + esc(c.why)}</small>`}</span></div>`).join("")}</div>
      ${err}<div class="imp-actions"><button type="button" class="btn-primary" data-fl="dates"${inP.length ? "" : " disabled"}>Continue</button></div>
      <p class="foot">Fix a sector with Edit on the Logbook page; it's left out until its checks pass.</p>`;
  }
  if (FL.step === "confirm"){
    const n = FL.list.filter(r => FL.ok.has(r.key)).length;
    h = head("Confirm and upload", 5) + `<p class="foot top">Tick eGCA's Undertaking for each sector you want submitted:</p><p class="foot eg-und">"${esc(UNDERTAKING)}"</p>
      <div class="list">${FL.list.map(r => `<label class="row eg-tick"><input type="checkbox" data-ok="${esc(r.key)}"${FL.ok.has(r.key) ? " checked" : ""}><span class="row-main"><span><b>${esc(day(r.d))}</b> ${esc(r.fno)} ${esc(r.from)}–${esc(r.to)}</span><small>${esc(r.atd)}–${esc(r.ata)} UTC · ${hm(r.block)} · ${esc(r.role || "")} · ${esc(r.reg)} · ${(r.ld || 0) + (r.ln || 0)} landing${(r.ld || 0) + (r.ln || 0) === 1 ? "" : "s"}</small></span></label>`).join("")}</div>
      ${err}<div class="imp-actions"><button type="button" class="btn-primary" data-fl="upload"${n ? "" : " disabled"}>Upload ${n} to eGCA</button></div>`;
  }
  if (FL.step === "upload" || FL.step === "done"){
    const st = k => FL.state[k] || "waiting", lab = {waiting: "Waiting", filling: "Filling", submitting: "Submitting", sent: "Sent ✓", needyou: "Needs you", skipped: "Skipped"};
    const nd = FL.list.filter(r => FL.ok.has(r.key)).filter(r => st(r.key) === "sent").length, tot = FL.list.filter(r => FL.ok.has(r.key)).length;
    h = head(FL.step === "done" ? "Upload finished" : "Uploading to eGCA", 6) + `<div class="list"><div class="row"><span class="row-main"><span>${nd} of ${tot} sent</span></span></div>
      ${FL.list.filter(r => FL.ok.has(r.key)).map(r => `<div class="row"><span class="row-main"><span><b>${esc(day(r.d))}</b> ${esc(r.fno)} ${esc(r.from)}–${esc(r.to)}</span>${FL.need === r.key ? `<small class="eg-miss">${esc(FL.err || "")}</small>` : ""}</span><b class="${st(r.key) === "sent" ? "eg-ok" : st(r.key) === "needyou" ? "eg-miss" : ""}">${lab[st(r.key)]}</b></div>`).join("")}</div>
      ${FL.need ? `<div class="imp-actions"><button type="button" class="btn-primary" data-fl="show">Finish it on eGCA's page</button><button type="button" class="btn-tinted" data-fl="skip">Skip this sector</button></div><p class="foot">On eGCA's page, fill what's missing, tick the Undertaking and press Submit, then tap Back to CrewVault at the bottom.</p>` : ""}
      ${FL.step === "done" ? `<div class="imp-actions"><button type="button" class="btn-primary" data-fl="close">Done</button></div>` : `<p class="foot">Keep this screen open while CrewVault works on eGCA.</p>`}`;
  }
  box.innerHTML = h;
}
const fsend = () => run(call(pageBar, QUEUE, 0, FCRED, OPTS));
async function startFlow(){
  const IAB = window.cordova && window.cordova.InAppBrowser;
  if (!IAB){ msg("eGCA Upload needs the CrewVault Test Android app."); return; }
  FCRED = await loadCred(); QUEUE = []; OPTS = {run: true, ok: []};
  FL = {step: "login", state: {}, ok: new Set(), list: [], cap: ""};
  flowEl().showModal(); drawFlow();
  ref = IAB.open(LOGIN_URL, "_blank", "hidden=yes,location=yes,toolbar=yes,toolbarcolor=#0b1220,closebuttoncolor=#ffffff,closebuttoncaption=Back to CrewVault,navigationbuttoncolor=#ffffff,clearcache=no,clearsessioncache=no,hardwareback=yes,zoom=yes,useWideViewPort=yes,footer=no");
  ref.addEventListener("loadstop", fsend);
  ref.addEventListener("loaderror", e => fset({err: "eGCA's page couldn't be loaded: " + ((e && e.message) || "check your connection") + "."}));
  ref.addEventListener("message", e => flowMsg((e && e.data) || {}));
  ref.addEventListener("exit", () => { clearInterval(timer); timer = null; ref = null; if (FL && FL.step !== "done") fset({err: "eGCA's page was closed. Close and start again."}); });
  clearInterval(timer); timer = setInterval(fsend, 1500);
}
function flowMsg(d){
  if (!FL) return;
  if (d.k === "loginpage" && FL.step === "login" && !OPTS.capReq){ OPTS.capReq = "c" + Date.now(); fsend(); }
  if (d.k === "captcha"){ fset({cap: d.img || "", busy: false}); }
  if (d.k === "loginerr"){ OPTS.capReq = "r" + Date.now(); fset({step: "login", busy: false, err: d.text, cap: ""}); fsend(); }
  if (d.k === "otppage" && FL.step === "login"){ fset({step: "otp", busy: false, err: ""}); }
  if (d.k === "otperr"){ fset({busy: false, err: d.text}); }
  if (d.k === "signedin" && (FL.step === "login" || FL.step === "otp")){ fset({step: "terms", busy: false, err: ""}); }
  if (d.k === "fill" && d.layout && d.layout.length) putJ(LAYOUT_KEY, d.layout);
  if (FL.step !== "upload") return;
  const cur = QUEUE[0];
  if (d.k === "submitting" && d.key){ FL.state[d.key] = "submitting"; drawFlow(); }
  if (d.k === "sent" && d.key){ const S = sent(); S[d.key] = new Date().toLocaleDateString("en-GB", {day: "numeric", month: "short"}); putJ(SENT_KEY, S);
    FL.state[d.key] = "sent"; QUEUE = QUEUE.filter(q => q.key !== d.key); OPTS.ok = OPTS.ok.filter(k => k !== d.key);
    if (FL.need === d.key){ FL.need = null; FL.err = ""; try { ref.hide(); } catch(x){} }
    if (QUEUE.length){ FL.state[QUEUE[0].key] = "filling"; } else { FL.step = "done"; clearInterval(timer); timer = null; try { ref.close(); } catch(x){} }
    drawFlow(); render(); }
  if (d.k === "needyou" && d.key){ FL.state[d.key] = "needyou"; fset({need: d.key, err: d.text}); }
  if (cur && !FL.state[cur.key]){ FL.state[cur.key] = "filling"; drawFlow(); }
}
async function flowClick(e){
  const b = e.target.closest("[data-fl]"), okb = e.target.closest("[data-ok]");
  if (okb){ if (okb.checked) FL.ok.add(okb.dataset.ok); else FL.ok.delete(okb.dataset.ok); const up = document.querySelector('[data-fl="upload"]'), n = FL.list.filter(r => FL.ok.has(r.key)).length;
    if (up){ up.disabled = !n; up.textContent = `Upload ${n} to eGCA`; } return; }
  if (!b) return; const a = b.dataset.fl;
  if (a === "close") return endFlow();
  if (a === "show"){ try { ref.show(); } catch(x){} return; }
  if (a === "cap"){ OPTS.capReq = "r" + Date.now(); fset({cap: ""}); fsend(); return; }
  if (a === "login"){
    const id = ($("fl-id").value || "").trim().toUpperCase(), pw = $("fl-pw").value, cap = ($("fl-cap").value || "").trim();
    if (!id) return fset({err: "Enter your eGCA ID."}); if (!pw && !(FCRED && FCRED.pw)) return fset({err: "Enter your eGCA password."}); if (!cap) return fset({err: "Type the captcha."});
    if (pw || id !== CRED_ID){ try { localStorage.setItem("cv-egca-login", id); } catch(x){} CRED_ID = id;
      if (pw){ const S = SEC(); if (S) try { await S.save({key: "egca-pw", value: pw}); HAS_PW = true; localStorage.setItem("cv-egca-haspw", "1"); } catch(x){} }
      FCRED = {id, pw: pw || (FCRED && FCRED.pw)}; }
    OPTS.login = {n: Date.now(), cap}; fset({busy: true, err: ""}); fsend(); return; }
  if (a === "otp"){ const code = ($("fl-otp").value || "").replace(/\D/g, ""); if (code.length < 4) return fset({err: "Type the OTP from eGCA."});
    OPTS.otp = {n: Date.now(), code}; fset({busy: true, err: ""}); fsend(); return; }
  if (a === "terms"){ if (!$("fl-terms").checked) return fset({err: "Tick that you've read the conditions."}); return fset({step: "dates", err: ""}); }
  if (a === "dates"){ const f = $("fl-from").value, t = $("fl-to").value; if (f) FROM = f; if (t) TO = t;
    if (Date.parse(TO) - Date.parse(FROM) > 30 * 864e5) return fset({err: "Choose 31 days or fewer."});
    const S = sent(), ok1 = r => checks([r]).every(c => c.ok), list = rows().filter(r => inPeriod(r) && !S[r.key]).reverse();
    const good = list.filter(ok1); if (!verifierOk()) return fset({err: "Add your verifier under eGCA Upload on the Logbook page first."});
    if (!good.length) return fset({err: "No sector in these dates passes the checks yet."});
    return fset({step: "confirm", list: good, ok: new Set(), err: good.length < list.length ? `${list.length - good.length} sectors with failed checks are left out.` : ""}); }
  if (a === "upload"){ const pick = FL.list.filter(r => FL.ok.has(r.key)); if (!pick.length) return;
    QUEUE = pick.map(payload); OPTS.ok = pick.map(r => r.key); FL.state = {}; FL.state[QUEUE[0].key] = "filling";
    run("window.__cvEgAuto=true;window.__cvEgDone=null;window.__cvEgI=0;"); fset({step: "upload", err: "", need: null}); fsend(); return; }
  if (a === "skip" && FL.need){ const k = FL.need; FL.state[k] = "skipped"; QUEUE = QUEUE.filter(q => q.key !== k); OPTS.ok = OPTS.ok.filter(x => x !== k);
    try { ref.hide(); } catch(x){} run("window.__cvEgAuto=true;window.__cvEgDone=null;window.__cvEgI=0;window.__cvEgSubAt=0;");
    if (!QUEUE.length){ FL.step = "done"; try { ref.close(); } catch(x){} } else FL.state[QUEUE[0].key] = "filling";
    fset({need: null, err: ""}); fsend(); }
}
function endFlow(){ clearInterval(timer); timer = null; try { ref && ref.close(); } catch(x){} ref = null; FL = null; OPTS = {}; const d = $("eg-flow"); if (d && d.open) d.close(); render(); }

async function open(){
  let url = ($("eg-url").value || "").trim() || DEF_URL;
  if (!/^https:\/\//i.test(url)) url = "https://" + url.replace(/^[a-z]+:\/\//i, "");
  if (!DGCA.test(url)){ msg("Only eGCA addresses on dgca.gov.in can be opened here."); return; }
  try { localStorage.setItem(URL_KEY, url); } catch(e){}
  const IAB = window.cordova && window.cordova.InAppBrowser;
  if (!IAB){ msg("The eGCA browser isn't available in this build."); return; }
  const S = sent(); QUEUE = rows().filter(r => inPeriod(r) && !S[r.key]).reverse().map(payload); IDX = 0; // oldest first, the order eGCA lists them
  if (!QUEUE.length){ msg("No sectors left to send between these dates."); return; }
  const bad = checks(rows().filter(r => inPeriod(r) && !S[r.key])).filter(c => !c.ok);
  if (bad.length && !confirm("Some checks didn't pass: " + bad.map(c => c.t.toLowerCase()).join(", ") + ". Open eGCA anyway? You can fix those sectors first with Edit.")) return;
  msg("Sign in on eGCA's page and open the e-Logbook's Current Entry. The CrewVault bar shows at the bottom of that page.");
  ref = IAB.open(url, "_blank", "location=yes,hideurlbar=no,toolbar=yes,toolbarcolor=#0b1220,closebuttoncolor=#ffffff,closebuttoncaption=Close,navigationbuttoncolor=#ffffff,clearcache=no,clearsessioncache=no,hardwareback=yes,zoom=yes,useWideViewPort=yes,footer=no");
  const cred = await loadCred();
  const scan = () => run(call(pageBar, QUEUE, IDX, cred));
  ref.addEventListener("loadstop", scan);
  ref.addEventListener("loaderror", e => msg("eGCA's page couldn't be loaded: " + ((e && e.message) || "check your connection") + "."));
  ref.addEventListener("message", e => { const d = (e && e.data) || {};
    if (d.k === "sent" && d.key){ const S = sent(); S[d.key] = new Date().toLocaleDateString("en-GB", {day: "numeric", month: "short"}); putJ(SENT_KEY, S);
      QUEUE = QUEUE.filter(q => q.key !== d.key); render(); }
    if (d.k === "fill"){ if (d.layout && d.layout.length) putJ(LAYOUT_KEY, d.layout);
      msg(d.miss ? `Filled ${d.done} fields; ${d.miss} values couldn't be placed (tap them in the bar to copy).` : `Filled ${d.done} fields.`); }
  });
  ref.addEventListener("exit", () => { clearInterval(timer); timer = null; ref = null; render(); });
  clearInterval(timer); timer = setInterval(scan, 2000);
}

// iPhone: the sectors go to eGCA's page through the clipboard, as text the CrewVault Sync shortcut can carry.
const QPRE = "cveg1-";
const packQ = q => QPRE + btoa(unescape(encodeURIComponent(JSON.stringify(q)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function copyQueue(){
  const S = sent(), q = rows().filter(r => inPeriod(r) && !S[r.key]).reverse().map(payload);
  if (!q.length){ msg("No sectors left to send between these dates."); return; }
  const bad = checks(rows().filter(r => inPeriod(r) && !S[r.key])).filter(c => !c.ok);
  try { await navigator.clipboard.writeText(packQ(q)); msg(`Copied ${q.length} ${q.length === 1 ? "sector" : "sectors"}${bad.length ? " (some checks didn't pass: " + bad.map(c => c.t.toLowerCase()).join(", ") + ")" : ""}. Now open eGCA in Safari and run CrewVault Sync from the Share button.`); }
  catch(e){ msg("Couldn't copy. Try again."); }
}
function click(e){
  const t = e.target;
  if (t.closest("#eg-flow-go")) return startFlow();
  if (t.closest("#eg-open")) return open();
  if (t.closest("#eg-copy")) return copyQueue();
  if (t.closest("#eg-savecred")) return saveCred();
  if (t.closest("#eg-clrcred")) return clearCred();
  const sn = t.closest("[data-sent]"); if (sn){ const S = sent(); if (S[sn.dataset.sent]) delete S[sn.dataset.sent]; else S[sn.dataset.sent] = new Date().toLocaleDateString("en-GB", {day: "numeric", month: "short"}); putJ(SENT_KEY, S); return render(); }
  if (t.closest("#eg-showsent")){ SHOW_SENT = !SHOW_SENT; return render(); }
  if (t.closest("#eg-lay-copy")){ const v = $("eg-lay").textContent; try { navigator.clipboard.writeText(v); } catch(x){} if (window.toast) toast("Copied."); return; }
  const fb = t.closest("[data-find]"); if (fb) return find(fb.dataset.find, fb.dataset.nm);
  const us = t.closest("[data-use]"); if (us){ window.CVLog.learnId(us.dataset.use, us.dataset.id); FIND = {}; return render(); }
  const ed = t.closest("[data-ed]"); if (ed && window.CVLog && window.CVLog.openEdit) return window.CVLog.openEdit(ed.dataset.ed);
  const ld = t.closest("[data-ld]");
  if (ld && window.CVLog && window.CVLog.setLandings){ const k = ld.dataset.ld; window.CVLog.setLandings(ld.dataset.k, k === "d" ? 1 : 0, k === "n" ? 1 : 0); render(); }
}
function start(){
  const box = $("eg-box"); if (!box) return;
  if (native() && !window.__cvEgcaVerifiers){ const sc0 = document.createElement("script"); sc0.src = "egca-verifiers.js"; sc0.onload = () => render(); document.head.appendChild(sc0); }
  box.addEventListener("change", e => { const i = e.target.closest("[data-set]"); if (i) try { localStorage.setItem(i.dataset.set, i.value.trim()); } catch(x){}
    if (e.target.id === "eg-vr"){ try { localStorage.removeItem("cv-egca-vname"); } catch(x){} render(); }
    if (e.target.id === "eg-from" && e.target.value){ FROM = e.target.value; if (TO < FROM || Date.parse(TO) - Date.parse(FROM) > 30 * 864e5) TO = ymd(Math.min(Date.now(), Date.parse(FROM) + 30 * 864e5)); render(); }
    if (e.target.id === "eg-to" && e.target.value){ TO = e.target.value; if (FROM > TO || Date.parse(TO) - Date.parse(FROM) > 30 * 864e5) FROM = ymd(Date.parse(TO) - 30 * 864e5); render(); } });
  // Home shortcut: straight to eGCA Upload on the Logbook page.
  const sc = $("sc-egca"); if (sc){ sc.hidden = false; sc.addEventListener("click", () => { if (native() && window.cordova && window.cordova.InAppBrowser){ startFlow(); return; } location.hash = "#logbook"; setTimeout(() => { render(); const b = $("eg-box"); if (b) b.scrollIntoView({block: "start", behavior: "smooth"}); }, 250); }); }
  const st = document.createElement("style");
  st.textContent = ".eg-row{align-items:flex-start}.eg-lds{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 2px}.eg-ld{border:1px solid var(--sep,#c7c7cc);background:transparent;color:inherit;border-radius:999px;padding:5px 10px;font:inherit;font-size:13px}"
    + ".eg-ld.on{background:#0062d1;border-color:#0062d1;color:#fff}.eg-miss{color:#c2410c}.eg-ok{color:#1f9d55}.eg-done{opacity:.6}.eg-ed{align-self:center;margin-left:8px}.eg-lay{white-space:pre-wrap;font-size:12px;max-height:240px;overflow:auto}.eg-find{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.linkish{background:none;border:0;color:#0062d1;font:inherit;padding:0}"
    + ".eg-flow{width:100%;max-width:560px;max-height:100%;height:100%;margin:0 auto;padding:12px 14px 24px;overflow:auto}.eg-fl-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 14px}.eg-fl-top b{font-size:17px}"
    + ".eg-cap{display:flex;align-items:center;gap:12px;margin:12px 0}.eg-cap img{max-width:70%;height:auto;background:#fff;border-radius:8px;padding:4px}.eg-tick{display:flex;gap:10px;align-items:flex-start}.eg-tick input{margin-top:4px;width:20px;height:20px}"
    + ".eg-und{font-style:italic}.eg-terms p{margin:0 0 10px}";
  document.head.appendChild(st);
  box.addEventListener("click", click);
  addEventListener("hashchange", () => { if (location.hash === "#logbook") render(); });
  addEventListener("storage", () => render());
  render();
}
window.__egca = {render, flow: {start: () => startFlow(), msg: d => flowMsg(d), click: e => flowClick(e), state: () => FL}};
// For cvsync.js: on eGCA's page the shortcut's script shows this bar; CVK is the clipboard text the shortcut passes.
window.__cvEgcaPart = () => "(function(){var q=null;try{var t=typeof CVK===\"string\"?CVK.trim():\"\";if(t.indexOf(\"cveg1-\")===0){var b=t.slice(6).replace(/-/g,\"+\").replace(/_/g,\"/\");while(b.length%4)b+=\"=\";q=JSON.parse(decodeURIComponent(escape(atob(b))));}}catch(x){}\n(" +
  pageBar.toString() + ")(q&&q.length?q:\"restore\",0);if(q&&q.length)window.__cvEgPaste=1;})();";
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
