// Friends: pilots with CrewVault accounts who share rosters with each other (from the start of this month on).
// Add a friend by searching their name (they appear with their airline), from their profile, with their friend code,
// by scanning their QR code, or with an invite link sent on WhatsApp. A request must be accepted; a code or link is the invitation itself.
// Server part: relay/accounts.js. Account and sync: account.js.
(() => {
"use strict";
const API = "https://roster-relay.sanjay7dudi.workers.dev";
const APP_LINK = "https://crewvault.pages.dev/crewvault-test/"; // the live app will use its own address
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast = m => window.toast && window.toast(m);
const dlg = o => window.__cvDialog(o);
const acct = () => window.__cvAccount;
const signedIn = () => !!(acct() && acct().state().token);
const get = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const AIRLINES = {ai: "Air India", aix: "Air India Express", akasa: "Akasa Air", indigo: "IndiGo", other: ""};
const ROLES = ["Captain", "Senior First Officer", "First Officer", "Junior First Officer", "Trainer", "Other"];
const RANK_ROLE = {cmdr: "Captain", sfo: "Senior First Officer", fo: "First Officer", jfo: "Junior First Officer"};

async function api(method, path, body){
  const st = acct().state();
  let r; try { r = await fetch(API + path, {method, headers: {"Content-Type": "application/json", Authorization: "Bearer " + st.token}, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store"}); }
  catch(e){ throw new Error("No internet connection. Try again when you're online."); }
  let j = {}; try { j = await r.json(); } catch(e){}
  if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
  return j;
}

// ---------- State ----------
let mode = "main", data = null, rosters = null, person = null, friendOpen = null, weekStart = null, loading = false, err = "";
const initials = n => String(n || "?").replace(/^(capt|captain|fo|sfo|jfo|mr|ms|mrs|dr)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?";
const sub = x => [x.role, x.airline].filter(Boolean).join(" · ");
const avatar = (n, cls) => `<span class="fr-av ${cls || ""}" aria-hidden="true">${esc(initials(n))}</span>`;

async function refresh(){
  if (!signedIn()) return render();
  loading = true; err = ""; render();
  try {
    data = await api("GET", "/acct/friends");
    rosters = data.friends.length ? (await api("GET", "/acct/friends/rosters")).friends : [];
    const st = acct().state(); st.friendsN = data.friends.length; acct().publish && acct().publish();
    const badge = $("fr-badge"); if (badge){ badge.textContent = data.incoming.length; badge.hidden = !data.incoming.length; }
  } catch(e){ err = e.message; }
  loading = false; render();
}

// ---------- My own roster, for the grid ----------
function myRoster(){
  let list = []; try { list = JSON.parse(get("srcdr-hist") || "[]"); } catch(e){}
  return list;
}
const dayKey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dutyDay = e => { const t = new Date(e.kind === "off" || !e.start ? e.date : e.start); return isNaN(t) ? null : dayKey(t); };
const T = d => new Date(d).toLocaleTimeString("en-GB", {hour: "2-digit", minute: "2-digit"});
function chip(e){
  const n = String(e.name || ""), route = String(e.route || "").replace(/[–-]/g, "→");
  if (e.kind === "flight") return {cls: "fl", txt: (/^DH/i.test(e.role || "") ? "DH " : "") + (route || n), key: "f:" + n};
  if (e.kind === "off") return /leave|\b(PL|SL|CL|EL|ML)\b/i.test(n) ? {cls: "lv", txt: "Leave", key: "lv"} : /standby|reserve/i.test(n) ? {cls: "sb", txt: "Standby", key: "sb"} : {cls: "off", txt: "Off", key: "off"};
  if (e.kind === "hotel" || e.kind === "stay") return {cls: "lay", txt: "Layover" + (e.stn ? " " + e.stn : ""), key: "lay"};
  return {cls: "gd", txt: n.replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ") || "Duty", key: "g"};
}
const byDay = list => { const m = new Map(); for (const e of list){ const k = dutyDay(e); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(e); } for (const v of m.values()) v.sort((a, b) => new Date(a.start || a.date) - new Date(b.start || b.date)); return m; };

// ---------- Screens ----------
function render(){
  const box = $("fr-main"); if (!box) return;
  $("fr-add").hidden = $("fr-req").hidden = !signedIn() || !(data && data.profile);
  if (!signedIn() && acct() && acct().soon && acct().soon()){
    box.innerHTML = `<div class="card fr-empty"><svg aria-hidden="true"><use href="#i-friends"/></svg><h2>See your friends' rosters</h2>
      <p>Add friends and see each other's flights, days off and layovers for this month, and when your rosters change.</p>
      <span class="soon-tag">Coming soon</span></div>`;
    return;
  }
  if (!signedIn()){
    box.innerHTML = `<div class="card fr-empty"><svg aria-hidden="true"><use href="#i-friends"/></svg><h2>See your friends' rosters</h2>
      <p>Sign in to CrewVault to add friends. You'll see each other's flights, days off and layovers for this month, and when your rosters change.</p>
      <button type="button" class="btn-primary" id="fr-signin">Sign in or create account</button></div>`;
    $("fr-signin").onclick = () => { location.hash = "settings"; setTimeout(() => { const d = $("set-acct"); if (d){ d.open = true; d.scrollIntoView({block: "start"}); $("acct-em")?.focus(); } }, 150); };
    return;
  }
  if (!data){ box.innerHTML = loading ? `<p class="foot fr-wait">Loading…</p>` : `<p class="foot fr-err">${esc(err)}</p><div class="imp-actions"><button type="button" class="btn-tinted" id="fr-retry">Try again</button></div>`; if ($("fr-retry")) $("fr-retry").onclick = refresh; return; }
  if (!data.profile || mode === "profile") return profileForm(box);
  if (mode === "add") return addScreen(box);
  if (mode === "person") return personScreen(box);
  if (mode === "friend") return friendScreen(box);
  if (mode === "requests") return requestsScreen(box);
  mainScreen(box);
}

function profileForm(box){
  const p = data.profile || {}, al = p.airline || AIRLINES[get("aix-airline")] || "", role = p.role || RANK_ROLE[get("aix-rank")] || "";
  box.innerHTML = `<p class="foot top">How other pilots see you on CrewVault. Only your name, role and airline are shown, never your email.</p>
    <div class="list fields">
      <div class="field"><label for="fp-name">Name</label><div class="ctl"><input id="fp-name" autocomplete="name" placeholder="As pilots know you" value="${esc(p.name || "")}"></div></div>
      <div class="field"><label for="fp-al">Airline</label><div class="ctl"><input id="fp-al" list="fp-als" placeholder="Airline" value="${esc(al)}"><datalist id="fp-als">${Object.values(AIRLINES).filter(Boolean).map(a => `<option value="${esc(a)}">`).join("")}</datalist></div></div>
      <div class="field"><label for="fp-role">Role</label><div class="ctl"><select id="fp-role" class="pf-sel">${ROLES.map(r => `<option${r === role ? " selected" : ""}>${r}</option>`).join("")}</select></div></div>
    </div>
    <label class="fr-check"><input type="checkbox" id="fp-find"${p.searchable === false ? "" : " checked"}> <span><b>Let pilots find me by name</b><small>Your name, role and airline show when they search. They still need your OK to see your roster.</small></span></label>
    <div class="imp-actions"><button type="button" class="btn-primary" id="fp-save">${data.profile ? "Save" : "Continue"}</button>${data.profile ? `<button type="button" class="btn-tinted" id="fp-cancel">Cancel</button>` : ""}</div>
    <p class="foot fr-err" id="fp-msg"></p>`;
  $("fp-save").onclick = async () => {
    try { const r = await api("PUT", "/acct/profile", {name: $("fp-name").value, airline: $("fp-al").value, role: $("fp-role").value, searchable: $("fp-find").checked});
      data.profile = r.profile; mode = "main"; render(); refresh(); applyPending(); }
    catch(e){ $("fp-msg").textContent = e.message; }
  };
  if ($("fp-cancel")) $("fp-cancel").onclick = () => { mode = "main"; render(); };
}

function mainScreen(box){
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (!weekStart){ weekStart = new Date(today); weekStart.setDate(weekStart.getDate() - 1); }
  const first = new Date(today.getFullYear(), today.getMonth(), 1), last = new Date(today.getFullYear(), today.getMonth() + 2, 0);
  const days = Array.from({length: 7}, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d; });
  const mine = byDay(myRoster()), rows = [{id: "me", name: "You", sub: data.profile.name, map: mine}];
  for (const f of rosters || []) rows.push({id: f.id, name: f.name, sub: sub(f), map: byDay(f.roster || []), f});
  const isOff = (map, k) => (map.get(k) || []).some(e => e.kind === "off" && chip(e).cls === "off");
  const fl = (map, k) => new Set((map.get(k) || []).filter(e => e.kind === "flight").map(e => e.name));
  const fmtH = d => `<span class="fr-dow">${d.toLocaleDateString("en-IN", {weekday: "short"})}</span><span class="fr-dn">${d.getDate()}</span>`;
  const changed = (rosters || []).filter(f => f.changes && Date.now() - f.changes.at < 3 * 864e5);
  const req = data.incoming.length;
  box.innerHTML = `
    ${req ? `<button type="button" class="card fr-reqcard" id="fr-reqcard"><b>${req} friend ${req === 1 ? "request" : "requests"}</b><span>Tap to see ${req === 1 ? "it" : "them"}</span></button>` : ""}
    ${changed.map(f => `<button type="button" class="card fr-upd" data-open="${esc(f.id)}"><b>${esc(f.name)} has a roster update</b><span>${f.changes.items.slice(0, 2).map(c => esc(dayLabel(c.day) + ": " + (c.now || "nothing"))).join(" · ")}${f.changes.items.length > 2 ? " · …" : ""}</span></button>`).join("")}
    <div class="fr-nav"><button type="button" class="icon-btn" id="fr-prev" aria-label="Earlier days"${days[0] <= first ? " disabled" : ""}><span class="chev back" aria-hidden="true"></span></button>
      <h2>${weekStart.toLocaleDateString("en-IN", {month: "long", year: "numeric"})}</h2>
      <button type="button" class="icon-btn" id="fr-next" aria-label="Later days"${days[6] >= last ? " disabled" : ""}><span class="chev" aria-hidden="true"></span></button></div>
    <div class="fr-grid" role="table" aria-label="Rosters this week">
      <div class="fr-row fr-head" role="row"><div class="fr-who" role="columnheader"></div>${days.map(d => `<div class="fr-day${dayKey(d) === dayKey(today) ? " today" : ""}" role="columnheader">${fmtH(d)}</div>`).join("")}</div>
      ${rows.map(r => `<div class="fr-row" role="row"><button type="button" class="fr-who" role="rowheader"${r.f ? ` data-open="${esc(r.id)}"` : ""}>${avatar(r.sub && r.id === "me" ? r.sub : r.name, r.id === "me" ? "me" : "")}<span>${esc(r.name)}</span></button>
        ${days.map(d => { const k = dayKey(d), list = r.map.get(k) || [];
          const both = r.id !== "me" && isOff(r.map, k) && isOff(mine, k), together = r.id !== "me" && [...fl(r.map, k)].some(n => fl(mine, k).has(n));
          return `<div class="fr-cell${dayKey(d) === dayKey(today) ? " today" : ""}" role="cell">${list.filter(e => e.kind !== "hotel" || list.length < 3).slice(0, 4).map(e => { const c = chip(e); return `<span class="fr-chip ${c.cls}">${esc(c.txt)}</span>`; }).join("")}${both ? `<span class="fr-tag both">Both off</span>` : ""}${together ? `<span class="fr-tag tog">Together</span>` : ""}</div>`; }).join("")}</div>`).join("")}
    </div>
    ${(rosters || []).length ? "" : `<div class="card fr-empty small"><h2>Add your friends</h2><p>Search for a pilot by name, or invite friends with your code, QR code or a link on WhatsApp.</p><button type="button" class="btn-primary" id="fr-add2">Add a friend</button></div>`}
    <p class="foot">Friends see your roster from the start of this month, with flights, times, layovers and the pilots' names. Never SAP IDs, pay or your logbook. ${loading ? "Updating…" : `<button type="button" class="linkish" id="fr-refresh">Refresh</button>`} · <button type="button" class="linkish" id="fr-prof">Edit my profile</button></p>`;
  $("fr-prev").onclick = () => { weekStart.setDate(weekStart.getDate() - 7); if (weekStart < first) weekStart = new Date(first); render(); };
  $("fr-next").onclick = () => { weekStart.setDate(weekStart.getDate() + 7); render(); };
  if ($("fr-add2")) $("fr-add2").onclick = () => go("add");
  if ($("fr-reqcard")) $("fr-reqcard").onclick = () => go("requests");
  if ($("fr-refresh")) $("fr-refresh").onclick = refresh;
  $("fr-prof").onclick = () => go("profile");
  box.querySelectorAll("[data-open]").forEach(b => b.onclick = () => { friendOpen = b.dataset.open; go("friend"); });
}
const dayLabel = k => new Date(k + "T00:00:00").toLocaleDateString("en-IN", {weekday: "short", day: "numeric", month: "short"});

function back(box, title){ return `<div class="fr-back"><button type="button" class="pill" id="fr-backbtn"><span class="chev back" aria-hidden="true"></span> Back</button><h2>${esc(title)}</h2></div>`; }
function go(m){ mode = m; render(); window.scrollTo(0, 0); const b = $("fr-backbtn"); if (b) b.onclick = () => { mode = m === "person" && person && person.from === "add" ? "add" : "main"; render(); }; }

let q = "", results = [], searchT;
function addScreen(box){
  const code = data.code || "";
  box.innerHTML = back(box, "Add a friend") + `
    <div class="fr-search"><input id="fr-q" type="search" placeholder="Search pilots by name" autocomplete="off" autocapitalize="words" value="${esc(q)}" aria-label="Search pilots by name"></div>
    <div class="list fr-results" id="fr-res">${resultsHTML()}</div>
    <h3 class="acct-h">Invite with your code</h3>
    <div class="card fr-code"><div class="fr-qr" id="fr-qr" aria-label="QR code for your invite link"></div>
      <div><span class="fr-codetxt">${esc(code)}</span><small>Your friend scans this QR code with their phone's camera, or types your code in CrewVault.</small></div></div>
    <div class="imp-actions"><button type="button" class="btn-primary" id="fr-share">Share invite link</button><button type="button" class="btn-tinted" id="fr-copy">Copy code</button></div>
    <h3 class="acct-h">Have a friend's code?</h3>
    <div class="list fields"><div class="field"><label for="fr-code-in">Code</label><div class="ctl"><input id="fr-code-in" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX" maxlength="9"></div></div></div>
    <div class="imp-actions"><button type="button" class="btn-tinted" id="fr-code-go">Add friend</button></div>
    <p class="foot">A code or invite link adds you as friends straight away. To stop someone using your old code, <button type="button" class="linkish" id="fr-newcode">make a new code</button>.</p>`;
  go.bind(null, "add"); const b = $("fr-backbtn"); b.onclick = () => { mode = "main"; render(); };
  qr($("fr-qr"), inviteLink());
  const inp = $("fr-q");
  inp.oninput = () => { q = inp.value; clearTimeout(searchT); searchT = setTimeout(search, 300); };
  wireResults();
  $("fr-share").onclick = shareInvite;
  $("fr-copy").onclick = () => copy(code, "Code copied.");
  $("fr-code-go").onclick = async () => { const c = $("fr-code-in").value; try { const r = await api("POST", "/acct/friends/add", {code: c}); toast("You're now friends with " + r.friend.name + "."); mode = "main"; refresh(); } catch(e){ toast(e.message); } };
  $("fr-newcode").onclick = async () => { const ok = await dlg({title: "Make a new code?", text: "Your current code and invite link stop working. Friends you already have stay.", buttons: [{label: "Cancel", value: null}, {label: "New code", value: true, cls: "pri"}]}); if (!ok) return;
    try { data.code = (await api("POST", "/acct/friends/newcode", {})).code; render(); } catch(e){ toast(e.message); } };
}
function resultsHTML(){
  if (q.trim().length < 2) return "";
  if (!results.length) return `<div class="row"><span class="row-main"><small>No pilots found. They may not be on CrewVault yet, or may have chosen not to be found: invite them with your code.</small></span></div>`;
  return results.map(x => `<button type="button" class="row link fr-person" data-pid="${esc(x.id)}">${avatar(x.name)}<span class="row-main"><span>${esc(x.name)}</span><small>${esc(sub(x))}</small></span>${stLabel(x.status)}</button>`).join("");
}
const stLabel = s => s === "friend" ? `<span class="fr-st ok">Friends</span>` : s === "sent" ? `<span class="fr-st">Requested</span>` : s === "received" ? `<span class="fr-st new">Wants to add you</span>` : "";
function wireResults(){ document.querySelectorAll(".fr-person").forEach(b => b.onclick = () => openPerson(b.dataset.pid, "add")); }
async function search(){
  if (q.trim().length < 2){ results = []; const r = $("fr-res"); if (r) r.innerHTML = ""; return; }
  try { results = (await api("GET", "/acct/search?q=" + encodeURIComponent(q.trim()))).results; } catch(e){ results = []; toast(e.message); }
  const r = $("fr-res"); if (r){ r.innerHTML = resultsHTML(); wireResults(); }
}
async function openPerson(pid, from){
  try { person = Object.assign(await api("GET", "/acct/person/" + pid), {from}); go("person"); } catch(e){ toast(e.message); }
}
function personScreen(box){
  const p = person, act = p.status === "friend" ? `<button type="button" class="btn-tinted" id="fp-open">See roster</button>`
    : p.status === "sent" ? `<button type="button" class="btn-tinted" id="fp-cancel">Cancel request</button>`
    : p.status === "received" ? `<button type="button" class="btn-primary" id="fp-acc">Accept friend request</button>` : `<button type="button" class="btn-primary" id="fp-add">Add friend</button>`;
  box.innerHTML = back(box, "Profile") + `
    <div class="card fr-prof">${avatar(p.name, "big")}<div><h2>${esc(p.name)}</h2><p>${esc(sub(p))}</p><p class="fr-n">${p.friends} ${p.friends === 1 ? "friend" : "friends"} on CrewVault</p></div></div>
    <div class="imp-actions">${act}</div>
    ${p.status === "friend" ? "" : `<div class="card fr-locked"><svg aria-hidden="true"><use href="#i-roster"/></svg><b>${p.status === "sent" ? "Request sent" : "You're not friends yet"}</b><p>${p.status === "sent" ? `When ${esc(p.name)} accepts, you'll see each other's rosters.` : `Send a friend request to see when ${esc(p.name)} is flying. They'll see your roster too.`}</p></div>`}`;
  $("fr-backbtn").onclick = () => { mode = p.from === "add" ? "add" : "main"; render(); };
  const act2 = async (path, body, msgTxt) => { try { const r = await api("POST", path, body); p.status = r.status; toast(msgTxt); refresh(); render(); } catch(e){ toast(e.message); } };
  if ($("fp-add")) $("fp-add").onclick = () => act2("/acct/friends/add", {id: p.id}, "Friend request sent to " + p.name + ".");
  if ($("fp-acc")) $("fp-acc").onclick = () => act2("/acct/friends/accept", {id: p.id}, "You're now friends with " + p.name + ".");
  if ($("fp-cancel")) $("fp-cancel").onclick = async () => { try { await api("DELETE", "/acct/friends/" + p.id); p.status = "none"; render(); refresh(); } catch(e){ toast(e.message); } };
  if ($("fp-open")) $("fp-open").onclick = () => { friendOpen = p.id; go("friend"); };
  results = results.map(x => x.id === p.id ? Object.assign(x, {status: p.status}) : x);
}
function requestsScreen(box){
  const inc = data.incoming, out = data.outgoing;
  box.innerHTML = back(box, "Friend requests") + `
    <h3 class="acct-h">Waiting for you</h3>
    <div class="list">${inc.length ? inc.map(x => `<div class="row">${avatar(x.name)}<span class="row-main"><span>${esc(x.name)}</span><small>${esc(sub(x))}</small></span><button type="button" class="pill" data-acc="${esc(x.id)}">Accept</button><button type="button" class="pill danger" data-dec="${esc(x.id)}">Decline</button></div>`).join("") : `<div class="row"><span class="row-main"><small>No requests waiting.</small></span></div>`}</div>
    <h3 class="acct-h">Sent by you</h3>
    <div class="list">${out.length ? out.map(x => `<div class="row">${avatar(x.name)}<span class="row-main"><span>${esc(x.name)}</span><small>${esc(sub(x))}</small></span><button type="button" class="pill" data-can="${esc(x.id)}">Cancel</button></div>`).join("") : `<div class="row"><span class="row-main"><small>No requests sent.</small></span></div>`}</div>`;
  $("fr-backbtn").onclick = () => { mode = "main"; render(); };
  const run = async (fn, m) => { try { await fn(); if (m) toast(m); await refresh(); mode = "requests"; render(); } catch(e){ toast(e.message); } };
  box.querySelectorAll("[data-acc]").forEach(b => b.onclick = () => run(() => api("POST", "/acct/friends/accept", {id: b.dataset.acc}), "Friend added."));
  box.querySelectorAll("[data-dec]").forEach(b => b.onclick = () => run(() => api("POST", "/acct/friends/decline", {id: b.dataset.dec})));
  box.querySelectorAll("[data-can]").forEach(b => b.onclick = () => run(() => api("DELETE", "/acct/friends/" + b.dataset.can)));
}
function friendScreen(box){
  const f = (rosters || []).find(x => x.id === friendOpen); if (!f){ mode = "main"; return render(); }
  const days = [...byDay(f.roster || [])].sort((a, b) => a[0] < b[0] ? -1 : 1), todayK = dayKey(new Date());
  const line = e => { const c = chip(e);
    const pilots = (e.pilots || []).map(p => `${esc(p.name)}${p.pos ? ` <small>(${esc(p.pos)})</small>` : ""}`).join(", ");
    return `<div class="row fr-line"><span class="fr-chip ${c.cls}">${esc(e.kind === "flight" ? e.name : c.txt)}</span><span class="row-main"><span>${e.kind === "flight" ? esc(String(e.route || "").replace(/[–-]/g, " → ")) : ""}</span>${pilots ? `<small>${pilots}</small>` : ""}${e.reg || e.ac ? `<small>${esc([e.ac, e.reg].filter(Boolean).join(" · "))}</small>` : ""}</span>${e.start ? `<span class="fr-time">${T(e.start)}${e.arr ? "–" + T(e.arr) : ""}</span>` : ""}</div>`; };
  box.innerHTML = back(box, f.name) + `
    <div class="card fr-prof">${avatar(f.name, "big")}<div><h2>${esc(f.name)}</h2><p>${esc(sub(f))}</p><p class="fr-n">${f.updatedAt ? "Roster updated " + new Date(f.updatedAt).toLocaleString("en-IN", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}) : "Hasn't shared a roster yet"}</p></div></div>
    ${f.changes && f.changes.items.length ? `<h3 class="acct-h">Latest changes</h3><div class="list">${f.changes.items.map(c => `<div class="row"><span class="row-main"><span>${esc(dayLabel(c.day))}</span><small>${c.was ? "Was " + esc(c.was) + " · " : ""}Now ${esc(c.now || "nothing")}</small></span></div>`).join("")}</div>` : ""}
    ${days.map(([k, list]) => `<h3 class="acct-h${k === todayK ? " today" : ""}">${k === todayK ? "Today · " : ""}${esc(dayLabel(k))}</h3><div class="list">${list.map(line).join("")}</div>`).join("") || `<p class="foot">No duties shared for this month yet.</p>`}
    <div class="list acct-end"><button type="button" class="row link danger" id="fr-unf"><span class="row-main">Remove ${esc(f.name)} from friends</span></button></div>`;
  $("fr-backbtn").onclick = () => { mode = "main"; render(); };
  $("fr-unf").onclick = async () => { const ok = await dlg({title: "Remove " + f.name + "?", text: "You stop seeing each other's rosters straight away.", buttons: [{label: "Cancel", value: null}, {label: "Remove", value: true, cls: "pri danger"}]}); if (!ok) return;
    try { await api("DELETE", "/acct/friends/" + f.id); mode = "main"; toast("Removed."); refresh(); } catch(e){ toast(e.message); } };
}

// ---------- Invite: link, QR code, WhatsApp message ----------
const inviteLink = () => APP_LINK + "#friend=" + String(data && data.code || "").replace(/-/g, "");
function inviteText(){
  return `Hi, I'd like us to share our rosters on CrewVault instead of sending screenshots. We'll both see each other's flights, days off and layovers, so it's easier to make plans.\n\nOpen this link to add me: ${inviteLink()}\n\nIf it asks for a code, mine is ${data.code}.\n\nCrewVault is free.`;
}
function shareInvite(){
  const text = inviteText(), SS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;
  if (SS) return SS.share({title: "CrewVault invite", text}).catch(() => {});
  if (navigator.share) return navigator.share({title: "CrewVault invite", text}).catch(() => {});
  copy(text, "Invite copied. Paste it in WhatsApp.");
}
function copy(t, m){ (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(m), () => dlg({title: "Copy this", text: t, buttons: [{label: "OK", value: null, cls: "pri"}]})); }
function qr(el, text){
  if (!el || typeof window.qrcode !== "function") return;
  const q = window.qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), s = 4, pad = 2, size = (n + pad * 2) * s; let path = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) path += `M${(c + pad) * s} ${(r + pad) * s}h${s}v${s}h-${s}z`;
  el.innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}

// A friend's invite link opened this app (…#friend=CODE): add them once signed in, with a profile.
let pending = null;
function takeLink(){
  const m = location.hash.match(/^#friend=([A-Za-z0-9-]{8,9})$/);
  if (!m) return false;
  pending = m[1]; try { sessionStorage.setItem("cv-friend-code", pending); } catch(e){}
  history.replaceState(null, "", location.pathname + location.search + "#friends"); return true;
}
async function applyPending(){
  if (!pending) try { pending = sessionStorage.getItem("cv-friend-code"); } catch(e){}
  if (!pending || !signedIn() || !data || !data.profile) return;
  const code = pending; pending = null; try { sessionStorage.removeItem("cv-friend-code"); } catch(e){}
  try { const r = await api("POST", "/acct/friends/add", {code}); toast("You're now friends with " + r.friend.name + "."); refresh(); }
  catch(e){ toast(e.message); }
}

function start(){
  const linked = takeLink();
  $("fr-add").onclick = () => go("add");
  $("fr-req").onclick = () => go("requests");
  addEventListener("hashchange", () => { if (takeLink() || location.hash === "#friends"){ mode = mode === "profile" ? mode : "main"; refresh().then(applyPending); } });
  if (linked || location.hash === "#friends"){ setTimeout(() => window.dispatchEvent(new HashChangeEvent("hashchange")), 0); }
  else if (signedIn()) setTimeout(() => refresh().then(applyPending), 1500);
  render();
}
window.__cvFriends = {refresh, state: () => ({mode, data, rosters})};
document.addEventListener("cv-acct-soon", () => render());
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
