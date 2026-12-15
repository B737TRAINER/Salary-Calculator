// CrewVault — airline choice and "My contract" pay for airlines whose contracts the app doesn't hold.
// Air India and Air India Express use the built-in ranks and figures (engine.js), unchanged.
// Akasa Air, IndiGo and Others build their pay from the items on their own annexure, typed in by the pilot.
// Everything stays on this device.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const inr = n => (n < 0 ? "−" : "") + "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
const raw = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const hrs = s => { s = String(s ?? "").trim(); if (!s) return 0; const m = s.match(/^(\d+)[:h ](\d{1,2})$/); if (m) return +m[1] + +m[2] / 60;
  const v = parseFloat(s.replace(/,/g, "")); return isFinite(v) && v > 0 ? v : 0; };
const amt = s => { const v = parseFloat(String(s ?? "").replace(/,/g, "")); return isFinite(v) ? v : 0; };
const hhmm = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };

// ---------- Airline ----------
const AIRLINES = {ai: "Air India", aix: "Air India Express", akasa: "Akasa Air", indigo: "IndiGo", other: "Others"};
const BUILT_IN = ["ai", "aix"]; // same pay data and rules
const AKEY = "aix-airline";
let airline = raw(AKEY); if (!AIRLINES[airline]) airline = null;
// Air India / Air India Express pilots can also choose to work from their own contract (read from its photo) instead of the built-in figures.
const OWN = "aix-own-con";
const ownCon = () => raw(OWN) === "1";
// Cabin crew: their pay isn't built in, so it always comes from their own contract (Air India and Air India Express too).
const cabin = () => raw("cvt-crew") === "cabin";
const isContract = () => !!airline && (!BUILT_IN.includes(airline) || ownCon() || cabin());

// ---------- Contract items ----------
// kind: month = fixed a month; year = a year, paid ÷ 12; hour = per block hour (optionally only between two hour marks);
// night = per layover night; sector = per sector flown; duty = per duty or standby hour; deduct = taken off each month.
const KINDS = {month: "Per month", year: "Per year ÷ 12", hour: "Per block hour", night: "Per layover night", sector: "Per sector", duty: "Per duty hour", deduct: "Deduction a month"};
const CKEY = "aix-contract", MKEY = "aix-cmonth";
let con = get(CKEY, null); if (!con || !Array.isArray(con.items)) con = {items: [], tax: "30"};
let mon = Object.assign({bh: "", sec: "", lay: "", duty: ""}, get(MKEY, {}) || {});
const uid = () => Math.random().toString(36).slice(2, 9);
const save = () => { set(CKEY, con); set(MKEY, mon); };

// Pay for one item this month.
function itemPay(it, q){
  const a = amt(it.amt);
  switch (it.kind){
    case "month": return {n: 1, v: a, how: "Fixed"};
    case "year": return {n: 1, v: a / 12, how: `${inr(a)} a year ÷ 12`};
    case "hour": { const from = hrs(it.from), to = it.to === "" || it.to == null ? Infinity : hrs(it.to);
      const h = Math.max(0, Math.min(q.bh, to) - from);
      const range = from || to !== Infinity ? ` (${from ? "above " + hhmm(from) : "from 0"}${to !== Infinity ? " up to " + hhmm(to) : ""} hrs)` : "";
      return {n: h, v: h * a, how: `${hhmm(h)} hrs × ${inr(a)}${range}`}; }
    case "night": return {n: q.lay, v: q.lay * a, how: `${q.lay} nights × ${inr(a)}`};
    case "sector": return {n: q.sec, v: q.sec * a, how: `${q.sec} sectors × ${inr(a)}`};
    case "duty": return {n: q.duty, v: q.duty * a, how: `${hhmm(q.duty)} hrs × ${inr(a)}`};
    case "deduct": return {n: 1, v: -a, how: "Each month"};
  }
  return {n: 0, v: 0, how: ""};
}
function compute(){
  const q = {bh: hrs(mon.bh), sec: Math.max(0, Math.floor(amt(mon.sec))), lay: Math.max(0, Math.floor(amt(mon.lay))), duty: hrs(mon.duty)};
  const lines = con.items.filter(it => amt(it.amt) !== 0).map(it => Object.assign({label: it.label || KINDS[it.kind], kind: it.kind}, itemPay(it, q)));
  const earn = lines.filter(l => l.v >= 0).reduce((a, l) => a + l.v, 0), ded = -lines.filter(l => l.v < 0).reduce((a, l) => a + l.v, 0);
  const gross = earn - ded, taxPct = Math.min(Math.max(amt(con.tax), 0), 100), tax = Math.max(0, gross) * taxPct / 100;
  return {q, lines, earn, ded, gross, taxPct, tax, net: gross - tax};
}

// ---------- Page ----------
function applyMode(){
  document.body.classList.toggle("con", isContract());
  const sel = $("airline"); if (sel) sel.value = airline || "aix";
  const name = AIRLINES[airline || "aix"];
  const lead = $("calc-lead");
  const who = cabin() ? "cabin crew" : "pilots";
  if (lead) lead.textContent = isContract() ? `Monthly pay for ${airline === "other" ? "your airline" : name} ${who}, worked out from the pay items on your own contract.`
    : `Monthly pay for ${name} pilots, worked out from your rank, hours and allowances.`;
  const pf = $("payfrom-box"); if (pf) pf.hidden = !BUILT_IN.includes(airline || "aix") || cabin();
  for (const b of document.querySelectorAll("#payfrom button")) b.setAttribute("aria-checked", String((b.dataset.pf === "own") === ownCon()));
  const an = $("con-airline"); if (an) an.textContent = airline === "other" ? "your airline" : name;
  if (isContract()){ renderEditor(); renderResult(); }
}

const kindOpts = k => Object.entries(KINDS).map(([v, t]) => `<option value="${v}"${v === k ? " selected" : ""}>${esc(t)}</option>`).join("");
function renderEditor(){
  const box = $("con-items"); if (!box) return;
  box.innerHTML = con.items.length ? con.items.map(it => `<div class="con-item${it.check ? " con-check" : ""}" data-id="${it.id}">${it.check ? `<small class="con-warn">⚠ Check this item against your annexure</small>` : ""}
    <div class="con-row"><input class="con-label" data-k="label" value="${esc(it.label || "")}" placeholder="Name on your annexure, e.g. Basic pay" aria-label="Pay item name">
      <button type="button" class="con-del" aria-label="Remove this item">✕</button></div>
    <div class="con-row"><select data-k="kind" aria-label="Kind of pay">${kindOpts(it.kind)}</select>
      <span class="con-amt"><span>₹</span><input data-k="amt" inputmode="decimal" value="${esc(it.amt ?? "")}" placeholder="0" aria-label="Amount"></span></div>
    <div class="con-row con-range"${it.kind === "hour" ? "" : " hidden"}><label>Paid from <input data-k="from" inputmode="text" value="${esc(it.from ?? "")}" placeholder="0" aria-label="Paid from this many hours"> hrs</label>
      <label>up to <input data-k="to" inputmode="text" value="${esc(it.to ?? "")}" placeholder="any" aria-label="Paid up to this many hours"> hrs</label></div>
  </div>`).join("") : `<p class="foot con-empty">No pay items yet. Add each line of your salary annexure: basic pay, allowances, hourly flying rates and deductions.</p>`;
  $("con-tax").value = con.tax ?? "";
  for (const k of ["bh", "sec", "lay", "duty"]) { const el = $("c-" + k); if (el && document.activeElement !== el) el.value = mon[k] ?? ""; }
}
function renderResult(){
  if (!isContract()) return;
  const r = compute();
  const has = con.items.some(it => amt(it.amt) !== 0);
  for (const id of ["k-net", "ch-net"]) { const el = $(id); if (el) el.textContent = inr(has ? r.net : 0); }
  const meta = has ? `${hhmm(r.q.bh)} block hours · gross ${inr(r.gross)}` : "Add your contract to see your pay";
  const hm = $("ch-meta"); if (hm) hm.textContent = meta;
  const cm = $("c-meta"); if (cm) cm.textContent = meta;
  const hs = $("ch-sub"); if (hs) hs.textContent = has ? `${con.items.length} pay ${con.items.length === 1 ? "item" : "items"}` : "Not set up yet";
  const line = (a, b, small) => `<div class="row"><span class="row-main"><span>${esc(a)}</span>${small ? `<small>${esc(small)}</small>` : ""}</span><span class="num">${b}</span></div>`;
  const earn = r.lines.filter(l => l.v >= 0), ded = r.lines.filter(l => l.v < 0);
  const html = !has ? `<p class="foot">Add your pay items on the Calculator page to see the breakdown.</p>` :
    `<h2 class="group-h">Earnings</h2><div class="list stmt">${earn.map(l => line(l.label, inr(l.v), l.how)).join("") || line("None", inr(0))}</div>` +
    (ded.length ? `<h2 class="group-h">Deductions</h2><div class="list stmt">${ded.map(l => line(l.label, inr(l.v), l.how)).join("")}</div>` : "") +
    `<h2 class="group-h">Summary</h2><div class="list stmt">${line("Gross", inr(r.gross))}${line(`Tax (${r.taxPct}%)`, inr(-r.tax), "A flat estimate")}${line("Take-home", `<b>${inr(r.net)}</b>`)}</div>`;
  for (const id of ["c-bd", "c-bd2"]) { const el = $(id); if (el) el.innerHTML = html; }
}

// ---------- Editing ----------
function bind(){
  const box = $("con-items"); if (!box) return;
  box.addEventListener("input", e => {
    const row = e.target.closest(".con-item"), k = e.target.dataset.k; if (!row || !k) return;
    const it = con.items.find(x => x.id === row.dataset.id); if (!it) return;
    it[k] = e.target.value; if (it.check){ it.check = false; row.classList.remove("con-check"); const w = row.querySelector(".con-warn"); if (w) w.remove(); } save();
    if (k === "kind") row.querySelector(".con-range").hidden = it.kind !== "hour";
    renderResult();
  });
  box.addEventListener("click", e => {
    const b = e.target.closest(".con-del"); if (!b) return;
    const row = b.closest(".con-item"); con.items = con.items.filter(x => x.id !== row.dataset.id); save(); renderEditor(); renderResult();
  });
  $("con-add").addEventListener("click", () => {
    con.items.push({id: uid(), label: "", kind: "month", amt: "", from: "", to: ""}); save(); renderEditor(); renderResult();
    const last = box.querySelector(".con-item:last-child .con-label"); if (last) last.focus();
  });
  $("con-tax").addEventListener("input", e => { con.tax = e.target.value; save(); renderResult(); });
  for (const k of ["bh", "sec", "lay", "duty"]) $("c-" + k).addEventListener("input", e => { mon[k] = e.target.value; save(); renderResult(); });
  $("airline").addEventListener("change", e => setAirline(e.target.value));
  const pf = $("payfrom"); if (pf) pf.addEventListener("click", e => { const b = e.target.closest("button[data-pf]"); if (b) setOwn(b.dataset.pf === "own"); });
}
function setAirline(a){
  if (!AIRLINES[a]) return;
  airline = a; try { localStorage.setItem(AKEY, a); } catch(e){}
  applyMode(); window.__roster?.render?.();
  if (window.toast) toast(isContract() ? `${AIRLINES[a]} selected. Add your pay items on the Calculator page.` : `${AIRLINES[a]} selected.`);
}

// Air India / Air India Express pilots who switch to their own contract start from the built-in figures for their rank,
// so they only change what differs. (Training pay and the international allowance have no item here: add them if needed.)
function builtInItems(){
  if (cabin()) return null; // the built-in figures are pilots' pay
  const E = window.Engine, k = raw("aix-rank") || "sc", RK = E && E.RANKS && E.RANKS[k]; if (!RK) return null;
  const R = RK.rates, r = Math.round;
  return [{label: "Fixed pay (includes the first 40 block hours)", kind: "month", amt: r(RK.base)},
    {label: "Flying allowance 40–70 hrs", kind: "hour", amt: R[1], from: "40", to: "70"},
    {label: "Flying allowance 70–80 hrs", kind: "hour", amt: R[2], from: "70", to: "80"},
    {label: "Flying allowance 80–90 hrs", kind: "hour", amt: R[3], from: "80", to: "90"},
    {label: "Flying allowance above 90 hrs", kind: "hour", amt: R[4], from: "90", to: ""},
    {label: "SOD (per hour)", kind: "duty", amt: r(R[0] * 0.65)},
    {label: "Layover allowance", kind: "night", amt: RK.lay},
    {label: "PF contribution", kind: "deduct", amt: r(RK.pfm)},
    {label: "Gratuity contribution", kind: "deduct", amt: r(RK.grm)}].map(x => Object.assign({id: uid(), from: "", to: ""}, x, {amt: String(x.amt)}));
}
function setOwn(v){
  if (v && !con.items.length){ const it = builtInItems(); if (it){ con.items = it; con.tax = "33"; save(); renderEditor(); renderResult(); } }
  try { v ? localStorage.setItem(OWN, "1") : localStorage.removeItem(OWN); } catch(e){}
  applyMode(); window.__roster?.render?.(); document.dispatchEvent(new Event("cv-paymode"));
}
// From an imported roster: block hours, sectors and layover nights. (Duty hours are left as typed.)
function fromRoster(s){
  const two = n => String(n).padStart(2, "0"), t = m => m ? `${Math.floor(m / 60)}:${two(m % 60)}` : "0";
  mon.bh = t(s.block); mon.sec = String(s.flights || 0); if (BUILT_IN.includes(airline) && s.sod) mon.duty = t(s.sod); // SOD hours, for the SOD item mon.lay = String((s.lay || 0) + Math.ceil(s.intl || 0)); save(); renderEditor(); renderResult();
}

// ---------- First launch: ask once ----------
function firstLaunch(){
  if (airline) return;
  const used = window.__freshInstall === false;
  if (/[?&](restore|add)=1/.test(location.search)) return; // moving from an old icon: the restored data brings the airline
  if (used){ airline = "aix"; try { localStorage.setItem(AKEY, "aix"); } catch(e){} return; } // existing pilots keep the app as it was
  const d = $("al-dlg"); if (!d || !d.showModal) return;
  d.addEventListener("click", e => { const b = e.target.closest("[data-al]"); if (!b) return; d.close(); setAirline(b.dataset.al); });
  d.addEventListener("cancel", e => e.preventDefault()); // a choice is needed
  d.showModal();
}

// From the annexure reader: replace the items, or add to them.
function setItems(list, replace){
  const add = list.map(x => ({id: uid(), label: x.label, kind: KINDS[x.kind] ? x.kind : "month", amt: x.amt, from: x.from || "", to: x.to || "", check: !!x.check}));
  con.items = replace ? add : con.items.concat(add); save(); renderEditor(); renderResult();
}
document.addEventListener("cv-crew", () => { applyMode(); window.__roster?.render?.(); document.dispatchEvent(new Event("cv-paymode")); });
window.__contract = {on: isContract, fromRoster, airline: () => airline, compute, setItems, hasItems: () => con.items.length > 0, builtIn: a => BUILT_IN.includes(a || airline || "aix"), setOwn};
bind(); applyMode(); firstLaunch();
})();
