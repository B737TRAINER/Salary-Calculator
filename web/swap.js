// CrewVault — Flight & Leave Swap.
// Pilots offer a flight or some leave days for swap; crew of the same airline, rank group (Captains & Commanders, or
// First Officers) and base see the offers. The base is asked once at sign-up (after the rank) and kept in Settings.
// Only what the pilot chooses to post is sent (one flight or the leave dates, what they want in return, a note, their name
// and, if they turn it on, a WhatsApp button). Never the roster, staff ID or pay. Every swap is still approved by the company.
// Test app: each phone has a random test id and its offers go on separate test boards. The live app will need an account.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const API = "https://roster-relay.sanjay7dudi.workers.dev";
const BASES = ["DEL", "BOM", "BLR", "MAA", "COK", "CCU", "HYD", "CNN", "TRV", "AMD", "JAI", "LKO", "CCJ", "TRZ"];
const BKEY = "cv-base", TID = "cv-swap-tid", WAKEY = "cv-swap-wa", SEEN = "cv-swap-seen";
const TEST = !!(window.__cvTestWeb || window.Capacitor);
const get = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const set = (k, v) => { try { v == null || v === "" ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch(e){} };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const toast = t => window.toast && window.toast(t);
const base = () => { const b = (get(BKEY) || "").toUpperCase(); return /^[A-Z]{3}$/.test(b) ? b : ""; };

// ---------- Who sees what ----------
const AL_NAME = {ai: "Air India", aix: "Air India Express", akasa: "Akasa Air", indigo: "IndiGo", other: "your airline"};
const airline = () => { const a = get("aix-airline") || "aix"; return AL_NAME[a] ? a : "other"; };
function group(){
  if (get("cvt-crew") === "cabin") return "cc";
  const a = airline(), R = window.__ranks;
  let v = R && R.current ? R.current(a) : "";
  if (R && R.free && R.free(a)) return /capt|cmdr|command|pic\b|de\b|tri\b|tre\b|ltc\b/i.test(get("cvt-rank-text") || "") ? "cap" : "fo";
  if (!v && (a === "ai" || a === "aix")) v = get("aix-rank") || "sc";
  if (!v) return "";
  return /^(sc|cmdr|capt|scapt|tcapt|de|tri|tre|ltc)$/.test(v) ? "cap" : "fo";
}
const GROUP_NAME = {cap: "Captains & Commanders", fo: "First Officers", cc: "Cabin crew"};
const board = () => ({al: airline(), grp: group(), base: base()});

// ---------- Server ----------
function testId(){ let t = get(TID); if (!/^[0-9a-f]{32}$/.test(t || "")){ t = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, "0")).join(""); set(TID, t); } return t; }
const token = () => { const A = window.__cvAccount, s = A && A.state && A.state(); return s && s.token || ""; };
const canUse = () => TEST || !!token();
async function api(op, body){
  const h = {"Content-Type": "application/json"};
  if (TEST) h["X-CV-Test"] = testId(); else if (token()) h.Authorization = "Bearer " + token();
  let r;
  try { r = await fetch(API + "/swap/" + op, {method: "POST", headers: h, body: JSON.stringify({...body, test: TEST, board: board()}), cache: "no-store"}); }
  catch(e){ throw new Error("No internet connection. Try again when you're online."); }
  let j = {}; try { j = await r.json(); } catch(e){}
  if (!r.ok) throw Object.assign(new Error(j.error || "Something went wrong. Try again."), {status: r.status});
  return j;
}

// ---------- The roster on this phone ----------
const DAY = 864e5, dkey = d => new Date(d).toISOString().slice(0, 10);
const todayKey = () => dkey(Date.now());
function roster(){ let a = []; try { a = JSON.parse(get("srcdr-hist") || "[]"); } catch(e){} return Array.isArray(a) ? a : []; }
function days(){ // what each roster day holds: "duty", "leave" or "off"
  const m = {}, list = roster();
  for (const e of list){ if (!e.date) continue; const k = dkey(e.date);
    const what = e.kind === "off" ? (/^Leave/.test(e.name || "") ? "leave" : /^Standby/.test(e.name || "") ? "duty" : "off") : e.kind === "flight" || e.kind === "ground" ? "duty" : "";
    if (!what) continue; if (m[k] !== "duty") m[k] = what === "off" && m[k] === "leave" ? "leave" : what; }
  const ks = Object.keys(m).sort(); return {m, first: ks[0] || "", last: ks[ks.length - 1] || ""};
}
// Flights and simulator duties (SIM, SIM_DUTY, FFS) can be offered.
const isSim = e => e.kind === "ground" && /SIM|FFS/i.test((e.name || "") + " " + (e.codes || []).join(" "));
const simCode = e => { const m = /\(([^)]+)\)/.exec(e.name || ""); return m ? m[1].replace(/_/g, " ") : "SIM"; };
const upcomingFlights = () => roster().filter(e => (e.kind === "flight" && !/^DHP$/i.test(e.role || "") || isSim(e)) && e.date && dkey(e.date) >= todayKey())
  .sort((a, b) => Date.parse(a.start || a.date) - Date.parse(b.start || b.date)).slice(0, 60);
const simEnd = e => e.arr || (e.start && e.mins ? new Date(Date.parse(e.start) + e.mins * 6e4).toISOString() : "");
const toItem = e => isSim(e) ? {kind: "sim", no: "SIM", stn: /^[A-Z]{3}$/.test(e.stn || "") ? e.stn : "", dep: e.start, arr: simEnd(e), rep: e.rep, blk: e.mins, ac: simCode(e)}
  : {kind: "flight", no: e.name, route: e.route, dep: e.start, arr: e.arr, rep: e.rep, blk: e.mins, ac: e.ac || ""};
// The coming days on the roster, for choosing a pattern or leave: flights and sims, layovers, off and leave days.
function dayList(n){
  const list = roster().filter(e => e.date).sort((a, b) => Date.parse(a.start || a.date) - Date.parse(b.start || b.date));
  const by = {}; for (const e of list){ const k = dkey(e.date); (by[k] = by[k] || []).push(e); }
  const home = base(), out = []; let at = "";
  const first = list.length ? dkey(list[0].date) : todayKey(), start = todayKey();
  for (let t = Date.parse(first < start ? first : start); out.length < n; t += DAY){
    const k = dkey(t), es = by[k] || [];
    const items = es.filter(e => e.kind === "flight" || isSim(e)).map(toItem);
    const offE = es.find(e => e.kind === "off"), hotel = es.find(e => e.kind === "hotel");
    const other = es.filter(e => e.kind === "ground" && !isSim(e)).map(e => String(e.name || "").replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " "));
    const away = !items.length && at && home && at !== home ? at : "";
    const lay = items.length ? "" : (hotel && hotel.stn) || away;
    for (const f of items) if (f.kind === "flight"){ const st = String(f.route || "").split(/[–-]/); at = st[st.length - 1] || at; }
    if (k >= start) out.push({date: k, items, lay, other, off: offE ? (/^Leave/.test(offE.name || "") ? "leave" : /^Standby/.test(offE.name || "") ? "" : "off") : "", offName: offE ? offE.name : ""});
  }
  return out;
}
const itemLine = f => f.kind === "sim" ? [f.ac || "SIM", f.dep && f.arr ? `${hm(f.dep)}–${hm(f.arr)}` : ""].filter(Boolean).join(" ")
  : `${fno(f.no)} ${String(f.route || "").split(/[–-]/).join("→")}${f.dep ? " " + hm(f.dep) : ""}`;
const daySummary = d => d.items.length ? d.items.map(itemLine).join(", ") : d.lay ? "Layover " + d.lay : d.offName ? d.offName : d.other.length ? d.other.join(", ") : "No duty";
function leaveBlocks(){ // upcoming runs of leave days
  const {m} = days(), ks = Object.keys(m).filter(k => m[k] === "leave" && k >= todayKey()).sort(), out = [];
  for (const k of ks){ const l = out[out.length - 1]; if (l && Date.parse(k) - Date.parse(l.to) === DAY) l.to = k; else out.push({from: k, to: k}); }
  const type = k => { const e = roster().find(e => e.kind === "off" && e.date && dkey(e.date) === k); const t = e && /\(([A-Z]{2,4})\)/.exec(e.name || ""); return t ? t[1] : "PL"; };
  return out.map(b => ({...b, type: type(b.from)}));
}

// ---------- Words ----------
const two = n => String(n).padStart(2, "0");
const hm = d => { d = new Date(d); return two(d.getHours()) + ":" + two(d.getMinutes()); };
const dlong = k => new Date(k + "T00:00:00Z").toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short", timeZone: "UTC"});
const dshort = k => new Date(k + "T00:00:00Z").toLocaleDateString("en-GB", {day: "numeric", month: "short", timeZone: "UTC"});
const range = (a, b) => !b || a === b ? dshort(a) : a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)} – ${dshort(b)}` : `${dshort(a)} – ${dshort(b)}`;
const nDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1;
const blk = m => m ? `${Math.floor(m / 60)}:${two(m % 60)} block` : "";
function ago(t){ const m = Math.round((Date.now() - t) / 60000); if (m < 2) return "Posted just now"; if (m < 60) return `Posted ${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `Posted ${h} h ago`; const d = Math.round(h / 24); return d === 1 ? "Posted yesterday" : `Posted ${d} days ago`; }
const fno = n => String(n || "").replace(/^([A-Z]{2}|[A-Z]\d|\d[A-Z])(\d)/, "$1 $2");
function routeLine(f){
  if (f.kind === "sim") return [f.stn, f.dep && f.arr ? `${hm(f.dep)} – ${hm(f.arr)}` : f.dep ? hm(f.dep) : ""].filter(Boolean).join(" · ") || "Simulator";
  const st = String(f.route || "").split(/[–-]/);
  if (st.length === 2 && f.dep && f.arr) return `${st[0]} ${hm(f.dep)} → ${st[1]} ${hm(f.arr)}`;
  return st.join(" → ");
}
function wantText(w, mode){
  if (!w || w.kind === "any") return mode === "leave" ? "Any dates (talk to me)" : "Any day (talk to me)";
  if (w.kind === "dates") return range(w.from, w.to);
  if (w.kind === "off") return "Off days";
  if (w.kind === "leave") return "Leave days";
  return "A similar duty";
}
// What fits this pilot, from their own roster (worked out on this phone).
function match(o){
  const {m, first, last} = days(); if (!first) return "";
  const known = k => k >= first && k <= last;
  if (o.mode === "flight"){ const ks = o.days ? o.days.map(d => d.date) : [o.flight.date];
    if (!ks.every(known)) return ""; const free = ks.filter(k => m[k] !== "duty" && m[k] !== "leave").length;
    if (ks.length === 1) return free ? `You are free on ${dshort(ks[0])}` : "";
    return free === ks.length ? `You are free on all ${ks.length} days` : free ? `You are free on ${free} of ${ks.length} days` : ""; }
  if (o.want && o.want.kind === "dates"){ const ks = []; for (let t = Date.parse(o.want.from); t <= Date.parse(o.want.to); t += DAY) ks.push(dkey(t));
    const mine = ks.filter(k => m[k] === "leave"); if (mine.length) return `You have leave on ${range(mine[0], mine[mine.length - 1])}`; }
  return "";
}

// ---------- Base: asked at sign-up, kept in Settings ----------
function askBase(done){
  const d = document.createElement("dialog"); d.className = "al-dlg sw-bq";
  d.innerHTML = `<h2>What's your base?</h2><p>Your flight and leave swaps are shown to crew at this base, and you see theirs. You can change it later in Settings.</p>
    <div class="bq-grid">${BASES.map(b => `<button type="button" data-b="${b}">${b}</button>`).join("")}<button type="button" class="oth" data-b="">Other…</button></div>
    <div class="bq-other" hidden><input class="bq-in" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" aria-label="Base code"><p class="bq-hint">Type your base's 3-letter airport code.</p></div>
    <div class="al-btns"><button type="button" class="bq-go" disabled>Continue</button></div>`;
  let pick = "", other = false; const inp = d.querySelector(".bq-in"), go = d.querySelector(".bq-go");
  const ok = () => { go.disabled = other ? !/^[A-Z]{3}$/.test(inp.value.trim().toUpperCase()) : !pick; };
  d.querySelector(".bq-grid").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    other = !b.dataset.b; pick = b.dataset.b; d.querySelectorAll(".bq-grid button").forEach(x => x.classList.toggle("on", x === b));
    d.querySelector(".bq-other").hidden = !other; if (other) inp.focus(); ok(); });
  inp.addEventListener("input", () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, ""); ok(); });
  go.addEventListener("click", () => { if (go.disabled) return; const v = other ? inp.value.trim().toUpperCase() : pick; d.close(); d.remove(); setBase(v); if (done) done(v); });
  d.addEventListener("cancel", e => e.preventDefault()); // an answer is needed
  document.body.appendChild(d); d.showModal();
}
function setBase(v){ set(BKEY, v); settings(); if (window.__profile && window.__profile.show) window.__profile.show(); refresh(true); if (sheet && !sheet.hidden) render(); document.dispatchEvent(new Event("cv-base")); }
function settings(){
  const sum = [...document.querySelectorAll("#v-settings details.pf-box summary")].find(s => /Airline and rank|Airline, rank and base/.test(s.textContent));
  if (!sum) return;
  const t = [...sum.querySelectorAll("span")].find(s => /^(Airline and rank|Airline, rank and base)$/.test(s.textContent.trim())); if (t) t.textContent = "Airline, rank and base";
  const rk = $("pf-rank"), list = rk ? rk.closest(".list") : sum.parentNode.querySelector(".list.fields");
  if (!list) return;
  let sel = $("pf-base");
  if (!sel){
    list.insertAdjacentHTML("beforeend", `<div class="field"><label for="pf-base">My base</label><div class="ctl"><select id="pf-base" class="pf-sel"></select></div></div>
      <div class="field" id="pf-base-o" hidden><label for="pf-base-in">Base code</label><div class="ctl"><input id="pf-base-in" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="e.g. GOI"></div></div>`);
    sel = $("pf-base");
    sel.addEventListener("change", () => { if (sel.value === "*"){ $("pf-base-o").hidden = false; $("pf-base-in").value = ""; $("pf-base-in").focus(); return; }
      $("pf-base-o").hidden = true; setBase(sel.value); toast("Base saved: " + sel.value); });
    $("pf-base-in").addEventListener("input", e => { const i = e.target; i.value = i.value.toUpperCase().replace(/[^A-Z]/g, "");
      if (i.value.length === 3){ setBase(i.value); toast("Base saved: " + i.value); } });
  }
  const b = base(), list2 = BASES.includes(b) || !b ? BASES : [...BASES, b];
  sel.innerHTML = (b ? "" : `<option value="" selected disabled>Choose your base</option>`) + list2.map(x => `<option value="${x}"${x === b ? " selected" : ""}>${x}</option>`).join("") + `<option value="*">Other…</option>`;
}

// ---------- The sheet ----------
let S = {mode: "flight", page: "board", data: null, busy: false, pick: null, err: ""};
let lastLoad = 0, sheet = null, scrim = null;
function build(){
  if (sheet) return;
  scrim = document.createElement("div"); scrim.className = "scrim"; scrim.hidden = true; scrim.addEventListener("click", close);
  sheet = document.createElement("section"); sheet.className = "sheet sw-sheet"; sheet.hidden = true;
  sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "sw-t");
  sheet.innerHTML = `<div class="sheet-head"><div class="grabber" aria-hidden="true"></div><button type="button" class="pill sw-back" hidden>‹ Back</button><h2 id="sw-t">Flight &amp; Leave Swap</h2><button type="button" class="pill sw-x">Done</button></div><div class="sheet-body" id="sw-body"></div>`;
  document.body.append(scrim, sheet);
  sheet.querySelector(".sw-x").addEventListener("click", close);
  sheet.querySelector(".sw-back").addEventListener("click", () => { S.page = "board"; S.err = ""; render(); });
  sheet.addEventListener("click", onClick);
  sheet.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
}
function open(mode){
  build(); if (mode) S.mode = mode; S.page = "board"; S.err = "";
  scrim.hidden = false; sheet.hidden = false;
  requestAnimationFrame(() => { scrim.classList.add("on"); sheet.classList.add("on"); });
  document.body.style.overflow = "hidden"; render(); refresh(true);
}
function close(){
  if (!sheet || sheet.hidden) return;
  sheet.classList.remove("on"); scrim.classList.remove("on");
  setTimeout(() => { sheet.hidden = true; scrim.hidden = true; }, 420); document.body.style.overflow = "";
  markSeen(); badge();
}

async function refresh(force){
  if (!canUse() || !base() || !group()) { badge(); return; }
  if (!force && Date.now() - lastLoad < 5 * 60000) return;
  lastLoad = Date.now();
  try { S.data = await api("list", {}); S.err = ""; } catch(e){ S.err = e.message; }
  badge(); if (sheet && !sheet.hidden) render();
}
// The red number on Home: new requests on my offers, new replies to me, and new offers from others.
function counts(){
  const o = (S.data && S.data.offers) || [], seen = new Set((get(SEEN) || "").split(",").filter(Boolean));
  const reqs = o.filter(x => x.mine).reduce((n, x) => n + x.reqs.filter(r => r.state === "new").length, 0);
  const reps = o.filter(x => !x.mine && x.myReq && x.myReq.state !== "new" && x.myReq.state !== "seen" && !seen.has("r" + x.id + x.myReq.state)).length;
  const offers = o.filter(x => !x.mine && !seen.has(x.id)).length;
  return {reqs, reps, offers, all: reqs + reps + offers};
}
function markSeen(){
  const o = (S.data && S.data.offers) || [];
  set(SEEN, o.filter(x => !x.mine).flatMap(x => [x.id, x.myReq ? "r" + x.id + x.myReq.state : ""]).filter(Boolean).join(","));
}
function badge(){
  const n = $("sc-swap-n"); if (!n) return;
  const c = counts().all; n.hidden = !c; n.textContent = c > 9 ? "9+" : String(c);
}

const icon = `<svg aria-hidden="true"><use href="#i-roster"/></svg>`;
function render(){
  if (!sheet) return;
  const body = $("sw-body"), back = sheet.querySelector(".sw-back");
  back.hidden = S.page === "board";
  $("sw-t").textContent = S.page === "board" ? "Flight & Leave Swap" : S.page === "mine" ? "My offers" : S.mode === "flight" ? "Offer a flight or sim" : "Offer my leave";
  // Live app: until sign-in is confirmed switched on (and the pilot signed in), Swaps show as Coming Soon.
  const soon = !TEST && !token() && (get("cv-acct-soon") !== "0" || (window.__cvAccount && window.__cvAccount.soon && window.__cvAccount.soon()));
  if (!canUse() && soon){ body.innerHTML = segH() + `<div class="sw-card sw-lock"><span class="sw-soon">Coming Soon</span><p class="sw-lt">Flight &amp; Leave Swap</p><p class="sw-meta">Offer a flight, a whole pattern, sims or your leave, and see what crew at your base offer. It opens once CrewVault sign-in is switched on, so every offer comes from verified crew of your airline.</p>${base() ? `<p class="sw-meta">Your base: <b>${esc(base())}</b>. You're all set for when it opens.</p><a class="sw-link" href="#settings" data-sw-close>Change it in Settings</a>` : `<button type="button" class="btn-primary" data-sw="base">Set my base now</button>`}</div>`; return; }
  if (!canUse()){ body.innerHTML = `<div class="sw-card sw-lock"><div class="ic">🔒</div><p class="sw-lt">Sign in to use Swaps</p><p class="sw-meta">Swaps are only for verified crew, so every offer comes from a real pilot of your airline. Captains and Commanders see each other's offers; First Officers see theirs; both by base.</p><a class="btn-primary" href="#settings" data-sw-close>Sign in or create account</a></div>`; return; }
  if (!base() || !group()){ body.innerHTML = segH() + `<div class="sw-card sw-lock"><div class="ic">📍</div><p class="sw-lt">Add your base first</p><p class="sw-meta">Swaps are shown only between crew at the same base. Set yours in Settings → Airline, rank and base.</p><button type="button" class="btn-primary" data-sw="base">Choose my base</button><a class="sw-link" href="#settings" data-sw-close>Open Settings</a></div>`; return; }
  if (S.page === "offer") return renderOffer(body);
  if (S.page === "mine") return renderMine(body);
  const all = (S.data && S.data.offers) || [], list = all.filter(o => o.mode === S.mode && !o.mine), mine = all.filter(o => o.mine);
  const newReq = mine.reduce((n, x) => n + x.reqs.filter(r => r.state === "new").length, 0);
  body.innerHTML = segH() + `<div class="sw-sub"><span class="sw-chip">${esc(GROUP_NAME[group()])} · ${esc(base())}</span><button type="button" class="sw-link" data-sw="mine">My offers${mine.length ? ` (${mine.length})` : ""}${newReq ? ` <b class="sw-dot">${newReq}</b>` : ""} ›</button></div>
    <button type="button" class="btn-primary sw-wide" data-sw="new">${S.mode === "flight" ? "Offer a flight or sim" : "Offer my leave"}</button>
    ${S.err ? `<p class="sw-err">${esc(S.err)}</p>` : ""}
    ${!S.data && !S.err ? `<p class="sw-empty">Loading offers…</p>` : list.length ? list.map(card).join("") : `<div class="sw-empty"><div class="ic">${icon}</div><p>No ${S.mode === "flight" ? "flights or sims" : "leave"} offered for swap at ${esc(base())} yet.</p></div>`}
    <p class="sw-note">Shown only to ${esc(GROUP_NAME[group()])} of ${esc(AL_NAME[airline()])} based in ${esc(base())}. Only an offer: every swap must still be requested and approved through your company's process.</p>`;
}
const segH = () => `<div class="seg sw-seg" role="radiogroup" aria-label="Swap type"><button type="button" role="radio" data-mode="flight" aria-checked="${S.mode === "flight"}">Flight Swap</button><button type="button" role="radio" data-mode="leave" aria-checked="${S.mode === "leave"}">Leave Swap</button></div>`;
function pattern(o){
  const ds = o.days, n = ds.length, all = ds.flatMap(d => d.items), sims = all.filter(i => i.kind === "sim").length, onlySim = sims === all.length;
  const fl = all.filter(i => i.kind === "flight"), f0 = fl[0], f9 = fl[fl.length - 1], dIdx = f => ds.findIndex(d => d.items.includes(f));
  const stn = (f, end) => { const st = String(f.route || "").split(/[–-]/); return end ? st[st.length - 1] : st[0]; };
  const tot = all.reduce((a, i) => a + (i.kind === "flight" ? i.blk || 0 : 0), 0);
  return `<div class="sw-top"><span class="sw-fl">${onlySim ? `Simulator · ${n} days <span class="sw-tag">SIM</span>` : `${n}-day pattern`}</span><span class="sw-dt">${esc(range(ds[0].date, ds[n - 1].date))}</span></div>
    ${f0 ? `<div class="sw-dep"><span>Departs</span><b>${esc(dlong(ds[dIdx(f0)].date))}${f0.dep ? " · " + hm(f0.dep) : ""} ${esc(stn(f0))}</b></div>
    <div class="sw-dep"><span>Back</span><b>${esc(dlong(ds[dIdx(f9)].date))}${f9.arr ? " · " + hm(f9.arr) : ""} ${esc(stn(f9, 1))}</b></div>` : ""}
    <ol class="sw-days">${ds.map((d, i) => `<li><span class="sw-dn">Day ${i + 1}</span><span class="sw-dd">${esc(dlong(d.date))}</span><span class="sw-di">${esc(d.items.length ? d.items.map(itemLine).join(", ") : d.lay ? "Layover " + d.lay : "No duty")}</span></li>`).join("")}</ol>
    <div class="sw-meta">${[fl.length ? `${fl.length} ${fl.length === 1 ? "flight" : "flights"}` : "", tot ? blk(tot) : "", sims && !onlySim ? `${sims} ${sims === 1 ? "sim" : "sims"}` : ""].filter(Boolean).map(esc).join(" · ")}</div>`;
}
function top(o){
  if (o.mode === "flight" && o.days && (o.days.length > 1 || o.days[0].items.length > 1)) return pattern(o);
  if (o.mode === "flight"){ const f = o.flight;
    return `<div class="sw-top"><span class="sw-fl">${f.kind === "sim" ? `Simulator <span class="sw-tag">SIM</span>` : esc(fno(f.no))}</span><span class="sw-dt">${esc(dlong(f.date))}</span></div><div class="sw-rt">${esc(f.kind === "sim" ? [f.ac, routeLine(f)].filter(Boolean).join(" · ") : routeLine(f))}</div>
      <div class="sw-meta">${[f.rep ? "Report " + hm(f.rep) : "", f.kind === "sim" ? (f.blk ? `${Math.floor(f.blk / 60)}:${two(f.blk % 60)} duty` : "") : blk(f.blk), f.kind === "sim" ? "" : f.ac].filter(Boolean).map(esc).join(" · ")}</div>`; }
  const l = o.leave;
  return `<div class="sw-top"><span class="sw-fl">${esc(l.type)} · ${nDays(l.from, l.to)} ${nDays(l.from, l.to) === 1 ? "day" : "days"}</span><span class="sw-dt">${esc(range(l.from, l.to))}</span></div>`;
}
function card(o){
  const m = match(o), r = o.myReq;
  const st = r ? (r.state === "declined" ? `<p class="sw-st no">Not this time: ${esc(o.name)} declined.</p>` : r.state === "replied" ? `<p class="sw-st ok"><b>${esc(o.name)} replied:</b> “${esc(r.reply)}”</p>` : `<p class="sw-st">You're interested. ${esc(o.name)} will see it in CrewVault.</p>`) : "";
  return `<div class="sw-card" data-id="${esc(o.id)}">${top(o)}
    <div class="sw-want"><b>${o.mode === "flight" ? "Wants in return" : "Wants instead"}:</b> ${esc(wantText(o.want, o.mode))}</div>
    ${o.note ? `<p class="sw-nt">“${esc(o.note)}”</p>` : ""}${m ? `<span class="sw-match">✓ ${esc(m)}</span>` : ""}
    <div class="sw-by"><span>${esc(o.name)}</span><span>${esc(ago(o.at))}</span></div>${st}
    <div class="sw-btns">${o.hasWa ? `<button type="button" class="btn-tinted sw-wa" data-sw="wa">WhatsApp</button>` : ""}<button type="button" class="btn-tinted" data-sw="int">${r ? "Change message" : "I'm interested"}</button></div></div>`;
}
function renderMine(body){
  const mine = ((S.data && S.data.offers) || []).filter(o => o.mine);
  body.innerHTML = (mine.length ? mine.map(o => `<div class="sw-card" data-id="${esc(o.id)}">${top(o)}
    <div class="sw-want"><b>You asked for:</b> ${esc(wantText(o.want, o.mode))}</div>
    ${o.reqs.length ? o.reqs.map(r => `<div class="sw-req" data-rid="${esc(r.rid)}"><b>${esc(r.name)}</b> is interested ${r.state === "new" ? `<span class="sw-tag">new</span>` : r.state === "declined" ? `<span class="sw-tag no">declined</span>` : r.state === "replied" ? `<span class="sw-tag ok">replied</span>` : ""}
      ${r.msg ? `<div class="sw-meta">“${esc(r.msg)}”</div>` : ""}${r.reply ? `<div class="sw-meta">You: “${esc(r.reply)}”</div>` : ""}
      ${r.state === "declined" ? "" : `<div class="sw-btns">${r.hasWa ? `<button type="button" class="btn-tinted sw-wa" data-sw="rwa">Reply on WhatsApp</button>` : `<button type="button" class="btn-tinted" data-sw="reply">${r.reply ? "Edit reply" : "Reply in CrewVault"}</button>`}<button type="button" class="btn-tinted" data-sw="decline">Decline</button></div>`}</div>`).join("")
      : `<p class="sw-meta sw-none">No one has asked yet. You'll see requests here, with a red number on Home.</p>`}
    <div class="sw-btns sw-end"><button type="button" class="btn-tinted danger" data-sw="withdraw">Withdraw offer</button><button type="button" class="btn-tinted" data-sw="done">Mark as swapped</button></div></div>`).join("")
    : `<div class="sw-empty"><div class="ic">${icon}</div><p>You haven't offered anything yet.</p></div>`)
    + `<p class="sw-note">Offers are removed by themselves once their dates have passed.</p>`;
  if (mine.some(o => o.reqs.some(r => r.state === "new"))) mine.forEach(o => { if (o.reqs.some(r => r.state === "new")) api("seen", {id: o.id}).then(() => { o.reqs.forEach(r => { if (r.state === "new") r.state = "seen"; }); badge(); }).catch(() => {}); });
}

// ---------- Offer form ----------
// Tap days to choose them (tap again to take one off): a whole 3- to 7-day pattern, several sims, or 10 to 15 days of leave.
const MAXD = 15;
function picker(fl){
  const ds = dayList(fl ? 45 : 75), sel = [...F.sel].sort(), n = sel.length;
  const can = d => fl ? !d.off : true;
  const nums = {}; sel.forEach((k, i) => nums[k] = i + 1);
  const sum = !n ? (fl ? "Tap each day of the pattern: day 1, day 2, and so on." : "Tap the first and last day of your leave, or each day.")
    : fl ? `${n} ${n === 1 ? "day" : "days"} chosen · ${range(sel[0], sel[n - 1])}` : `Leave ${range(sel[0], sel[n - 1])} · ${nDays(sel[0], sel[n - 1])} ${nDays(sel[0], sel[n - 1]) === 1 ? "day" : "days"}`;
  return `<div class="sw-lbl">${fl ? "Choose the days (flights, sims and layovers)" : "Choose the leave days"}</div>
    <div class="sw-selbar"><span>${esc(sum)}</span>${n ? `<button type="button" class="sw-link" data-sw="clear">Clear</button>` : ""}</div>
    <div class="sw-dpick">${ds.map(d => { const on = F.sel.has(d.date) || (!fl && n > 1 && d.date > sel[0] && d.date < sel[n - 1]);
      const kind = d.items.some(i => i.kind === "flight") ? "fly" : d.items.length ? "sim" : d.lay ? "lay" : d.off === "leave" ? "lv" : d.off ? "off" : "";
      return `<button type="button" class="sw-day k-${kind}${on ? " on" : ""}"${can(d) ? "" : " disabled"} data-day="${d.date}" aria-pressed="${on}"><span class="sw-ck">${on ? (fl ? nums[d.date] : "✓") : ""}</span><span class="sw-dw"><b>${esc(dlong(d.date))}</b><small>${esc(daySummary(d))}</small></span></button>`; }).join("")}</div>`;
}
function toggleDay(k){
  const fl = S.mode === "flight";
  if (!fl && F.sel.size > 1){ const s = [...F.sel].sort(); if (k > s[0] && k < s[s.length - 1]){ F.sel = new Set([s[0], k]); return; } }
  if (F.sel.has(k)) F.sel.delete(k);
  else { if (fl && F.sel.size >= MAXD){ toast(`Up to ${MAXD} days at a time.`); return; } F.sel.add(k); }
  if (!fl && F.sel.size > 2){ const s = [...F.sel].sort(); F.sel = new Set([s[0], s[s.length - 1]]); }
}
let F = null;
function newForm(){
  const lb = leaveBlocks()[0];
  F = {sel: new Set(S.mode === "leave" && lb ? [lb.from, lb.to] : []), leave: lb ? {...lb} : {type: "PL", from: "", to: ""}, want: "any", wfrom: "", wto: "", note: "", wa: !!get(WAKEY), waNo: get(WAKEY) || "", name: get("cv-name") || ""};
}
function renderOffer(body){
  const fl = S.mode === "flight", list = fl ? upcomingFlights() : [];
  const opt = fl ? [["any", "Any day"], ["dates", "These dates"], ["off", "Off days"], ["leave", "Leave"], ["similar", "A similar duty"]] : [["any", "Any dates"], ["dates", "These dates"]];
  let h = "";
  if (fl){
    if (!list.length) { body.innerHTML = `<div class="sw-empty"><div class="ic">${icon}</div><p>No upcoming flights or simulator duties in your roster on this phone.</p><button type="button" class="btn-primary" data-sw="import">Import Roster</button></div>`; return; }
    h += picker(true);
  } else {
    h += `<div class="sw-lbl">Your leave</div><div class="list fields sw-f">
      <div class="field"><label for="sw-lt">Type</label><div class="ctl"><select id="sw-lt" class="pf-sel">${["PL", "CL", "SL", "EL", "Other"].map(t => `<option${t === F.leave.type ? " selected" : ""}>${t}</option>`).join("")}</select></div></div></div>` + picker(false);
  }
  h += `<div class="sw-lbl">${fl ? "What would you like in return?" : "Which dates would you like instead?"}</div><div class="sw-opt">${opt.map(([v, t]) => `<button type="button" data-want="${v}" class="${F.want === v ? "on" : ""}">${t}</button>`).join("")}</div>
    ${F.want === "dates" ? `<div class="list fields sw-f"><div class="field"><label for="sw-wf">From</label><div class="ctl"><input type="date" id="sw-wf" min="${todayKey()}" value="${esc(F.wfrom)}"></div></div>
      <div class="field"><label for="sw-wt">To</label><div class="ctl"><input type="date" id="sw-wt" min="${todayKey()}" value="${esc(F.wto)}"></div></div></div>` : ""}
    <div class="sw-lbl">Note (optional)</div><div class="list fields sw-f"><div class="field"><div class="ctl sw-full"><input id="sw-note" maxlength="200" placeholder="e.g. Prefer a morning report" value="${esc(F.note)}"></div></div></div>
    <div class="sw-lbl">Your name, as crew will see it</div><div class="list fields sw-f"><div class="field"><div class="ctl sw-full"><input id="sw-name" maxlength="40" autocomplete="name" placeholder="Capt John Doe" value="${esc(F.name)}"></div></div></div>
    <div class="sw-lbl">How others can reach you</div>
    <div class="list fields sw-f"><label class="field sw-tg"><span>Show my WhatsApp button</span><input type="checkbox" class="switch" id="sw-wa"${F.wa ? " checked" : ""}></label>
      ${F.wa ? `<div class="field"><label for="sw-wan">WhatsApp number</label><div class="ctl"><input id="sw-wan" type="tel" inputmode="tel" autocomplete="tel" placeholder="+91 98765 43210" value="${esc(F.waNo)}"></div></div>` : ""}</div>
    <p class="sw-note">Your number isn't shown, only a WhatsApp button. Others can also tap <b>I'm interested</b> and you'll see it here in CrewVault.</p>
    <div class="sw-lbl">Shown to</div><div class="sw-in">${esc(GROUP_NAME[group()])} based in ${esc(base())}, ${esc(AL_NAME[airline()])}</div>
    ${S.err ? `<p class="sw-err">${esc(S.err)}</p>` : ""}
    <button type="button" class="btn-primary sw-wide sw-post" data-sw="post"${S.busy ? " disabled" : ""}>${S.busy ? "Posting…" : "Post offer"}</button>
    <p class="sw-note">Only ${fl ? "the duties on these days are" : "these leave dates are"} shared, never your full roster or staff ID. The offer is removed when you withdraw it or the day has passed. A swap must still be approved by your company.</p>`;
  body.innerHTML = h;
  const bind = (id, f) => { const el = $(id); if (el) el.addEventListener("input", () => { f(el.value); }); };
  bind("sw-lt", v => F.leave.type = v);
  bind("sw-wf", v => { F.wfrom = v; if (!F.wto || F.wto < v) { F.wto = v; $("sw-wt").value = v; } }); bind("sw-wt", v => F.wto = v);
  bind("sw-note", v => F.note = v); bind("sw-name", v => F.name = v); bind("sw-wan", v => F.waNo = v);
  const wa = $("sw-wa"); if (wa) wa.addEventListener("change", () => { F.wa = wa.checked; render(); if (F.wa && $("sw-wan") && !F.waNo) $("sw-wan").focus(); });
}
async function post(){
  const fl = S.mode === "flight", name = F.name.trim();
  const fail = t => { S.err = t; render(); const e = sheet.querySelector(".sw-err"); if (e) e.scrollIntoView({block: "center", behavior: "smooth"}); };
  let offer = {mode: S.mode, name, note: F.note.trim(), want: {kind: F.want}};
  const sel = [...F.sel].sort();
  if (fl){ const ds = dayList(45).filter(d => F.sel.has(d.date));
    if (!ds.some(d => d.items.length)) return fail("Choose the days of the flights or simulator duties you'd like to swap.");
    offer.days = ds.map(d => ({date: d.date, lay: d.lay, items: d.items})); }
  else { if (!sel.length) return fail("Choose the leave days."); offer.leave = {type: F.leave.type, from: sel[0], to: sel[sel.length - 1]};
    if (nDays(offer.leave.from, offer.leave.to) > 60) return fail("Choose up to 60 days of leave."); }
  if (F.want === "dates"){ if (!F.wfrom) return fail("Choose the dates you'd like instead."); offer.want.from = F.wfrom; offer.want.to = F.wto || F.wfrom; }
  if (!name) return fail("Add your name, as crew will see it.");
  if (F.wa){ if (!F.waNo.trim()) return fail("Add your WhatsApp number, or turn the WhatsApp button off."); offer.wa = F.waNo.trim(); }
  S.busy = true; S.err = ""; render();
  try { await api("offer", {offer}); set("cv-name", name); set(WAKEY, F.wa ? F.waNo.trim() : "");
    S.busy = false; S.page = "board"; toast(fl ? "Offered for swap." : "Leave offered for swap."); await refresh(true); render(); }
  catch(e){ S.busy = false; fail(e.message); }
}

// ---------- Taps ----------
const dialog = o => window.__cvDialog ? window.__cvDialog(o) : Promise.resolve(null);
const findO = id => ((S.data && S.data.offers) || []).find(o => o.id === id);
async function act(op, body, ok){
  try { await api(op, body); if (ok) toast(ok); await refresh(true); }
  catch(e){ toast(e.message); }
}
async function onClick(e){
  const close1 = e.target.closest("[data-sw-close]"); if (close1){ close(); return; }
  const m = e.target.closest("[data-mode]"); if (m){ S.mode = m.dataset.mode; render(); return; }
  const dy = e.target.closest("[data-day]"); if (dy && !dy.disabled){ const y = sheet.querySelector(".sw-dpick").scrollTop, b = sheet.querySelector(".sheet-body").scrollTop; toggleDay(dy.dataset.day); S.err = ""; render();
    sheet.querySelector(".sw-dpick").scrollTop = y; sheet.querySelector(".sheet-body").scrollTop = b; return; }
  const w = e.target.closest("[data-want]"); if (w){ F.want = w.dataset.want; render(); return; }
  const b = e.target.closest("[data-sw]"); if (!b) return;
  const a = b.dataset.sw, cardEl = b.closest("[data-id]"), o = cardEl && findO(cardEl.dataset.id), rq = b.closest("[data-rid]"), rid = rq && rq.dataset.rid;
  if (a === "mine"){ S.page = "mine"; render(); return; }
  if (a === "new"){ newForm(); S.page = "offer"; S.err = ""; render(); sheet.querySelector(".sheet-body").scrollTop = 0; return; }
  if (a === "base"){ askBase(); return; }
  if (a === "import"){ close(); setTimeout(() => { const i = document.querySelector("[data-open-import]"); if (i) i.click(); }, 450); return; }
  if (a === "post"){ post(); return; }
  if (a === "clear"){ F.sel.clear(); render(); return; }
  if (!o) return;
  if (a === "wa" || a === "rwa"){
    const win = window.open("about:blank", "_blank");
    try { const j = await api("contact", {id: o.id, rid}); if (win) win.location = j.link; else location.href = j.link; }
    catch(err){ if (win) win.close(); toast(err.message); } return; }
  if (a === "int"){
    const name = get("cv-name") || await dialog({title: "Your name", text: "As crew will see it.", input: "", placeholder: "Capt John Doe", buttons: [{label: "Cancel", value: null}, {label: "Next", value: "input", cls: "pri"}]});
    if (!name) return; set("cv-name", name.slice(0, 40));
    const msg = await dialog({title: "I'm interested", text: `${o.name} will see your name and this message in CrewVault. Your roster isn't shared.`, input: o.myReq ? o.myReq.msg : "", placeholder: "e.g. I can give you 27 Dec", buttons: [{label: "Cancel", value: null}, {label: "Send", value: "input", cls: "pri"}]});
    if (msg == null) return;
    act("interest", {id: o.id, name: get("cv-name"), msg, wa: get(WAKEY) || ""}, "Sent. " + o.name + " will see it in CrewVault."); return; }
  if (a === "reply"){
    const r = o.reqs.find(r => r.rid === rid); if (!r) return;
    const msg = await dialog({title: "Reply to " + r.name, text: "They'll see it on your offer in CrewVault.", input: r.reply || "", placeholder: "e.g. Yes, let's request it with crew control", buttons: [{label: "Cancel", value: null}, {label: "Send", value: "input", cls: "pri"}]});
    if (msg) act("reply", {id: o.id, rid, msg}, "Reply sent."); return; }
  if (a === "decline"){ act("decline", {id: o.id, rid}, "Declined."); return; }
  if (a === "withdraw" || a === "done"){
    const ok = await dialog({title: a === "done" ? "Mark as swapped?" : "Withdraw this offer?", text: a === "done" ? "The offer is taken off the board. Make sure the swap is approved by your company." : "It is taken off the board for everyone.", buttons: [{label: "Cancel", value: null}, {label: a === "done" ? "Mark as swapped" : "Withdraw", value: 1, cls: "pri"}]});
    if (ok) act(a, {id: o.id}, a === "done" ? "Marked as swapped." : "Offer withdrawn."); return; }
}

// ---------- Home shortcut ----------
function shortcut(){
  const g = document.querySelector(".shortcuts.sc4"); if (!g || $("sc-swap")) return;
  g.classList.remove("sc4"); g.classList.add("sc5");
  g.insertAdjacentHTML("beforeend", `<button type="button" class="shortcut" id="sc-swap"><svg aria-hidden="true"><use href="#i-roster"/></svg><span>Flight &amp; Leave Swap</span><b class="sc-n" id="sc-swap-n" hidden></b></button>`);
  $("sc-swap").addEventListener("click", () => open());
}

shortcut(); settings();
document.addEventListener("cv-crew", () => refresh(true));
document.addEventListener("cv-acct-soon", () => { if (sheet && !sheet.hidden) render(); });
const al = $("airline"); if (al) al.addEventListener("change", () => setTimeout(() => { settings(); refresh(true); }, 50));
addEventListener("hashchange", () => { if (location.hash === "#settings") setTimeout(settings, 50); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(false); });
setTimeout(() => refresh(true), 1500);
window.__cvBase = {ask: askBase, get: base, set: setBase, list: BASES};
window.__cvSwap = {open, refresh, group, board};
})();
