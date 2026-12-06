// Salary Calculator — interface. Every figure shown comes from engine.js.
(() => {
"use strict";
const E = window.Engine, {RANKS, FIELDS} = E;
const $ = id => document.getElementById(id);
const qa = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} },
  raw(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  rawSet(k, v){ try { localStorage.setItem(k, v); } catch(e){} },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const haptic = () => { try { navigator.vibrate && navigator.vibrate(8); } catch(e){} };
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

// Indian number format, whole rupees (as before).
const inr = n => (n < 0 ? "−" : "") + "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
const num = n => Number(n.toFixed(2)).toLocaleString("en-IN");
const signed = n => Math.round(n) === 0 ? "₹0" : (n > 0 ? "+" : "−") + "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
const fmtDate = ts => new Date(ts).toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric"});
const LIVE = Object.keys(RANKS).filter(k => !RANKS[k].soon);

// ---------- State (same storage keys as the earlier version, so saved numbers carry over) ----------
let rank = store.raw("aix-rank"); if (!LIVE.includes(rank)) rank = "sc";
const vals = {};
for (const k of LIVE){ vals[k] = Object.assign(E.defaults(k), store.get(RANKS[k].store, {}) || {}); }
let sub = store.raw("aix-sc-sub");
if (sub !== "line" && sub !== "trainer") sub = (E.amt(vals.sc.ta) > 0 || E.hrs(vals.sc.trh) > 0) ? "trainer" : "line";
let saved = store.get("aix-saved", []); if (!Array.isArray(saved)) saved = [];
let editingId = null;
const touched = new Set(); let forceShow = false;

const useOf = (k, s) => ({trainer: k === "sc" && s === "trainer"});
// Inputs handed to the engine. A Line Captain has no training hours or trainer allowance.
const engineInputs = (k, v, s) => k === "sc" && s !== "trainer" ? Object.assign({}, v, {trh:"0", ta:"0"}) : v;
const calcFor = (k, v, s) => ({r: E.compute(k, engineInputs(k, v, s)), chk: E.validate(k, v, useOf(k, s))});
const label = (k, s) => k === "sc" ? (s === "trainer" ? "Senior Commander · Trainer" : "Senior Commander · Line Captain") : RANKS[k].name;
const persist = () => { store.set(RANKS[rank].store, vals[rank]); };

// ---------- Number animation ----------
function setNum(el, value){
  // The final figure is always inr(value), rounded exactly as before; only the in-between frames are animated.
  const to = value, from = el._v, final = inr(to);
  el._v = to; el.setAttribute("aria-label", final);
  cancelAnimationFrame(el._raf);
  if (from == null || inr(from) === final || reduced() || !el.offsetParent){ el.textContent = final; return; }
  const t0 = performance.now(), d = 320;
  const step = t => { const p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3);
    el.textContent = p < 1 ? inr(from + (to - from) * e) : final; if (p < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}

// ---------- Toast & dialog ----------
let toastT;
function toast(msg, action){
  const t = $("toast"); t.innerHTML = esc(msg) + (action ? ` <button type="button" class="mini" style="margin-left:8px">${esc(action.label)}</button>` : "");
  t.style.pointerEvents = action ? "auto" : "none";
  if (action) t.querySelector("button").onclick = () => { action.run(); t.classList.remove("on"); };
  t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), action ? 5000 : 2600);
}
function dialog({title, text = "", input = null, buttons}){
  return new Promise(res => {
    const d = $("dlg"); $("dlg-t").textContent = title; $("dlg-p").textContent = text;
    const inp = $("dlg-in"); inp.hidden = input == null; inp.value = input ?? "";
    $("dlg-btns").innerHTML = buttons.map((b, i) => `<button type="button" data-i="${i}" class="${b.cls || ""}">${esc(b.label)}</button>`).join("");
    const done = v => { d.close(); res(v); };
    qa("button", $("dlg-btns")).forEach(b => b.onclick = () => { const x = buttons[+b.dataset.i]; done(x.value === "input" ? inp.value.trim() : x.value); });
    d.oncancel = e => { e.preventDefault(); done(null); };
    $("dlg-form").onsubmit = e => { e.preventDefault(); const p = buttons.find(b => b.cls === "pri"); if (p) done(p.value === "input" ? inp.value.trim() : p.value); };
    d.showModal(); if (input != null){ inp.focus(); inp.select(); }
  });
}

// ---------- Navigation ----------
const VIEWS = ["home","calc","breakdown","compare","saved","settings"];
function route(){
  let v = location.hash.slice(1); if (!VIEWS.includes(v)) v = "home";
  for (const s of qa(".view")) s.classList.toggle("on", s.dataset.view === v);
  for (const a of qa("[data-nav]")) a.dataset.nav === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  document.title = v === "home" ? "Salary Calculator" : $(`t-${{calc:"calc",breakdown:"bd",compare:"cmp",saved:"saved",settings:"set"}[v]}`).textContent + " · Salary Calculator";
  window.scrollTo(0, 0); render();
}
addEventListener("hashchange", route);
const go = v => { if (location.hash !== "#" + v) location.hash = v; else route(); };

// ---------- Calculator ----------
function renderRanks(){
  $("ranks").innerHTML = Object.entries(RANKS).map(([k, x]) => {
    const subTxt = x.soon ? "Coming soon" : `${inr(x.rates[0])}–${inr(x.rates[4]).slice(1)} / hr`;
    return `<button type="button" role="radio" class="rank${x.soon ? " soon" : ""}" data-k="${k}" aria-checked="${k === rank}"${x.soon ? ' aria-disabled="true"' : ""}><b>${esc(x.name)}</b><small>${subTxt}</small></button>`;
  }).join("");
  $("sub-wrap").hidden = rank !== "sc";
  qa("#sub button").forEach(b => b.setAttribute("aria-checked", b.dataset.sub === sub));
}
function loadInputs(){
  const v = vals[rank];
  for (const k of FIELDS){ const el = $(k); if (el) el.value = v[k] ?? ""; }
  const RK = RANKS[rank], R = RK.rates;
  $("sod-rate").textContent = inr(R[0] * 0.65); $("lay-rate").textContent = inr(RK.lay);
  $("trg-rate").textContent = inr(RANKS.sc.trg);
  $("g-trainer").hidden = !useOf(rank, sub).trainer;
  $("g-sr").hidden = !RK.sr;
  if (RK.sr) $("sr-hint").textContent = `${inr(RK.sr)} a year. Enter the amount paid this month.`;
  $("ded-hint").textContent = `Employer PF ${inr(RK.pfm)} + Gratuity ${inr(RK.grm)} a month. Variable Pay: annual bonus ${inr(RK.bonus)} ÷ 12 if paid monthly. Tax is a flat estimate.`;
}
function showChecks(chk){
  for (const k of FIELDS){
    const f = document.querySelector(`.field[data-f="${k}"]`); if (!f) continue;
    const show = forceShow || touched.has(k) || (vals[rank][k] ?? "") !== "";
    let msg = "", cls = "";
    if (chk.errors[k] && (show || k !== "bh")){ msg = chk.errors[k]; cls = "err"; }
    else if (chk.warnings[k]){ msg = chk.warnings[k]; cls = "warn"; }
    else if (["bh","sod","trh"].includes(k) && /\d[:h ]\d/.test(vals[rank][k] || "")) msg = `= ${num(E.hrs(vals[rank][k]))} hours`;
    f.classList.toggle("err", cls === "err"); f.classList.toggle("warn", cls === "warn");
    $(k).setAttribute("aria-invalid", cls === "err");
    $(k + "-msg").textContent = msg;
  }
}
function renderCalc(){
  const {r, chk} = calcFor(rank, vals[rank], sub);
  showChecks(chk);
  const ok = chk.ok;
  $("c-err").hidden = ok; $("c-err").textContent = ok ? "" : "Fix the highlighted entries to see your salary.";
  $("calc-go").disabled = false;
  if (ok){ setNum($("c-net"), r.net); setNum($("c-gross"), r.gross); setNum($("c-tax"), -r.taxA); setNum($("cb-net"), r.net); }
  else { for (const id of ["c-net","c-gross","c-tax","cb-net"]){ cancelAnimationFrame($(id)._raf); $(id)._v = null; $(id).removeAttribute("aria-label"); $(id).textContent = "—"; } }
  $("c-taxp").textContent = `(${num(r.tax)}%)`;
  document.querySelector(".calc-bar").classList.toggle("err", !ok);
  if (!ok) $("cb-net").textContent = "Check entries";
}

// ---------- Breakdown ----------
const line = (lab, val, opt = {}) => `<div class="line${opt.cls ? " " + opt.cls : ""}"><span class="lab">${lab}${opt.small ? `<small>${opt.small}</small>` : ""}</span><span class="val${opt.vcls ? " " + opt.vcls : ""}">${val}</span></div>`;
const COLORS = ["var(--bar1)","var(--bar2)","var(--bar3)","var(--bar4)","var(--bar5)","var(--bar6)","var(--text3)"];
function renderBreakdown(){
  const RK = RANKS[rank], {r, chk} = calcFor(rank, vals[rank], sub), R = RK.rates, use = useOf(rank, sub);
  $("bd-error").hidden = chk.ok; $("bd-body").hidden = !chk.ok; $("save-btn").disabled = !chk.ok;
  $("bd-ctx").textContent = `${label(rank, sub)} · ${num(r.bh)} block hours${r.sodh ? ` · ${num(r.sodh)} SOD hours` : ""}${r.lay ? ` · ${r.lay} layover${r.lay > 1 ? "s" : ""}` : ""}`;
  if (!chk.ok) return;
  setNum($("b-net"), r.net); setNum($("b-gross"), r.gross); setNum($("b-tax"), -r.taxA);

  const varItems = [];
  r.slabs.filter(s => s[1] > 0).forEach(s => varItems.push([`Flying ${s[0]} hrs`, `${num(s[1])} hrs × ${inr(s[2])}`, s[1] * s[2]]));
  if (!varItems.length) varItems.push(["Flying above 40 hours", r.bh < 40 ? "Below 40 hours: the 40-hour minimum still applies" : "No hours above 40", 0]);
  varItems.push(["SOD allowance", `${num(r.sodh)} hrs × ${inr(r.sodRate)}`, r.sodA]);
  varItems.push(["Domestic layovers", `${r.lay} × ${inr(r.layRate)}`, r.layA]);
  if (use.trainer){ varItems.push(["Training allowance", `${num(r.trh)} hrs × ${inr(r.trgRate)}`, r.trgA]); varItems.push(["Trainer allowance", "Monthly, as entered", r.taA]); }
  if (RK.sr) varItems.push(["Service Reward", "As entered", r.srA]);
  varItems.push(["Variable Pay", "As entered", r.add]);
  const varTotal = varItems.reduce((a, x) => a + x[2], 0), earnTotal = r.fixed + varTotal;

  $("b-fixed").innerHTML = line("Fixed pay", inr(r.fixed), {small: `Basic, HRA, allowances${RK.sr ? " (without Service Reward)" : ""} and 40 hrs × ${inr(R[0])}`});
  $("b-fixed-note").textContent = `Total Fixed Pay ÷ 12. Paid in full whatever your hours; the first 40 hours of flying are already in it.`;
  $("b-var").innerHTML = varItems.map(x => line(x[0], inr(x[2]), {small: x[1]})).join("") + line("Variable earnings", inr(varTotal), {cls: "total"});
  $("b-ded").innerHTML = line("PF + Gratuity", inr(-r.ded), {small: "Employer contributions, part of fixed pay", vcls: "ded"}) +
    line("Income tax", inr(-r.taxA), {small: `Estimate at ${num(r.tax)}% of gross`, vcls: "ded"}) +
    line("Total deductions", inr(-(r.ded + r.taxA)), {cls: "total", vcls: "ded"});
  $("b-ded-note").textContent = "Employee-side deductions on a payslip (such as your own PF and insurance) aren't included.";
  $("b-sum").innerHTML = line("Total earnings", inr(earnTotal), {small: "Fixed + variable"}) + line("− PF + Gratuity", inr(-r.ded), {vcls: "ded"}) +
    line("Gross salary", inr(r.gross), {cls: "total", small: "Before tax"}) + line("− Income tax", inr(-r.taxA), {vcls: "ded"}) +
    line("Take-home, monthly", inr(r.net), {cls: "total grand"}) +
    line("Gross, yearly", inr(r.gross * 12), {small: "Estimate"}) + line("Take-home, yearly", inr(r.net * 12), {small: "Estimate", cls: "total"});

  const parts = [["Fixed pay", r.fixed], ["Flying above 40", r.flyingAbove40], ["SOD", r.sodA], ["Layovers", r.layA], ["Training", r.trgA + r.taA], ["Service Reward", r.srA], ["Variable Pay", r.add]]
    .map((p, i) => [...p, COLORS[i]]).filter(p => p[1] > 0);
  $("b-bar").innerHTML = parts.map(p => `<span style="flex-grow:${p[1]};background:${p[2]}"></span>`).join("");
  $("b-leg").innerHTML = parts.map(p => `<span><i style="background:${p[2]}"></i>${p[0]} ${Math.round(p[1] / earnTotal * 100)}%</span>`).join("");

  $("b-rates").innerHTML = line("Up to 40 hours", `${inr(RK.base)} fixed`, {small: `Guaranteed, ${inr(R[0])} an hour`}) +
    [["40–70", R[1]], ["70–80", R[2]], ["80–90", R[3]], ["Above 90", R[4]]].map(x => line(`${x[0]} hours`, `${inr(x[1])} / hr`)).join("") +
    line("SOD", `${inr(r.sodRate)} / hr`, {small: `65% of ${inr(R[0])}`}) + line("Domestic layover", `${inr(RK.lay)} each`) +
    (use.trainer ? line("Training", `${inr(RK.trg)} / hr`) : "");
  $("b-rates-note").textContent = `Basic + flying allowance = ${inr(RK.base)} (fixed pay${RK.sr ? " without Service Reward" : ""}, including 40 hrs × ${inr(R[0])}) + hours in each slab × that slab's rate.`;
  const M = E.matrix(rank), near = M.reduce((b, m) => Math.abs(m[0] - r.bh) < Math.abs(b[0] - r.bh) ? m : b);
  $("mx-h").textContent = `${RK.short} salary table by hours`;
  $("mx").innerHTML = M.map(m => line(`${m[0]} hours${m[0] === 40 ? " (minimum)" : m[0] === 70 ? " (standard)" : ""}`, inr(m[1]), {cls: m === near ? "hit" : ""})).join("");
}

// ---------- Home ----------
function renderHome(){
  const {r, chk} = calcFor(rank, vals[rank], sub), last = store.get("aix-last", null);
  $("h-rank").textContent = RANKS[rank].name;
  $("h-ranksub").textContent = rank === "sc" ? (sub === "trainer" ? "Trainer" : "Line Captain") : `${inr(RANKS[rank].rates[0])} an hour up to 40`;
  if (chk.ok){ setNum($("h-net"), r.net);
    $("h-meta").textContent = `${label(rank, sub)} · ${num(r.bh)} block hours · gross ${inr(r.gross)}` + (last && last.rank === rank ? ` · calculated ${fmtDate(last.ts)}` : "");
  } else { $("h-net")._v = null; $("h-net").textContent = "—"; $("h-meta").textContent = "Some entries need fixing in the Calculator."; }
  const recent = saved.slice(0, 3);
  $("h-recent-wrap").hidden = !recent.length;
  $("h-recent").innerHTML = recent.map(s => { const {r: x, chk: c} = calcFor(s.rank, s.v, s.sub);
    return `<button type="button" class="row link" data-open="${s.id}"><span class="row-main">${esc(s.name)}<small>${esc(label(s.rank, s.sub))} · ${fmtDate(s.ts)}</small></span><span class="num">${c.ok ? inr(x.net) : "—"}</span><span class="chev" aria-hidden="true"></span></button>`; }).join("");
}

// ---------- Compare ----------
function cmpOptions(){
  const o = [["p:sc:line","Senior Commander · Line Captain"],["p:sc:trainer","Senior Commander · Trainer"],["p:sfo","Senior First Officer"],["p:fo","First Officer"],["cur","Your current calculation"]];
  saved.forEach(s => o.push(["s:" + s.id, "Saved: " + s.name]));
  return o;
}
function cmpProfile(key){
  const cur = vals[rank];
  if (key === "cur") return {k: rank, s: sub, v: cur, name: "Current"};
  if (key.startsWith("s:")){ const s = saved.find(x => x.id === key.slice(2)); return s ? {k: s.rank, s: s.sub, v: s.v, name: s.name} : null; }
  const [, k, s] = key.split(":");
  // Same hours and tax as your current calculation; everything else from that rank's own entries.
  return {k, s: s || "line", v: Object.assign({}, vals[k], {bh: cur.bh, sod: cur.sod, lay: cur.lay, tax: cur.tax}), name: label(k, s), shared: true};
}
function renderCompare(){
  const opts = cmpOptions();
  for (const id of ["cmp-a","cmp-b"]){ const el = $(id), keep = el.value;
    el.innerHTML = opts.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join("");
    el.value = opts.some(o => o[0] === keep) ? keep : (store.raw(id) && opts.some(o => o[0] === store.raw(id)) ? store.raw(id) : (id === "cmp-a" ? "p:sc:line" : "p:sfo")); }
  const A = cmpProfile($("cmp-a").value), B = cmpProfile($("cmp-b").value);
  if (!A || !B) return;
  const a = calcFor(A.k, A.v, A.s), b = calcFor(B.k, B.v, B.s);
  if (!a.chk.ok || !b.chk.ok){ $("cmp-bars").innerHTML = `<p class="notice">One of these has entries that need fixing. Check the Calculator${!a.chk.ok && A.k !== rank || !b.chk.ok && B.k !== rank ? " for that rank" : ""}.</p>`; $("cmp-table").innerHTML = ""; $("cmp-note").textContent = ""; return; }
  const ra = a.r, rb = b.r, max = Math.max(ra.net, rb.net, 1);
  $("cmp-bars").innerHTML = [[A, ra, "a"], [B, rb, "b"]].map(([P, x, c]) =>
    `<div class="cmp-bar ${c}"><div class="t"><span>${esc(P.name)} · take-home</span><b class="num">${inr(x.net)}</b></div><div class="track"><div class="fill" style="width:${Math.max(0, x.net / max * 100)}%"></div></div></div>`).join("") +
    `<div class="cmp-diff">B − A: <b class="num">${signed(rb.net - ra.net)}</b> a month, <b class="num">${signed((rb.net - ra.net) * 12)}</b> a year</div>`;
  const row = (lab, fa, fb, o = {}) => `<div class="line${o.cls ? " " + o.cls : ""}"><span class="lab">${lab}</span><span class="val num">${inr(fa)}</span><span class="val num">${inr(fb)}</span><span class="val num">${signed(fb - fa)}</span></div>`;
  $("cmp-table").innerHTML = `<div class="line head"><span class="lab">Monthly</span><span class="val">A</span><span class="val">B</span><span class="val">B − A</span></div>` +
    row("Fixed pay", ra.fixed, rb.fixed) + row("Flying above 40", ra.flyingAbove40, rb.flyingAbove40) + row("SOD", ra.sodA, rb.sodA) + row("Layovers", ra.layA, rb.layA) +
    row("Training + trainer", ra.trgA + ra.taA, rb.trgA + rb.taA) + row("Service Reward", ra.srA, rb.srA) + row("Variable Pay", ra.add, rb.add) +
    row("− PF + Gratuity", -ra.ded, -rb.ded) + row("Gross", ra.gross, rb.gross, {cls: "total"}) + row("− Tax", -ra.taxA, -rb.taxA) +
    row("Take-home", ra.net, rb.net, {cls: "total grand"}) + row("Take-home, yearly", ra.net * 12, rb.net * 12);
  const notes = [];
  if (A.shared || B.shared){ const c = vals[rank];
    notes.push(`Rank profiles use your current hours (${num(E.hrs(c.bh))} block, ${num(E.hrs(c.sod))} SOD, ${Math.max(0, Math.floor(E.amt(c.lay)))} layovers) and ${num(Math.min(Math.max(E.amt(c.tax), 0), 100))}% tax. Each rank uses its own fixed pay, rates, PF + Gratuity, Variable Pay and Service Reward as entered on its tab.`);
    if ((A.k === "sc" && A.s === "trainer") || (B.k === "sc" && B.s === "trainer")) notes.push(`Trainer uses the training hours (${num(E.hrs(vals.sc.trh))}) and trainer allowance (${inr(E.amt(vals.sc.ta))}) entered for Senior Commander.`);
  }
  if (!A.shared || !B.shared) notes.push("Your current calculation and saved scenarios use their own hours and entries.");
  if (ra.layRate !== rb.layRate || ra.sodRate !== rb.sodRate) notes.push("Layover and SOD rates differ by rank.");
  $("cmp-note").textContent = notes.join(" ");
}

// ---------- Saved ----------
function renderSaved(){
  $("saved-empty").hidden = saved.length > 0;
  $("saved-list").innerHTML = saved.map(s => { const {r, chk} = calcFor(s.rank, s.v, s.sub);
    return `<div class="saved-row"><span class="row-main" role="button" tabindex="0" data-open="${s.id}"><b>${esc(s.name)}</b><small>${esc(label(s.rank, s.sub))} · ${num(E.hrs(s.v.bh))} hrs · ${fmtDate(s.ts)}${s.id === editingId ? " · open" : ""}</small></span>
      <span class="amt num">${chk.ok ? inr(r.net) : "—"}</span>
      <button type="button" class="mini" data-cmp="${s.id}" aria-label="Compare ${esc(s.name)} with current">Compare</button>
      <button type="button" class="mini danger" data-del="${s.id}" aria-label="Delete ${esc(s.name)}">Delete</button></div>`; }).join("");
}
function openSaved(id){
  const s = saved.find(x => x.id === id); if (!s) return;
  const prev = {rank, sub, v: Object.assign({}, vals[s.rank]), editingId};
  rank = s.rank; if (s.rank === "sc") sub = s.sub || "line";
  vals[rank] = Object.assign(E.defaults(rank), s.v); editingId = id;
  store.rawSet("aix-rank", rank); store.rawSet("aix-sc-sub", sub); persist();
  renderRanks(); loadInputs(); go("breakdown");
  toast(`Opened “${s.name}”`, {label: "Undo", run: () => { vals[s.rank] = prev.v; rank = prev.rank; sub = prev.sub; editingId = prev.editingId;
    store.rawSet("aix-rank", rank); store.rawSet("aix-sc-sub", sub); store.set(RANKS[s.rank].store, vals[s.rank]); renderRanks(); loadInputs(); render(); }});
}
async function saveScenario(){
  const {r, chk} = calcFor(rank, vals[rank], sub); if (!chk.ok) return;
  const ex = editingId && saved.find(x => x.id === editingId);
  if (ex){
    const c = await dialog({title: "Save changes", text: `Update “${ex.name}”, or keep it and save this as a new scenario?`,
      buttons: [{label: `Update “${ex.name}”`, value: "update", cls: "pri"}, {label: "Save as new", value: "new"}, {label: "Cancel", value: null}]});
    if (!c) return;
    if (c === "update"){ Object.assign(ex, {rank, sub, v: Object.assign({}, vals[rank]), ts: Date.now()}); store.set("aix-saved", saved); toast(`Updated “${ex.name}”`); render(); return; }
  }
  const dflt = `${RANKS[rank].short || RANKS[rank].name} · ${num(r.bh)} hrs · ${new Date().toLocaleDateString("en-IN", {month: "short", year: "numeric"})}`;
  const name = await dialog({title: "Save scenario", text: "Give this calculation a name.", input: dflt, buttons: [{label: "Save", value: "input", cls: "pri"}, {label: "Cancel", value: null}]});
  if (name == null) return;
  const s = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || dflt, rank, sub, v: Object.assign({}, vals[rank]), ts: Date.now()};
  saved.unshift(s); editingId = s.id; store.set("aix-saved", saved); haptic(); toast(`Saved “${s.name}”`); render();
}
async function deleteSaved(id){
  const s = saved.find(x => x.id === id); if (!s) return;
  const ok = await dialog({title: `Delete “${s.name}”?`, text: "This can't be undone.", buttons: [{label: "Delete", value: true, cls: "danger"}, {label: "Cancel", value: false}]});
  if (!ok) return;
  saved = saved.filter(x => x.id !== id); if (editingId === id) editingId = null; store.set("aix-saved", saved); toast("Deleted"); render();
}

// ---------- Theme ----------
function applyTheme(t){
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  qa("#theme button").forEach(b => b.setAttribute("aria-checked", b.dataset.theme === (t || "system")));
  const dark = t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  qa('meta[name="theme-color"]').forEach(m => m.content = dark ? "#000000" : "#f2f2f7");
}

// ---------- Roster import sheet ----------
let lastFocus = null;
function openSheet(){
  lastFocus = document.activeElement; $("scrim").hidden = false; $("imp").hidden = false;
  requestAnimationFrame(() => { $("scrim").classList.add("on"); $("imp").classList.add("on"); });
  document.body.style.overflow = "hidden"; setTimeout(() => $("imp-close").focus(), 50);
}
function closeSheet(){
  const s = $("imp"); s.classList.remove("on"); s.style.transform = ""; $("scrim").classList.remove("on");
  setTimeout(() => { s.hidden = true; $("scrim").hidden = true; }, reduced() ? 0 : 420);
  document.body.style.overflow = ""; if (lastFocus && lastFocus.focus) lastFocus.focus();
}
(function dragToDismiss(){
  const head = $("imp-head"), sh = $("imp"); let y0 = null, t0 = 0, dy = 0;
  head.addEventListener("pointerdown", e => { if (e.target.closest("button") || innerWidth >= 760) return; y0 = e.clientY; t0 = performance.now(); dy = 0; sh.classList.add("drag"); head.setPointerCapture(e.pointerId); });
  head.addEventListener("pointermove", e => { if (y0 == null) return; dy = e.clientY - y0; sh.style.transform = `translateY(${dy > 0 ? dy : dy / 6}px)`; });
  const end = () => { if (y0 == null) return; const v = dy / Math.max(1, performance.now() - t0); y0 = null; sh.classList.remove("drag");
    if (dy > 120 || v > 0.6) closeSheet(); else sh.style.transform = ""; };
  head.addEventListener("pointerup", end); head.addEventListener("pointercancel", end);
})();

// ---------- Render all ----------
function render(){ renderCalc(); renderBreakdown(); renderHome(); renderCompare(); renderSaved(); }

// ---------- Events ----------
$("ranks").addEventListener("click", e => {
  const b = e.target.closest(".rank"); if (!b) return; const k = b.dataset.k;
  if (RANKS[k].soon){ $("rank-soon").textContent = `${RANKS[k].name} pay isn't in the app yet. It will be added once the rates are confirmed.`; $("rank-soon").hidden = false; return; }
  $("rank-soon").hidden = true; if (k === rank) return;
  haptic(); rank = k; editingId = null; touched.clear(); forceShow = false; store.rawSet("aix-rank", rank); renderRanks(); loadInputs(); render();
});
$("ranks").addEventListener("keydown", e => {
  if (!/Arrow(Left|Right|Up|Down)/.test(e.key)) return; e.preventDefault();
  const order = LIVE, i = order.indexOf(rank), n = order[(i + (/Right|Down/.test(e.key) ? 1 : order.length - 1)) % order.length];
  document.querySelector(`.rank[data-k="${n}"]`).click(); document.querySelector(`.rank[data-k="${n}"]`).focus();
});
$("sub").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || b.dataset.sub === sub) return;
  haptic(); sub = b.dataset.sub; store.rawSet("aix-sc-sub", sub); renderRanks(); loadInputs(); render(); });
$("theme").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; haptic(); const t = b.dataset.theme === "system" ? null : b.dataset.theme;
  t ? store.rawSet("aix-theme", t) : store.del("aix-theme"); applyTheme(t); });
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme(store.raw("aix-theme")));

$("frm").addEventListener("input", e => {
  const k = e.target.id; if (!FIELDS.includes(k)) return;
  vals[rank][k] = e.target.value; persist();
  // Roster import fills training hours: a Senior Commander with training hours is a trainer.
  if (!e.isTrusted && k === "trh" && rank === "sc" && sub === "line" && E.hrs(e.target.value) > 0){
    sub = "trainer"; store.rawSet("aix-sc-sub", sub); renderRanks(); loadInputs(); toast("Switched to Trainer: your roster has training hours");
  }
  render();
});
$("frm").addEventListener("focusout", e => { if (FIELDS.includes(e.target.id)){ touched.add(e.target.id); renderCalc(); } });
$("frm").addEventListener("submit", e => e.preventDefault());
$("frm").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT"){ e.preventDefault();
  const ins = qa("#frm input").filter(i => i.offsetParent), i = ins.indexOf(e.target); (ins[i + 1] || e.target).focus(); } });
qa(".stp").forEach(b => b.addEventListener("click", () => { const el = $("lay"), n = Math.max(0, (parseInt(el.value, 10) || 0) + +b.dataset.step);
  el.value = String(n); haptic(); el.dispatchEvent(new Event("input", {bubbles: true})); }));
$("rst").addEventListener("click", async () => {
  const ok = await dialog({title: "Reset to defaults?", text: `Your ${RANKS[rank].name} entries go back to 70 hours and the standard figures.`, buttons: [{label: "Reset", value: true, cls: "danger"}, {label: "Cancel", value: false}]});
  if (!ok) return; vals[rank] = E.defaults(rank); editingId = null; touched.clear(); forceShow = false; persist(); loadInputs(); render(); toast("Reset to defaults");
});
function calculate(){
  const {chk} = calcFor(rank, vals[rank], sub);
  forceShow = true; renderCalc();
  if (!chk.ok){ const k = FIELDS.find(f => chk.errors[f]); const el = $(k); if (k && ["ded","add","tax"].includes(k)) $("adj").open = true;
    el && el.focus(); haptic(); toast("Check the highlighted entries"); return; }
  store.set("aix-last", {rank, sub, ts: Date.now()}); haptic(); go("breakdown");
}
$("calc-go").addEventListener("click", calculate); $("calc-go2").addEventListener("click", calculate);
$("save-btn").addEventListener("click", saveScenario);
$("cmp-a").addEventListener("change", e => { store.rawSet("cmp-a", e.target.value); renderCompare(); });
$("cmp-b").addEventListener("change", e => { store.rawSet("cmp-b", e.target.value); renderCompare(); });
document.addEventListener("click", e => {
  const o = e.target.closest("[data-open]"); if (o){ openSaved(o.dataset.open); return; }
  const c = e.target.closest("[data-cmp]"); if (c){ store.rawSet("cmp-a", "s:" + c.dataset.cmp); store.rawSet("cmp-b", "cur"); $("cmp-a").value = ""; $("cmp-b").value = ""; go("compare"); return; }
  const d = e.target.closest("[data-del]"); if (d){ deleteSaved(d.dataset.del); return; }
  if (e.target.closest("[data-open-import]")) openSheet();
});
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-open][role=button]")){ e.preventDefault(); openSaved(e.target.dataset.open); }
  if (e.key === "Escape" && !$("imp").hidden) closeSheet();
});
$("imp-close").addEventListener("click", closeSheet);
$("scrim").addEventListener("click", closeSheet);
$("rapply").addEventListener("click", () => { setTimeout(() => { closeSheet(); go("calc"); toast("Hours added from your roster"); }, 0); });
$("reset-all").addEventListener("click", async () => {
  const ok = await dialog({title: "Reset all ranks?", text: "Every rank's entries go back to the defaults. Saved scenarios are kept.", buttons: [{label: "Reset all", value: true, cls: "danger"}, {label: "Cancel", value: false}]});
  if (!ok) return; for (const k of LIVE){ vals[k] = E.defaults(k); store.set(RANKS[k].store, vals[k]); } sub = "line"; store.rawSet("aix-sc-sub", sub); editingId = null;
  renderRanks(); loadInputs(); render(); toast("All ranks reset");
});
$("del-saved").addEventListener("click", async () => {
  if (!saved.length){ toast("No saved scenarios"); return; }
  const ok = await dialog({title: `Delete ${saved.length} saved scenario${saved.length > 1 ? "s" : ""}?`, text: "This can't be undone.", buttons: [{label: "Delete all", value: true, cls: "danger"}, {label: "Cancel", value: false}]});
  if (!ok) return; saved = []; editingId = null; store.set("aix-saved", saved); render(); toast("Saved scenarios deleted");
});

// ---------- Start ----------
applyTheme(store.raw("aix-theme"));
renderRanks(); loadInputs(); route();
window.__app = {vals: () => vals, rank: () => rank, sub: () => sub, calcFor}; // for testing
})();
