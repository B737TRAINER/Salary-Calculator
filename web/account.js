// CrewVault account: sign in with a 6-digit code sent to any email address, encrypted backup and sync between phones,
// and family view (up to 10 family members see your roster through a link; you can stop sharing with any of them).
// The server part is relay/accounts.js in the Salary-Calculator repository.
// Kept on this phone only, never in the backup: the calendar link, the crew code, SAP IDs, and this phone's own settings.
(() => {
"use strict";
const API = "https://roster-relay.sanjay7dudi.workers.dev";
const FAMILY_PAGE = "https://crewvault.pages.dev/crewvault-test/family.html"; // the live app will use its own address
const ST = "cv-acct", MAX_FAMILY = 10;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dlg = o => window.__cvDialog ? window.__cvDialog(o) : Promise.resolve(confirm(o.title + "\n\n" + (o.text || "")) ? o.buttons.find(b => b.cls === "pri")?.value : null);
const toast = m => window.toast ? window.toast(m) : null;

// Which saved items go into the backup: CrewVault's own, except what belongs to this phone or must stay on it.
const SYNC = k => /^(aix-|srcdr|cv-|sr-)/.test(k) &&
  !/^(aix-mv-|aix-noreport|cv-move|cv-page-reload-|cv-test-noreport|cv-last-ver|cv-acct|cv-fam|cv-imp|cv-lb-edit|srcdr-callink|srcdr-crewcode|srcdr-relay|srcdr-autosync)/.test(k);
const ls = () => window.localStorage;
const get = k => { try { return ls().getItem(k); } catch(e){ return null; } };
const set = (k, v) => { try { ls().setItem(k, v); } catch(e){} };
const del = k => { try { ls().removeItem(k); } catch(e){} };
const keys = () => { const a = []; try { const s = ls(); for (let i = 0; i < s.length; i++){ const k = s.key(i); if (k && SYNC(k)) a.push(k); } } catch(e){} return a; };
let st = {}; try { st = JSON.parse(get(ST) || "{}") || {}; } catch(e){}
const save = () => { quiet++; set(ST, JSON.stringify(st)); quiet--; };
const signedIn = () => !!(st.token && st.email);
// Until the account server is switched on, everything that needs it (sign-in, backup, Friends, family view, phone
// numbers) says "Coming soon". The server is asked each time the app opens; the answer is kept for the next start.
const SOON = "cv-acct-soon";
let soon = get(SOON) === "1";
const isSoon = () => soon && !signedIn();
async function probe(){
  let r; try { r = await fetch(API + "/acct/me", {cache: "no-store"}); } catch(e){ return; } // offline: keep the last answer
  const now = r.status === 503;
  if (now === soon) return;
  soon = now; set(SOON, now ? "1" : "0"); render(); document.dispatchEvent(new Event("cv-acct-soon"));
}
const device = () => { const u = navigator.userAgent; return /iPad/.test(u) ? "iPad" : /iPhone/.test(u) ? "iPhone" : /Android/.test(u) ? "Android phone" : "Computer"; };

// SAP IDs stay on this phone: taken out of the roster and logbook before they are backed up, and put back
// (by the pilot's name) when a backup is brought onto this phone.
const noIds = v => { if (Array.isArray(v)) return v.map(noIds); if (v && typeof v === "object"){ const o = {}; for (const k in v) if (k !== "sid" && k !== "staff") o[k] = noIds(v[k]); return o; } return v; };
function snapshot(){
  const o = {};
  for (const k of keys()){
    let v = get(k); if (v == null) continue;
    if (k === "srcdr-hist" || k === "cv-logbook"){ try { v = JSON.stringify(noIds(JSON.parse(v))); } catch(e){} }
    o[k] = v;
  }
  return o;
}
function idsByName(){ // name -> SAP ID, from what is on this phone now
  const m = {};
  const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object"){ const id = v.sid || v.staff; if (v.name && id) m[String(v.name).toLowerCase()] = {sid: v.sid, staff: v.staff}; for (const k in v) walk(v[k]); } };
  for (const k of ["srcdr-hist", "cv-logbook"]) try { walk(JSON.parse(get(k) || "null")); } catch(e){}
  return m;
}
const withIds = (v, m) => { if (Array.isArray(v)) return v.map(x => withIds(x, m)); if (v && typeof v === "object"){ const o = {}; for (const k in v) o[k] = withIds(v[k], m);
  const id = v.name && !v.sid && !v.staff && m[String(v.name).toLowerCase()]; if (id){ if (id.sid) o.sid = id.sid; if (id.staff) o.staff = id.staff; } return o; } return v; };
function apply(data){
  const m = idsByName();
  quiet++;
  for (const k of keys()) if (!(k in data)) del(k);
  for (const k in data){ if (!SYNC(k) || typeof data[k] !== "string") continue; let v = data[k];
    if (k === "srcdr-hist" || k === "cv-logbook"){ try { v = JSON.stringify(withIds(JSON.parse(v), m)); } catch(e){} }
    set(k, v); }
  quiet--;
}
const same = (a, b) => { const ka = Object.keys(a).sort(), kb = Object.keys(b).sort(); return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]); };
const hasData = () => keys().some(k => !/^(aix-theme|aix-festive)$/.test(k));

// ---------- Server ----------
async function api(method, path, body, extra){
  const h = {"Content-Type": "application/json", ...(extra || {})};
  if (st.token) h.Authorization = "Bearer " + st.token;
  let r;
  try { r = await fetch(API + path, {method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store"}); }
  catch(e){ throw Object.assign(new Error("No internet connection. Try again when you're online."), {offline: true}); }
  let j = {}; try { j = await r.json(); } catch(e){}
  if (r.status === 401 && st.token && path !== "/acct/verify" && !path.startsWith("/acct/phone/")){ signedOut(); }
  if (!r.ok && r.status !== 409) throw Object.assign(new Error(j.error || "Something went wrong. Try again."), {status: r.status});
  return Object.assign(j, {status: r.status});
}
function signedOut(msg){ st = {}; save(); render(); if (msg) toast(msg); }

// ---------- Sync ----------
let quiet = 0, timer = null, busy = false;
function changed(k){ if (quiet || !signedIn() || !SYNC(k)) return; st.dirty = true; save(); clearTimeout(timer); timer = setTimeout(push, 4000); }
// Notice changes to saved items, whichever way the app saves them.
(function watch(){
  const s = ls();
  if (typeof Storage !== "undefined" && Object.getPrototypeOf(s) === Storage.prototype){
    const P = Storage.prototype, si = P.setItem, ri = P.removeItem;
    P.setItem = function(k, v){ si.call(this, k, v); if (this === s) changed(k); };
    P.removeItem = function(k){ ri.call(this, k); if (this === s) changed(k); };
  } else { // the CrewVault Test web copy keeps its own storage object
    const si = s.setItem, ri = s.removeItem;
    s.setItem = function(k, v){ si.call(s, k, v); changed(k); };
    s.removeItem = function(k){ ri.call(s, k); changed(k); };
  }
})();

async function push(force){
  if (!signedIn() || busy) return; busy = true; clearTimeout(timer); ui("saving");
  try {
    const r = await api("PUT", "/acct/data", {data: snapshot(), base: st.base || 0, force: !!force, device: device()});
    if (r.status === 409){ busy = false; return conflict(r); }
    st.base = r.updatedAt; st.dirty = false; st.saved = Date.now(); save();
    await publishRoster();
  } catch(e){ st.err = e.message; save(); }
  busy = false; render();
}
async function pull(){
  const r = await api("GET", "/acct/data");
  if (r.data){ const changedHere = !same(snapshot(), r.data); apply(r.data); st.base = r.updatedAt; st.dirty = false; st.saved = Date.now(); save(); if (changedHere) reload("Your data was updated from your account."); }
  return r;
}
function reload(msg){ try { sessionStorage.setItem("cv-acct-msg", msg); } catch(e){} location.reload(); }
async function conflict(r){
  const when = r.updatedAt ? new Date(r.updatedAt).toLocaleString("en-IN", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "";
  const choice = await dlg({title: "Your data changed on two phones",
    text: `Your CrewVault data was also changed on ${r.device || "another phone"}${when ? " (" + when + ")" : ""}. Which copy do you want to keep? The other one is replaced.`,
    buttons: [{label: "Use " + (r.device || "the other phone") + "'s copy", value: "theirs"}, {label: "Keep this phone's", value: "mine", cls: "pri"}]});
  if (choice === "theirs") await pull().catch(e => toast(e.message));
  else if (choice === "mine") await push(true);
  render();
}
// When the app opens or comes back: bring in changes made on another phone.
let lastCheck = 0;
async function check(){
  if (!signedIn() || busy || Date.now() - lastCheck < 30000) return; lastCheck = Date.now();
  try {
    const me = await api("GET", "/acct/me"); st.family = me.family || []; st.friendsN = me.friends || 0; st.sessions = me.sessions || []; st.phone = me.phone || null; st.pname = me.name || ""; st.egca = me.egca || null; st.err = ""; save();
    const server = me.data && me.data.updatedAt;
    if (server && server !== st.base){ if (st.dirty) await conflict({updatedAt: server, device: me.data.device}); else await pull(); }
    else if (st.dirty) await push();
    else await publishRoster();
  } catch(e){ if (!e.offline) { st.err = e.message; save(); } }
  render();
}

// The roster family members see: duties, times and places only (the server takes out anything else again).
const sig = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return s.length + ":" + h; };
async function publishRoster(force){
  if (!signedIn()) return; // kept for family, friends and the pilots-on-your-flight phone match; encrypted like the backup
  const rest = window.__fatigue ? window.__fatigue.restBlocks() : []; // rest times for Family View (fatigue.js)
  const raw = get("srcdr-hist") || "[]", s = sig(raw + "|" + (get("cv-name") || "") + "|" + JSON.stringify(rest));
  if (!force && s === st.rosterSig) return;
  let list = []; try { list = JSON.parse(raw); } catch(e){}
  const keep = ["kind", "name", "route", "stn", "date", "start", "arr", "dep", "role", "ac", "reg", "intl", "nights"];
  // The pilots' names go too (the server keeps cockpit names only); SAP IDs never leave this phone.
  const roster = list.map(e => { const o = {}; keep.forEach(k => { if (e[k] != null && e[k] !== "") o[k] = e[k]; });
    if (e.crew && Array.isArray(e.crew.cockpit)) o.crew = {cockpit: e.crew.cockpit.map(c => ({pos: c.pos || "", name: c.name || ""}))}; return o; }).concat(rest);
  await api("PUT", "/acct/roster", {name: get("cv-name") || "", roster});
  st.rosterSig = s; save(); crewCache = null;
}

// ---------- Sign in ----------
let step = "email", pending = "", sentAt = 0;
async function sendCode(email){
  email = String(email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return msg("Enter your email address, for example name@gmail.com.");
  ui("busy", "Sending…");
  try { await api("POST", "/acct/start", {email}); pending = email; step = "code"; sentAt = Date.now(); render(); msg(`We've sent a 6-digit code to ${email}. It works for 10 minutes. Check your spam folder if it isn't there.`, true); setTimeout(() => $("acct-code")?.focus(), 50); }
  catch(e){ render(); msg(e.message); }
}
async function verify(code){
  code = String(code || "").replace(/\D/g, "");
  if (code.length !== 6) return msg("Enter the 6-digit code from the email.");
  ui("busy", "Signing in…");
  try {
    const r = await api("POST", "/acct/verify", {email: pending, code, device: device()});
    st = {token: r.token, email: r.email, base: 0, dirty: false}; save(); step = "email";
    await firstSync(r.isNew);
    if (r.isNew){ pf = {stage: "form"}; render(); }
  } catch(e){ render(); msg(e.message); }
}
// Just signed in: bring the backup onto this phone, or make the first backup from it.
async function firstSync(isNew){
  let r = {data: null};
  try { r = await api("GET", "/acct/data"); } catch(e){ st.err = e.message; save(); render(); return; }
  if (!r.data){ await push(true); toast(isNew ? "Account created. Your data is backed up." : "Signed in. Your data is backed up."); return; }
  const mine = snapshot();
  if (same(mine, r.data)){ st.base = r.updatedAt; save(); render(); toast("Signed in."); return; }
  let choice = "theirs";
  if (hasData()){
    const when = new Date(r.updatedAt).toLocaleString("en-IN", {day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"});
    choice = await dlg({title: "Your account already has a backup",
      text: `It was saved from ${r.device || "another phone"} on ${when}. Use it on this phone (this phone's data is replaced), or keep this phone's data (it replaces the backup)?`,
      buttons: [{label: "Keep this phone's", value: "mine"}, {label: "Use the backup", value: "theirs", cls: "pri"}]});
  }
  if (choice === "mine"){ st.base = r.updatedAt; save(); await push(true); toast("Signed in. This phone's data is now the backup."); return; }
  apply(r.data); st.base = r.updatedAt; st.dirty = false; st.saved = Date.now(); save();
  reload("Signed in. Your data has been brought onto this phone.");
}

// ---------- Family ----------
async function addFamily(){
  if ((st.family || []).length >= MAX_FAMILY) return toast(`You can share with up to ${MAX_FAMILY} family members.`);
  if (!get("cv-name")){
    const n = await dlg({title: "Your name for family", text: "Shown at the top of your roster on their phone, for example Capt John Doe.", input: "", placeholder: "Capt John Doe", buttons: [{label: "Cancel", value: null}, {label: "Next", value: "input", cls: "pri"}]});
    if (!n) return; set("cv-name", n.slice(0, 40));
  }
  const label = await dlg({title: "Add a family member", text: "Who is it for? Only you see this, so you know who has access (for example Mom).", input: "", buttons: [{label: "Cancel", value: null}, {label: "Add", value: "input", cls: "pri"}]});
  if (!label) return;
  try {
    const r = await api("POST", "/acct/family", {label: label.slice(0, 30)});
    st.family = [...(st.family || []), {id: r.id, label: r.label, created: r.created, seen: 0}]; save(); render();
    await publishRoster(true);
    const link = FAMILY_PAGE + "#" + r.code;
    const c = await dlg({title: "Share with " + r.label,
      text: `Send ${r.label} this link: ${link}\n\nOr they can open ${FAMILY_PAGE.replace(/^https:\/\//, "")} and type the code ${r.code}. This code is shown only now. Remove ${r.label} in Settings any time to stop sharing.`,
      buttons: [{label: "Done", value: null}, {label: "Share link", value: "share", cls: "pri"}]});
    if (c === "share") shareLink(r.label, link, r.code);
  } catch(e){ toast(e.message); }
}
function shareLink(label, link, code){
  const text = `Here's my roster on CrewVault, so you can see my flights, duties and layovers. Open this link, then add it to your Home Screen to open it like an app. Nothing to download, no sign-up. If it asks for a code: ${code}`;
  const SS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
  if (SS) return SS.share({title: "My roster", text, url: link}).catch(() => {});
  if (navigator.share) return navigator.share({title: "My roster", text, url: link}).catch(() => {});
  (navigator.clipboard ? navigator.clipboard.writeText(text + "\n" + link) : Promise.reject()).then(() => toast("Link copied. Paste it in WhatsApp or Messages."), () => toast(link));
}
async function removeFamily(id){
  const f = (st.family || []).find(x => x.id === id); if (!f) return;
  const ok = await dlg({title: "Stop sharing with " + f.label + "?", text: "Their link stops working straight away.", buttons: [{label: "Cancel", value: null}, {label: "Stop sharing", value: true, cls: "pri danger"}]});
  if (!ok) return;
  try { await api("DELETE", "/acct/family/" + id); st.family = st.family.filter(x => x.id !== id); save(); render(); toast("Stopped sharing with " + f.label + "."); }
  catch(e){ toast(e.message); }
}

// ---------- Screen (Settings) ----------
const fmt = t => { if (!t) return ""; const d = new Date(t), now = new Date(), y = new Date(now - 864e5);
  const hm = d.toLocaleTimeString("en-IN", {hour: "2-digit", minute: "2-digit"});
  return d.toDateString() === now.toDateString() ? "today " + hm : d.toDateString() === y.toDateString() ? "yesterday " + hm : d.toLocaleDateString("en-IN", {day: "numeric", month: "short"}) + " " + hm; };
function msg(t, good){ const m = $("acct-msg"); if (m){ m.textContent = t; m.classList.toggle("good", !!good); m.hidden = !t; } }
function ui(state, text){ const s = $("acct-state"); if (!s) return; if (state === "saving") s.textContent = "Backing up…"; if (state === "busy"){ qa("#acct button").forEach(b => b.disabled = true); msg(text || "", true); } }
const qa = (s, r) => [...(r || document).querySelectorAll(s)];
function render(){
  const box = $("acct"); if (!box) return;
  const sum = $("acct-now"); if (sum) sum.textContent = signedIn() ? st.email : "Not signed in";
  const hf = $("h-fam-sub"), nf = (st.family || []).length; // the Family card on Home
  document.documentElement.classList.toggle("acct-soon", isSoon());
  if (isSoon()){
    if (sum) sum.textContent = "Coming soon";
    if (hf) hf.textContent = "Coming soon";
    box.innerHTML = `<div class="soon-card"><span class="soon-tag">Coming soon</span>
      <p>Sign in with your email to back up your data, keep it the same on every phone, share your roster with family and see your friends' rosters.</p></div>`;
    return;
  }
  if (hf) hf.textContent = !signedIn() ? "A read-only link for up to 10 family members" : nf ? `Shared with ${nf} family member${nf === 1 ? "" : "s"}` : "Add a family member: they get a read-only link";
  if (!signedIn()){
    box.innerHTML = step === "email" ? `
      <div class="list fields"><div class="field"><label for="acct-em">Email</label><div class="ctl"><input id="acct-em" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="name@gmail.com" value="${esc(pending)}"></div></div></div>
      <div class="imp-actions set-link"><button type="button" class="btn-primary" id="acct-send">Send code</button></div>
      <p class="foot acct-msg" id="acct-msg" hidden></p>
      <p class="foot">Sign in, or create your account, with any email: Gmail, Yahoo, iCloud, Outlook or Hotmail, or any other. We email you a 6-digit code, so there's no password. Your data is then backed up, encrypted, so you get it back on a new phone, and you can share your roster with family.</p>` : `
      <div class="list fields"><div class="field"><label for="acct-code">Code</label><div class="ctl"><input id="acct-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="6-digit code" class="acct-code"></div></div></div>
      <div class="imp-actions set-link"><button type="button" class="btn-primary" id="acct-go">Sign in</button><button type="button" class="btn-tinted" id="acct-again">Send a new code</button></div>
      <p class="foot acct-msg" id="acct-msg" hidden></p>
      <p class="foot">Code sent to ${esc(pending)}. <button type="button" class="linkish" id="acct-change">Use a different email</button></p>`;
    const em = $("acct-em"), code = $("acct-code");
    if (em){ $("acct-send").onclick = () => sendCode(em.value); em.onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); sendCode(em.value); } }; }
    if (code){
      $("acct-go").onclick = () => verify(code.value);
      code.oninput = () => { if (code.value.replace(/\D/g, "").length === 6) verify(code.value); };
      code.onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); verify(code.value); } };
      $("acct-again").onclick = () => Date.now() - sentAt < 30000 ? msg("Wait a few seconds, then ask for a new code.") : sendCode(pending);
      $("acct-change").onclick = () => { step = "email"; render(); setTimeout(() => $("acct-em")?.focus(), 50); };
    }
    return;
  }
  if (pf) return phoneForm(box);
  if (ef) return egcaForm(box);
  const fam = st.family || [];
  const backup = st.dirty ? "Changes waiting to be backed up" : st.saved ? "Backed up " + fmt(st.saved) : st.base ? "Backed up" : "Not backed up yet";
  box.innerHTML = `
    <div class="list">
      <div class="row"><span class="row-main"><span>${esc(st.email)}</span><small id="acct-state">${esc(backup)}${st.err ? " · " + esc(st.err) : ""}</small></span></div>
      <button type="button" class="row link" id="acct-now-btn"><span class="row-main">Back up now</span></button>
    </div>
    <p class="foot">Your data is backed up encrypted and kept the same on every phone you sign in on. Your calendar link and the pilots' SAP IDs stay on this phone only.</p>
    <h3 class="acct-h">Phone number <small>optional</small></h3>
    <div class="list">
      ${st.phone ? `<div class="row"><span class="row-main"><span>${esc(prettyPhone(st.phone.num))}</span><small>Checked by ${st.phone.via === "whatsapp" ? "WhatsApp" : "SMS"} ${esc(fmt(st.phone.at))} · shown only to pilots on your flights</small></span><button type="button" class="pill danger" id="ph-rm">Remove</button></div>
      <button type="button" class="row link" id="ph-rec"><span class="row-main">See my consent record</span></button>`
      : `<button type="button" class="row link accent" id="ph-add"><span class="row-main">Add phone number</span></button>`}
    </div>
    <p class="foot">${st.phone ? "Pilots rostered on the same flight as you, who have shared their number too, see it on the flight's details. Nobody else does: not family, friends or other pilots." : "Share your number with the pilots you fly with, and see theirs on each flight. Only pilots rostered on the same flight see it."}</p>
    <h3 class="acct-h" id="acct-egca">eGCA ID and licence <small>optional</small></h3>
    <div class="list">
      ${st.egca ? `<div class="row"><span class="row-main"><span>${esc(st.egca.id)}</span><small>Shared with ${esc(egcaWho(st.egca))} · since ${esc(fmt(st.egca.at))}</small></span><button type="button" class="pill danger" id="eg-rm">Remove</button></div>
      <button type="button" class="row link" id="eg-chg"><span class="row-main">Change who sees it</span></button>`
      : `<button type="button" class="row link accent" id="eg-add"><span class="row-main">${get("cv-egca-own") ? "Share my eGCA ID" : "Add eGCA ID and licence number"}</span></button>`}
      ${get("cv-licence") ? `<div class="row"><span class="row-main"><span>${esc(get("cv-licence"))}</span><small>Your licence number · kept in your own backup, never shown to other pilots</small></span></div>` : ""}
    </div>
    <p class="foot">${st.egca ? "Pilots who shared their own eGCA ID get yours filled in for the eGCA e-Logbook" + (st.egca.search ? ", on your flights and when they search your name." : ", only on flights you flew together.") : "Share your eGCA ID so the pilots you fly with get it filled in for the eGCA e-Logbook, and see theirs. Your licence number stays yours."}</p>
    <h3 class="acct-h" id="acct-fam">Family view <small>${fam.length} of ${MAX_FAMILY}</small></h3>
    <div class="list">
      ${fam.map(f => `<div class="row"><span class="row-main"><span>${esc(f.label)}</span><small>Added ${esc(fmt(f.created))} · ${f.seen ? "viewed " + esc(fmt(f.seen)) : "not opened yet"}</small></span><button type="button" class="pill danger" data-rm="${esc(f.id)}">Remove</button></div>`).join("")}
      ${fam.length < MAX_FAMILY ? `<button type="button" class="row link accent" id="acct-add"><span class="row-main">Add family member</span></button>` : ""}
    </div>
    <p class="foot">Each family member gets their own link to a read-only view of your roster: duties, flights, times and layovers. They see the pilots' names on each flight, but never SAP IDs, pay or your logbook. Remove someone and their link stops working at once.${get("cv-name") ? ` Your name for family: ${esc(get("cv-name"))}. <button type="button" class="linkish" id="acct-name">Change</button>` : ""}</p>
    <div class="list acct-end">
      <button type="button" class="row link" id="acct-out"><span class="row-main">Sign out of this phone</span></button>
      <button type="button" class="row link danger" id="acct-del"><span class="row-main">Delete my account</span></button>
    </div>`;
  if ($("ph-add")) $("ph-add").onclick = () => { pf = {stage: "form"}; render(); };
  if ($("ph-rm")) $("ph-rm").onclick = removePhone;
  if ($("ph-rec")) $("ph-rec").onclick = consentRecord;
  if ($("eg-add")) $("eg-add").onclick = () => { ef = {}; render(); };
  if ($("eg-chg")) $("eg-chg").onclick = () => { ef = {}; render(); };
  if ($("eg-rm")) $("eg-rm").onclick = removeEgca;
  $("acct-now-btn").onclick = () => push().then(() => toast(st.err ? st.err : "Backed up."));
  if ($("acct-add")) $("acct-add").onclick = addFamily;
  qa("[data-rm]", box).forEach(b => b.onclick = () => removeFamily(b.dataset.rm));
  if ($("acct-name")) $("acct-name").onclick = async () => { const n = await dlg({title: "Your name for family", input: get("cv-name") || "", placeholder: "Capt John Doe", buttons: [{label: "Cancel", value: null}, {label: "Save", value: "input", cls: "pri"}]}); if (n){ set("cv-name", n.slice(0, 40)); render(); } };
  $("acct-out").onclick = async () => {
    const ok = await dlg({title: "Sign out of this phone?", text: "Your data stays on this phone, but changes are no longer backed up. Family members still see your roster as it was.", buttons: [{label: "Cancel", value: null}, {label: "Sign out", value: true, cls: "pri"}]});
    if (!ok) return; if (st.dirty) await push(); try { await api("POST", "/acct/signout", {}); } catch(e){} signedOut("Signed out.");
  };
  $("acct-del").onclick = async () => {
    const ok = await dlg({title: "Delete your account?", text: `This deletes your backup and family sharing for ${st.email}, on every phone. The data on this phone stays.`, buttons: [{label: "Cancel", value: null}, {label: "Delete account", value: true, cls: "pri danger"}]});
    if (!ok) return;
    try { await api("POST", "/acct/delete", {}); signedOut("Your account has been deleted."); } catch(e){ toast(e.message); }
  };
}

// ---------- Phone number (optional) ----------
// Checked with a 6-digit code by SMS (Firebase sends it and checks it on this phone) or on WhatsApp (our server sends it).
// It is kept only with the pilot's consent, and shown only to pilots rostered on the same flight who shared theirs too.
let pf = null, cfg = null, fb = null;
const prettyPhone = n => /^\+91\d{10}$/.test(n) ? "+91 " + n.slice(3, 8) + " " + n.slice(8) : n;
const fullPhone = v => { const d = String(v || "").replace(/[^\d+]/g, ""); return d.startsWith("+") ? d : /^[6-9]\d{9}$/.test(d) ? "+91" + d : /^0[6-9]\d{9}$/.test(d) ? "+91" + d.slice(1) : d.length >= 11 ? "+" + d : d; };
const defaultName = () => st.pname || get("cv-name") || (window.__cvFriends && window.__cvFriends.state().data && window.__cvFriends.state().data.profile ? window.__cvFriends.state().data.profile.name : "");
const loadScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Couldn't load the SMS check. Try again, or use WhatsApp.")); document.head.appendChild(s); });
async function phoneForm(box){
  if (!cfg){ box.innerHTML = `<p class="foot">Loading…</p>`; try { cfg = await api("GET", "/acct/phone/config"); } catch(e){ cfg = {sms: false, whatsapp: false, consent: null, err: e.message}; } }
  if (!pf) return render();
  const f = pf, none = !cfg.sms && !cfg.whatsapp;
  if (f.stage === "form"){
    box.innerHTML = `
      <h3 class="acct-h">Your details</h3>
      <div class="list fields">
        <div class="field"><label for="pf-name">Name</label><div class="ctl"><input id="pf-name" type="text" autocomplete="name" placeholder="Capt John Doe" value="${esc(f.name != null ? f.name : defaultName())}"></div></div>
        <div class="field"><label for="pf-num">Mobile</label><div class="ctl"><input id="pf-num" type="tel" inputmode="tel" autocomplete="tel" placeholder="+91 98765 43210" value="${esc(f.phone || "")}"></div></div>
      </div>
      ${cfg.consent ? `<label class="pf-consent"><input type="checkbox" id="pf-ok"${f.ok ? " checked" : ""}><span>${esc(cfg.consent.text)}</span></label>` : ""}
      <div class="imp-actions set-link phf-btns">
        ${cfg.sms ? `<button type="button" class="btn-primary" id="pf-sms">Send code by SMS</button>` : ""}
        ${cfg.whatsapp ? `<button type="button" class="${cfg.sms ? "btn-tinted" : "btn-primary"}" id="pf-wa">Send code on WhatsApp</button>` : ""}
      </div>
      <div id="pf-recap"></div>
      <p class="foot acct-msg" id="acct-msg"${f.err || none ? "" : " hidden"}>${esc(f.err || (none ? cfg.err || "Adding a phone number isn't switched on yet." : ""))}</p>
      <p class="foot">Optional. Your number is never shown to family, friends or anyone else: only to pilots rostered on the same flight as you who have shared theirs. <button type="button" class="linkish" id="pf-skip">${st.phone ? "Cancel" : "Skip, add it later in Settings"}</button></p>`;
    const take = () => { f.name = $("pf-name").value.trim(); f.phone = $("pf-num").value.trim(); f.ok = !!($("pf-ok") && $("pf-ok").checked); };
    const go = via => { take(); f.err = "";
      if (f.name.replace(/[^A-Za-z]/g, "").length < 2) return msg("Enter your name as it is on the roster, so pilots on your flight can be matched to you.");
      if (!/^\+[1-9]\d{7,14}$/.test(fullPhone(f.phone))) return msg("Enter your mobile number, for example +91 98765 43210.");
      if (!f.ok) return msg("Tick the box to agree before adding your number.");
      f.num = fullPhone(f.phone); f.via = via; (via === "sms" ? smsStart : waStart)(); };
    if ($("pf-sms")) $("pf-sms").onclick = () => go("sms");
    if ($("pf-wa")) $("pf-wa").onclick = () => go("whatsapp");
    if ($("pf-ok")) $("pf-ok").onchange = () => { f.ok = $("pf-ok").checked; };
    $("pf-skip").onclick = () => { pf = null; render(); };
    return;
  }
  box.innerHTML = `
    <h3 class="acct-h">Enter the code</h3>
    <div class="list fields"><div class="field"><label for="pf-code">Code</label><div class="ctl"><input id="pf-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="6-digit code" class="acct-code"></div></div></div>
    <div class="imp-actions set-link"><button type="button" class="btn-primary" id="pf-go">Verify</button><button type="button" class="btn-tinted" id="pf-again">Send a new code</button></div>
    <div id="pf-recap"></div>
    <p class="foot acct-msg good" id="acct-msg">${esc(f.err || `We've sent a 6-digit code ${f.via === "sms" ? "by SMS" : "on WhatsApp"} to ${prettyPhone(f.num)}.`)}</p>
    <p class="foot"><button type="button" class="linkish" id="pf-back">Change the number</button> · <button type="button" class="linkish" id="pf-skip">${st.phone ? "Cancel" : "Skip for now"}</button></p>`;
  if (f.err) $("acct-msg").classList.remove("good");
  const code = $("pf-code"), ver = () => (f.via === "sms" ? smsVerify : waVerify)(code.value.replace(/\D/g, ""));
  $("pf-go").onclick = ver;
  code.oninput = () => { if (code.value.replace(/\D/g, "").length === 6) ver(); };
  code.onkeydown = e => { if (e.key === "Enter"){ e.preventDefault(); ver(); } };
  $("pf-again").onclick = () => Date.now() - (f.sentAt || 0) < 30000 ? msg("Wait a few seconds, then ask for a new code.") : (f.via === "sms" ? smsStart : waStart)();
  $("pf-back").onclick = () => { f.stage = "form"; f.err = ""; render(); };
  $("pf-skip").onclick = () => { pf = null; render(); };
  setTimeout(() => code.focus(), 50);
}
const consentBody = () => ({name: pf.name, consent: true, v: cfg.consent.v});
const codeSent = () => { pf.stage = "code"; pf.err = ""; pf.sentAt = Date.now(); render(); };
const codeErr = e => { pf.err = e.message; render(); };
async function waStart(){ ui("busy", "Sending…"); try { await api("POST", "/acct/phone/wa-start", {...consentBody(), phone: pf.num}); codeSent(); } catch(e){ codeErr(e); } }
async function waVerify(code){
  if (code.length !== 6) return msg("Enter the 6-digit code from WhatsApp.");
  ui("busy", "Checking…");
  try { phoneSaved(await api("POST", "/acct/phone/wa-verify", {...consentBody(), phone: pf.num, code})); } catch(e){ codeErr(e); }
}
async function smsStart(){
  ui("busy", "Sending…");
  try {
    if (!window.firebase || !window.firebase.auth){ await loadScript("lib/firebase/firebase-app-compat.js"); await loadScript("lib/firebase/firebase-auth-compat.js"); }
    if (!fb){ const app = firebase.initializeApp(cfg.firebase, "crewvault"); fb = {app, auth: app.auth()}; fb.auth.languageCode = "en"; }
    if (fb.verifier) { try { fb.verifier.clear(); } catch(e){} }
    const holder = document.createElement("div"); holder.id = "pf-recap-" + Date.now(); document.body.appendChild(holder);
    fb.verifier = new firebase.auth.RecaptchaVerifier(holder.id, {size: "invisible"}, fb.app);
    fb.confirm = await fb.auth.signInWithPhoneNumber(pf.num, fb.verifier);
    codeSent();
  } catch(e){ codeErr(new Error(smsError(e))); }
}
const smsError = e => { const c = e && e.code || "";
  return c === "auth/invalid-phone-number" ? "That number doesn't look right. Include the country code, for example +91." : c === "auth/too-many-requests" ? "Too many tries. Wait a while, or use WhatsApp." :
    c === "auth/invalid-verification-code" ? "That code isn't right." : c === "auth/code-expired" ? "That code has expired. Ask for a new one." : e && e.message && !c ? e.message : "The SMS couldn't be sent. Try again, or use WhatsApp."; };
async function smsVerify(code){
  if (code.length !== 6) return msg("Enter the 6-digit code from the SMS.");
  ui("busy", "Checking…");
  let cred;
  try { cred = await fb.confirm.confirm(code); } catch(e){ return codeErr(new Error(smsError(e))); }
  try {
    const r = await api("POST", "/acct/phone/firebase", {...consentBody(), idToken: await cred.user.getIdToken()});
    cred.user.delete().catch(() => fb.auth.signOut().catch(() => {})); // nothing about the number stays with Firebase
    phoneSaved(r);
  } catch(e){ fb.auth.signOut().catch(() => {}); codeErr(e); }
}
function phoneSaved(r){ st.phone = r.phone; st.pname = r.name; save(); pf = null; crewCache = null; render(); toast("Phone number added. Pilots on your flights who've shared theirs can see it."); publishRoster(true).catch(() => {}); }
async function removePhone(){
  const ok = await dlg({title: "Remove your phone number?", text: "Pilots on your flights stop seeing it straight away, and you stop seeing theirs. A record that you withdrew your consent is kept with your account.", buttons: [{label: "Cancel", value: null}, {label: "Remove", value: true, cls: "pri danger"}]});
  if (!ok) return;
  try { await api("DELETE", "/acct/phone"); st.phone = null; save(); crewCache = null; render(); toast("Your phone number was removed."); } catch(e){ toast(e.message); }
}
async function consentRecord(){
  let r; try { r = await api("GET", "/acct/consents"); } catch(e){ return toast(e.message); }
  const when = t => new Date(t).toLocaleString("en-IN", {day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"});
  const egT = x => x.action === "egca-given" ? `${when(x.at)}: consent given to share eGCA ID\n${x.name} · ${x.email} · ${x.egca} · ${x.flights ? "pilots on my flights" : ""}${x.flights && x.search ? " and " : ""}${x.search ? "search by name" : ""}\n"${x.text}"` : `${when(x.at)}: consent withdrawn, eGCA ID removed (${x.egca})`;
  const text = r.records.map(x => /^egca/.test(x.action || "") ? egT(x) : x.action === "given" ? `${when(x.at)}: consent given\n${x.name} · ${x.email} · ${prettyPhone(x.phone)} · checked by ${x.via === "whatsapp" ? "WhatsApp" : "SMS"}\n"${x.text}"` : `${when(x.at)}: consent withdrawn, number removed (${prettyPhone(x.phone)})`).join("\n\n");
  dlg({title: "Your consent record", text: text || "No record yet.", buttons: [{label: "Done", value: null, cls: "pri"}]});
}
// ---------- eGCA ID (optional) and licence number ----------
// The licence number is kept on this phone and in the encrypted backup only. The eGCA ID is shared only with consent:
// with pilots rostered on the same flight, and if chosen, with signed-in pilots who search the name. Only pilots who
// shared their own eGCA ID see others'.
let ef = null, ecfg = null, egCache = null;
const egcaWho = e => e.flights && e.search ? "pilots on your flights, and by name search" : e.search ? "pilots who search your name" : "pilots on your flights";
const EGID = /^[A-Z]{4,6}\d{8,12}$/;
async function egcaForm(box){
  if (!ecfg){ box.innerHTML = `<p class="foot">Loading…</p>`; try { ecfg = await api("GET", "/acct/egca/config"); } catch(e){ ecfg = {consent: null, err: e.message}; } }
  if (!ef) return render();
  const cur = st.egca || {flights: true, search: false};
  box.innerHTML = `
    <h3 class="acct-h">Your eGCA ID and licence</h3>
    <div class="list fields">
      <div class="field"><label for="ef-id">eGCA ID</label><div class="ctl"><input id="ef-id" autocomplete="off" autocapitalize="characters" placeholder="e.g. IPLTM2020012345" value="${esc(st.egca ? st.egca.id : get("cv-egca-own") || "")}"></div></div>
      <div class="field"><label for="ef-name">Name on the roster</label><div class="ctl"><input id="ef-name" autocomplete="name" placeholder="Capt First Last" value="${esc(st.ename || defaultName())}"></div></div>
      <div class="field"><label for="ef-lic">ATPL / CPL number</label><div class="ctl"><input id="ef-lic" autocomplete="off" autocapitalize="characters" placeholder="Kept private" value="${esc(get("cv-licence") || "")}"></div></div>
    </div>
    <p class="foot">Your licence number is kept on this phone and in your own encrypted backup. It is never shown to other pilots.</p>
    <h3 class="acct-h">Who can see your eGCA ID</h3>
    <div class="list">
      <label class="row"><span class="row-main"><span>Pilots on my flights</span><small>Filled in for pilots rostered on the same flight as you</small></span><input type="checkbox" id="ef-fl"${cur.flights ? " checked" : ""}></label>
      <label class="row"><span class="row-main"><span>Pilots who search my name</span><small>Signed-in CrewVault pilots who've shared their own eGCA ID</small></span><input type="checkbox" id="ef-se"${cur.search ? " checked" : ""}></label>
    </div>
    ${ecfg.consent ? `<label class="row acct-consent"><input type="checkbox" id="ef-ok"> <span class="foot">${esc(ecfg.consent.text)}</span></label>` : `<p class="foot">${esc(ecfg.err || "Sharing isn't available right now.")}</p>`}
    <div class="imp-actions set-link"><button type="button" class="btn-tinted" id="ef-x">Cancel</button><button type="button" class="btn-primary" id="ef-save">Save</button></div>
    <p class="foot acct-msg" id="acct-msg" hidden></p>`;
  $("ef-x").onclick = () => { ef = null; render(); };
  $("ef-save").onclick = saveEgca;
}
async function saveEgca(){
  const id = $("ef-id").value.replace(/\s+/g, "").toUpperCase(), name = $("ef-name").value.trim(), lic = $("ef-lic").value.trim().toUpperCase().slice(0, 20);
  const flights = $("ef-fl").checked, search = $("ef-se").checked;
  if (lic) set("cv-licence", lic); else try { ls().removeItem("cv-licence"); } catch(e){}
  if (id && !EGID.test(id)) return msg("An eGCA ID looks like IPLTM2020012345: letters, then numbers.");
  if (id) set("cv-egca-own", id);
  if (!id || (!flights && !search)){ // kept on this phone only
    if (st.egca){ try { await api("DELETE", "/acct/egca"); } catch(e){ return msg(e.message); } st.egca = null; save(); }
    ef = null; render(); return toast(id ? "Saved on this phone. It isn't shared with other pilots." : "Saved."); }
  if (!ecfg || !ecfg.consent) return msg("Sharing isn't available right now. Your details are saved on this phone.");
  if (!$("ef-ok").checked) return msg("Tick the consent to share your eGCA ID, or untick both choices to keep it on this phone.");
  ui("busy", "Saving…");
  try {
    const r = await api("PUT", "/acct/egca", {id, name, flights, search, consent: true, v: ecfg.consent.v});
    st.egca = r.egca; st.ename = r.name; save(); ef = null; egCache = null; render(); toast("Your eGCA ID is shared. Pilots on your flights who've shared theirs get it filled in.");
    publishRoster(true).catch(() => {});
  } catch(e){ render(); msg(e.message); }
}
async function removeEgca(){
  const ok = await dlg({title: "Stop sharing your eGCA ID?", text: "Other pilots stop getting it straight away, and you stop getting theirs. Your eGCA ID and licence number stay on this phone. A record that you withdrew your consent is kept with your account.", buttons: [{label: "Cancel", value: null}, {label: "Stop sharing", value: true, cls: "pri danger"}]});
  if (!ok) return;
  try { await api("DELETE", "/acct/egca"); st.egca = null; save(); egCache = null; render(); toast("Your eGCA ID is no longer shared."); } catch(e){ toast(e.message); }
}
// The eGCA IDs of pilots on my flights (last 6 months), for the eGCA upload in the Logbook.
async function crewEgca(){
  if (!signedIn() || !st.egca) return {list: [], note: signedIn() ? "Share your own eGCA ID in Settings, CrewVault account, to get the eGCA IDs of pilots on your flights." : ""};
  try { if (!egCache || Date.now() - egCache.at > 10 * 60e3){ await publishRoster(); egCache = {at: Date.now(), list: (await api("GET", "/acct/crewegca")).pilots || []}; } }
  catch(err){ return {list: [], note: err.offline ? "eGCA IDs from CrewVault need an internet connection." : err.message}; }
  return {list: egCache.list};
}
async function searchEgca(q){
  if (!signedIn() || !st.egca) throw new Error("Share your own eGCA ID in Settings, CrewVault account, to search for other pilots' eGCA IDs.");
  return (await api("GET", "/acct/egca/search?q=" + encodeURIComponent(q))).results || [];
}
// The numbers of pilots on a flight in this phone's roster (for the flight's details on the Roster tab).
let crewCache = null;
const istDay = t => new Date(+new Date(t) + 330 * 60e3).toISOString().slice(0, 10);
async function crewPhones(e){
  if (!signedIn()) return {matches: []};
  if (!st.phone) return {matches: [], note: "Add your phone number in Settings, CrewVault account, to see the numbers of pilots on your flights who've shared theirs."};
  try {
    if (!crewCache || Date.now() - crewCache.at > 5 * 60e3){ await publishRoster(); crewCache = {at: Date.now(), list: (await api("GET", "/acct/crewphones")).pilots || []}; }
  } catch(err){ return {matches: [], note: err.offline ? "Phone numbers need an internet connection." : err.message}; }
  const day = istDay(e.start || e.date), pilots = (e.crew && e.crew.cockpit) || [];
  const mine = crewCache.list.filter(p => p.flight === e.name && p.day === day);
  return {matches: pilots.map((c, i) => { const m = mine.find(p => p.crewName === c.name); return m ? {i, phone: m.phone, name: m.name} : null; }).filter(Boolean)};
}

function start(){
  render(); probe();
  try { const m = sessionStorage.getItem("cv-acct-msg"); if (m){ sessionStorage.removeItem("cv-acct-msg"); setTimeout(() => toast(m), 600); } } catch(e){}
  check();
  document.addEventListener("visibilitychange", () => { if (document.hidden){ if (st.dirty) push(); } else check(); });
  addEventListener("hashchange", () => { if (location.hash === "#settings") { lastCheck = 0; check(); } });
}
// The Family button (Roster page) and card (Home): straight to Family view in Settings, or to sign in first.
function openFamily(){
  if (isSoon()){ toast("Family view is coming soon."); return; }
  location.hash = "#settings";
  setTimeout(() => { const d = $("set-acct"); if (!d) return; d.open = true;
    ($("acct-fam") || d).scrollIntoView({block: "start", behavior: "smooth"});
    if (!signedIn()) msg("Sign in to share your roster with family. Each family member gets their own link to a read-only view.", true); }, 150);
}
document.addEventListener("click", e => { if (e.target.closest && e.target.closest("#rv-family, #h-family")) openFamily(); });
window.__cvAccount = {openFamily, soon: isSoon, state: () => st, snapshot, push, check, publish: () => publishRoster().catch(() => {}), crewPhones, crewEgca, searchEgca, signedIn: () => signedIn()};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
