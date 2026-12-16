// CrewVault — interface. Every figure shown comes from engine.js.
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
const usd = n => "$" + Number(n.toFixed(2)).toLocaleString("en-US");
const signed = n => Math.round(n) === 0 ? "₹0" : (n > 0 ? "+" : "−") + "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
// Hours are shown as hours:minutes (68:50), the way rosters and payslips show them.
const hhmm = h => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const fmtDate = ts => new Date(ts).toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric"});
const LIVE = Object.keys(RANKS).filter(k => !RANKS[k].soon);

// ---------- State (same storage keys as the earlier version, so saved numbers carry over) ----------
let rank = store.raw("aix-rank"); if (!LIVE.includes(rank)) rank = "sc";
const vals = {};
for (const k of LIVE){ vals[k] = Object.assign(E.defaults(k), store.get(RANKS[k].store, {}) || {}); }
let sub = store.raw("aix-sc-sub");
const TR = k => !!RANKS[k].trainer; // ranks with a Line / Trainer choice (Senior Commander, Commander)
if (sub !== "line" && sub !== "trainer"){ const v = vals[TR(rank) ? rank : "sc"]; sub = (E.amt(v.ta) > 0 || E.hrs(v.trh) > 0) ? "trainer" : "line"; }
let saved = store.get("aix-saved", []); if (!Array.isArray(saved)) saved = [];
let editingId = null;
let hist = store.get("aix-history", []); if (!Array.isArray(hist)) hist = [];
let histTab = "months", histFY = null, planH = null;
const touched = new Set(); let forceShow = false;

const useOf = (k, s) => ({trainer: TR(k) && s === "trainer"});
// Inputs handed to the engine. A Line Captain has no training hours or trainer allowance.
const engineInputs = (k, v, s) => TR(k) && s !== "trainer" ? Object.assign({}, v, {trh:"0", ta:"0"}) : v;
const calcFor = (k, v, s) => ({r: E.compute(k, engineInputs(k, v, s)), chk: E.validate(k, v, useOf(k, s))});
const label = (k, s) => TR(k) ? `${RANKS[k].name} · ${s === "trainer" ? "Trainer" : "Line Captain"}` : RANKS[k].name;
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
window.toast = toast;
window.__cvDialog = o => dialog(o); // used by account.js
function dialog({title, text = "", input = null, placeholder = "", buttons}){
  return new Promise(res => {
    const d = $("dlg"); $("dlg-t").textContent = title; $("dlg-p").textContent = text;
    const inp = $("dlg-in"); inp.hidden = input == null; inp.value = input ?? ""; inp.placeholder = placeholder;
    $("dlg-btns").innerHTML = buttons.map((b, i) => `<button type="button" data-i="${i}" class="${b.cls || ""}">${esc(b.label)}</button>`).join("");
    const done = v => { d.close(); res(v); };
    qa("button", $("dlg-btns")).forEach(b => b.onclick = () => { const x = buttons[+b.dataset.i]; done(x.value === "input" ? inp.value.trim() : x.value); });
    d.oncancel = e => { e.preventDefault(); done(null); };
    $("dlg-form").onsubmit = e => { e.preventDefault(); const p = buttons.find(b => b.cls === "pri"); if (p) done(p.value === "input" ? inp.value.trim() : p.value); };
    d.showModal(); if (input != null){ inp.focus(); inp.select(); }
  });
}

// ---------- Navigation ----------
const VIEWS = ["home","calc","breakdown","roster","friends","history","fdtl","logbook","docs","settings"];
const ALIAS = {compare: "history", planner: "history", saved: "history"}; // earlier addresses (the Planner is now under History)
function route(){
  let v = location.hash.slice(1);
  if (v === "saved") histTab = "saved";
  if (v === "planner" || v === "compare") histTab = "plan";
  if (ALIAS[v]){ history.replaceState(null, "", "#" + ALIAS[v]); v = ALIAS[v]; }
  if (!VIEWS.includes(v)) v = "home";
  for (const s of qa(".view")) s.classList.toggle("on", s.dataset.view === v);
  for (const a of qa("[data-nav]")) a.dataset.nav.split(" ").includes(v) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  if (v === "calc" || v === "breakdown") for (const a of qa('[data-nav="calc breakdown"]')) a.href = "#" + v; // the Salary tab opens the side used last
  document.title = v === "home" ? "CrewVault" : $(`t-${{calc:"calc",breakdown:"bd",roster:"rost",friends:"friends",history:"hist",fdtl:"fdtl",logbook:"logbook",docs:"docs",settings:"set"}[v]}`).textContent + " · CrewVault";
  window.scrollTo(0, 0); render(); if (v === "roster") window.__roster?.view();
}
addEventListener("hashchange", route);
const go = v => { if (location.hash !== "#" + v) location.hash = v; else route(); };

// ---------- Calculator ----------
function renderRanks(){
  $("ranks").innerHTML = Object.entries(RANKS).map(([k, x]) => {
    const subTxt = x.soon ? "Coming soon" : `${inr(x.rates[0])}–${inr(x.rates[4]).slice(1)} / hr`;
    return `<button type="button" role="radio" class="rank${x.soon ? " soon" : ""}" data-k="${k}" aria-checked="${k === rank}"${x.soon ? ' aria-disabled="true"' : ""}><b>${esc(x.name)}</b><small>${subTxt}</small></button>`;
  }).join("");
  $("sub-wrap").hidden = !TR(rank);
  qa("#sub button").forEach(b => b.setAttribute("aria-checked", b.dataset.sub === sub));
  window.__roster?.render(); if (location.hash === "#roster") window.__roster?.view(); // Training shows only for a Trainer
}
// Training hours are paid only to a Senior Commander or Commander who chose Trainer.
window.isTrainer = () => !(window.__contract && window.__contract.on()) && useOf(rank, sub).trainer;
function loadInputs(){
  const v = vals[rank];
  for (const k of FIELDS){ const el = $(k); if (el) el.value = v[k] ?? ""; }
  const RK = RANKS[rank], R = RK.rates;
  $("sod-rate").textContent = inr(R[0] * 0.65); $("lay-rate").textContent = inr(RK.lay);
  $("intl-rate").textContent = `$${RK.intl}`;
  $("trg-rate").textContent = inr(RANKS[rank].trg || RANKS.sc.trg);
  $("g-trainer").hidden = !useOf(rank, sub).trainer;
  $("g-sr").hidden = !RK.sr;
  if (RK.sr) $("sr-hint").textContent = `${inr(RK.sr)} a year. Enter the amount paid this month.`;
  $("ded-hint").textContent = `Employer PF ${inr(RK.pfm)} + Gratuity ${inr(RK.grm)} a month. Variable Pay: annual bonus ${inr(RK.bonus)} ÷ 12 if paid monthly. Tax is a flat estimate.`;
}
// The allowance fields show once there are international days (or a rate was entered before).
function showChecks(chk){
  for (const k of FIELDS){
    const f = document.querySelector(`.field[data-f="${k}"]`); if (!f) continue;
    const show = forceShow || touched.has(k) || (vals[rank][k] ?? "") !== "";
    let msg = "", cls = "";
    if (chk.errors[k] && (show || k !== "bh")){ msg = chk.errors[k]; cls = "err"; }
    else if (chk.warnings[k]){ msg = chk.warnings[k]; cls = "warn"; }
    else if (["bh","sod","trh"].includes(k) && /^\s*\d*\.\d+\s*$/.test(vals[rank][k] || "")) msg = `= ${hhmm(E.hrs(vals[rank][k]))} hrs`;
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
  $("c-usd-wrap").hidden = !(ok && r.intl > 0); $("c-usd").textContent = usd(r.intlUSD);
  document.querySelector(".calc-bar").classList.toggle("err", !ok);
  if (!ok) $("cb-net").textContent = "Check entries";
}

// ---------- Breakdown ----------
const line = (lab, val, opt = {}) => `<div class="line${opt.cls ? " " + opt.cls : ""}"><span class="lab">${lab}${opt.small ? `<small>${opt.small}</small>` : ""}</span><span class="val${opt.vcls ? " " + opt.vcls : ""}">${val}</span></div>`;
const COLORS = ["var(--bar1)","var(--bar2)","var(--bar3)","var(--bar4)","var(--bar5)","var(--bar6)","var(--text3)"];
function renderBreakdown(){
  const RK = RANKS[rank], {r, chk} = calcFor(rank, vals[rank], sub), R = RK.rates, use = useOf(rank, sub);
  $("bd-error").hidden = chk.ok; $("bd-body").hidden = !chk.ok; $("save-btn").disabled = !chk.ok;
  $("bd-ctx").textContent = `${label(rank, sub)} · ${hhmm(r.bh)} block hours${r.sodh ? ` · ${hhmm(r.sodh)} SOD hours` : ""}${r.lay ? ` · ${r.lay} layover${r.lay > 1 ? "s" : ""}` : ""}${r.intl ? ` · ${num(r.intl)} international day${r.intl === 1 ? "" : "s"}` : ""}`;
  if (!chk.ok) return;
  setNum($("b-net"), r.net); setNum($("b-gross"), r.gross); setNum($("b-tax"), -r.taxA);

  const varItems = [];
  r.slabs.filter(s => s[1] > 0).forEach(s => varItems.push([`Flying ${s[0]} hrs`, `${hhmm(s[1])} hrs × ${inr(s[2])}`, s[1] * s[2]]));
  if (!varItems.length) varItems.push(["Flying above 40 hours", r.bh < 40 ? "Below 40 hours: the 40-hour minimum still applies" : "No hours above 40", 0]);
  varItems.push(["SOD allowance", `${hhmm(r.sodh)} hrs × ${inr(r.sodRate)}`, r.sodA]);
  varItems.push(["Domestic layovers", `${r.lay} × ${inr(r.layRate)}`, r.layA]);
  if (use.trainer){ varItems.push(["Training allowance", `${hhmm(r.trh)} hrs × ${inr(r.trgRate)}`, r.trgA]); varItems.push(["Trainer allowance", "Monthly, as entered", r.taA]); }
  if (RK.sr) varItems.push(["Service Reward", "As entered", r.srA]);
  varItems.push(["Variable Pay", "As entered", r.add]);
  const varTotal = varItems.reduce((a, x) => a + x[2], 0), earnTotal = r.fixed + varTotal;

  $("b-fixed").innerHTML = line("Fixed pay", inr(r.fixed), {small: `Basic, HRA, allowances${RK.sr ? " (without Service Reward)" : ""} and 40 hrs × ${inr(R[0])}`});
  $("b-fixed-note").textContent = `Total Fixed Pay ÷ 12. Paid in full whatever your hours; the first 40 hours of flying are already in it.`;
  $("b-var").innerHTML = varItems.map(x => line(x[0], inr(x[2]), {small: x[1]})).join("") + line("Variable earnings", inr(varTotal), {cls: "total"}) +
    (r.intl ? line("International allowance", usd(r.intlUSD), {small: `${num(r.intl)} days × ${usd(r.usd)} · paid in US dollars, not in the rupee totals`}) : "");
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
    line("SOD", `${inr(r.sodRate)} / hr`, {small: `65% of ${inr(R[0])}`}) + line("Domestic layover", `${inr(RK.lay)} a night`) + line("International layover", `$${RK.intl} a day`, {small: "For each 24 hours, paid in US dollars"}) +
    (use.trainer ? line("Training", `${inr(RK.trg)} / hr`, {small: `${Math.round(RK.trgShare * 100)}% of ${inr(R[0])}`}) : "");
  $("b-rates-note").textContent = `Basic + flying allowance = ${inr(RK.base)} (fixed pay${RK.sr ? " without Service Reward" : ""}, including 40 hrs × ${inr(R[0])}) + hours in each slab × that slab's rate.`;
  const M = E.matrix(rank), near = M.reduce((b, m) => Math.abs(m[0] - r.bh) < Math.abs(b[0] - r.bh) ? m : b);
  $("mx-h").textContent = `${RK.short} salary table by hours`;
  $("mx").innerHTML = M.map(m => line(`${m[0]} hours${m[0] === 40 ? " (minimum)" : m[0] === 70 ? " (standard)" : ""}`, inr(m[1]), {cls: m === near ? "hit" : ""})).join("");
}

// ---------- Home ----------
function renderHome(){
  window.__glance?.draw();
  const {r, chk} = calcFor(rank, vals[rank], sub), last = store.get("aix-last", null);
  $("h-rank").textContent = RANKS[rank].name;
  $("h-ranksub").textContent = TR(rank) ? (sub === "trainer" ? "Trainer" : "Line Captain") : `${inr(RANKS[rank].rates[0])} an hour up to 40`;
  if (chk.ok){ setNum($("h-net"), r.net);
    $("h-meta").textContent = `${label(rank, sub)} · ${hhmm(r.bh)} block hours · gross ${inr(r.gross)}` + (r.intl ? ` · plus ${usd(r.intlUSD)} international allowance` : "") + (last && last.rank === rank ? ` · calculated ${fmtDate(last.ts)}` : "");
  } else { $("h-net")._v = null; $("h-net").textContent = "—"; $("h-meta").textContent = "Some entries need fixing in the Calculator."; }
  const recent = saved.slice(0, 3);
  $("h-recent-wrap").hidden = !recent.length;
  $("h-recent").innerHTML = recent.map(s => { const {r: x, chk: c} = calcFor(s.rank, s.v, s.sub);
    return `<button type="button" class="row link" data-open="${s.id}"><span class="row-main">${esc(s.name)}<small>${esc(label(s.rank, s.sub))} · ${fmtDate(s.ts)}</small></span><span class="num">${c.ok ? inr(x.net) : "—"}</span><span class="chev" aria-hidden="true"></span></button>`; }).join("");
}


// ---------- Planner ----------
// Only block hours change; every other entry is the Calculator's. Figures come from the engine.
const atHours = h => { const v = Object.assign({}, vals[rank], {bh: String(h)}); return E.compute(rank, engineInputs(rank, v, sub)); };
const SLABS = [[40, 70, 1, "40–70"], [70, 80, 2, "70–80"], [80, 90, 3, "80–90"], [90, Infinity, 4, "90+"]];
function renderPlanner(){
  const RK = RANKS[rank], chk = E.validate(rank, Object.assign({}, vals[rank], {bh: "70"}), useOf(rank, sub));
  $("p-ctx").textContent = `${label(rank, sub)}. Move the slider to see what more or fewer block hours would pay this month.`;
  $("p-error").hidden = chk.ok; $("p-body").hidden = !chk.ok; if (!chk.ok) return;
  const curOk = E.validate(rank, vals[rank], useOf(rank, sub)).ok, curH = E.hrs(vals[rank].bh);
  if (planH == null) planH = Math.min(110, Math.max(40, Math.round((curOk ? curH : 70) * 2) / 2));
  const sl = $("p-slider"); if (+sl.value !== planH) sl.value = planH;
  sl.setAttribute("aria-valuetext", `${hhmm(planH)} block hours`);
  const r = atHours(planH), cur = curOk ? atHours(curH) : null;
  $("p-h").textContent = hhmm(planH); setNum($("p-net"), r.net);
  $("p-diff").textContent = cur ? (Math.abs(planH - curH) < 1e-9 ? `Your current hours · gross ${inr(r.gross)}` :
    `${signed(r.net - cur.net)} take-home vs your ${hhmm(curH)} hours · gross ${inr(r.gross)}`) : `Gross ${inr(r.gross)}`;
  $("p-use").disabled = cur && Math.abs(planH - curH) < 1e-9;
  // Facts at these hours
  const one = atHours(planH + 1), R = RK.rates, slab = SLABS.find(x => planH >= x[0] && planH < x[1]);
  const next = SLABS.find(x => x[0] > planH);
  const rows = [];
  rows.push(line("Next hour adds", planH < 40 ? "₹0" : signed(one.net - r.net), {small: planH < 40 ? "Hours up to 40 are covered by fixed pay" : `${inr(one.gross - r.gross)} before tax, in the ${slab[3]} hour slab`}));
  rows.push(line(next ? `From ${next[0]} hours` : "Top slab", next ? `${inr(R[next[2]])} / hr` : `${inr(R[4])} / hr`, {small: next ? `${hhmm(next[0] - planH)} hours from here. Now ${inr(R[slab[2]])} / hr.` : "Every hour above 90 is paid at the highest rate"}));
  rows.push(line("Take-home, yearly", inr(r.net * 12), {small: "If every month were the same"}));
  $("p-facts").innerHTML = rows.join("");
  drawPlan(cur ? curH : null);
  renderTarget();
}
function drawPlan(curH){
  const svg = $("p-chart"), W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
  const pts = []; for (let h = 40; h <= 110; h += 0.5) pts.push([h, atHours(h).net]);
  const lo = pts[0][1], hi = pts[pts.length - 1][1], pad = {l: 8, r: 8, t: 22, b: 22};
  const x = h => pad.l + (h - 40) / 70 * (W - pad.l - pad.r), y = n => pad.t + (1 - (n - lo) / Math.max(1, hi - lo)) * (H - pad.t - pad.b);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const base = H - pad.b, ticks = [40, 70, 80, 90, 110];
  let g = `<path class="ar" d="${d}L${x(110)},${base}L${x(40)},${base}Z"/><line class="base" x1="${pad.l}" x2="${W - pad.r}" y1="${base}" y2="${base}"/>`;
  g += [70, 80, 90].map(h => `<line class="gl" x1="${x(h)}" x2="${x(h)}" y1="${pad.t - 6}" y2="${base}"/>`).join("");
  g += ticks.map((h, i) => `<text x="${x(h)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}">${h}${i === ticks.length - 1 ? " hrs" : ""}</text>`).join("");
  g += `<path class="ln" d="${d}"/>`;
  if (curH != null && curH >= 40 && curH <= 110) g += `<circle class="now" cx="${x(curH)}" cy="${y(atHours(curH).net)}" r="5"><title>Your current hours</title></circle>`;
  const pr = atHours(planH);
  g += `<circle class="pt" cx="${x(planH)}" cy="${y(pr.net)}" r="7"/>`;
  g += `<text x="${pad.l}" y="12">${inr(hi)} at 110 hrs</text>`;
  svg.innerHTML = g;
}
function renderTarget(){
  const s = $("p-target").value.trim(), out = $("p-res"), msg = $("p-target-msg"), f = $("p-target").closest(".field");
  f.classList.remove("err"); msg.textContent = ""; out.hidden = true; if (!s) return;
  const t = E.amt(s);
  if (!/^\d[\d,]*(\.\d+)?$/.test(s) || t <= 0){ f.classList.add("err"); msg.textContent = "Enter the take-home you want as a number, like 700000."; return; }
  const floor = atHours(40).net, ceil = atHours(300).net;
  let html;
  if (t <= floor) html = line("Already covered", "40:00 hrs", {small: `The 40-hour minimum already pays ${inr(floor)} take-home.`, cls: "total grand"});
  else if (t > ceil) html = line("Out of reach", "—", {small: `Even 300 hours would pay ${inr(ceil)} take-home.`, cls: "total"});
  else {
    let a = 2400, b = 18000; // minutes: 40 to 300 hours
    while (a < b){ const m = (a + b) >> 1; if (atHours(m / 60).net >= t) b = m; else a = m + 1; }
    const h = a / 60, r = atHours(h), curH = E.hrs(vals[rank].bh), dh = h - curH;
    html = line("Block hours needed", `${hhmm(h)} hrs`, {small: `Take-home ${inr(r.net)}`, cls: "total grand"}) +
      line(dh > 0 ? "More than now" : "Less than now", `${hhmm(Math.abs(dh))} hrs`, {small: `You have ${hhmm(curH)} hours in the Calculator`}) +
      `<button type="button" class="row link" id="p-tgo"><span class="row-main">Show ${hhmm(h)} hours on the slider</span><span class="chev" aria-hidden="true"></span></button>`;
    out.dataset.h = h;
  }
  out.innerHTML = html; out.hidden = false;
}
// ---------- History ----------
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const mName = m => { const [y, n] = m.split("-"); return `${MONTHS[+n - 1]} ${y}`; };
const fyOf = m => { const [y, n] = m.split("-").map(Number); return n >= 4 ? y : y - 1; }; // Indian financial year, April to March
const fyName = y => `FY ${y}–${String(y + 1).slice(2)} (Apr ${y} – Mar ${y + 1})`;
function renderHistory(){
  qa("#hist-tabs button").forEach(b => b.setAttribute("aria-checked", b.dataset.t === histTab));
  $("hist-months").hidden = histTab !== "months"; $("hist-saved").hidden = histTab !== "saved"; $("hist-plan").hidden = histTab !== "plan";
  if (histTab === "plan") renderPlanner();
  const nowFY = fyOf(ym(new Date())), years = [...new Set([nowFY, ...hist.map(h => fyOf(h.m))])].sort((a, b) => b - a);
  if (histFY == null || !years.includes(histFY)) histFY = nowFY;
  $("hist-fy").innerHTML = years.map(y => `<option value="${y}"${y === histFY ? " selected" : ""}>${esc(fyName(y))}</option>`).join("");
  const rows = hist.filter(h => fyOf(h.m) === histFY).sort((a, b) => b.m.localeCompare(a.m));
  $("hist-body").hidden = !rows.length; $("hist-empty").hidden = !!rows.length;
  if (rows.length){
    const sum = k => rows.reduce((a, h) => a + (k === "bh" ? h[k] : Math.round(h[k])), 0); // add the figures as shown
    $("hist-tiles").innerHTML = [["Take-home", inr(sum("net")), "big"], ["Gross", inr(sum("gross"))], ["Tax (estimate)", inr(-sum("taxA")), "ded"],
      ["Average a month", inr(sum("net") / rows.length)], ["Block hours", hhmm(sum("bh"))], ["Months added", `${rows.length} of 12`]]
      .map(t => `<div class="${t[2] || ""}"><span>${t[0]}</span><b>${t[1]}</b></div>`).join("");
    const max = Math.max(...rows.map(h => h.net), 1), cur = ym(new Date());
    const cols = Array.from({length: 12}, (_, i) => { const n = (i + 3) % 12, y = histFY + (n < 3 ? 1 : 0), m = `${y}-${String(n + 1).padStart(2, "0")}`;
      const h = rows.find(x => x.m === m);
      return `<div class="c${h ? "" : " none"}${m === cur ? " cur" : ""}" title="${esc(mName(m))}: ${h ? inr(h.net) : "not added"}"><div class="b" style="height:${h ? Math.max(4, h.net / max * 100) : 2}%"></div><span class="m" aria-hidden="true">${MONTHS[n][0]}</span></div>`; });
    $("hist-bars").innerHTML = cols.join("");
    $("hist-bars").setAttribute("aria-label", "Take-home by month: " + rows.slice().reverse().map(h => `${mName(h.m)} ${inr(h.net)}`).join(", "));
    $("hist-list").innerHTML = rows.map(h => `<div class="hist-row"><span class="row-main" role="button" tabindex="0" data-hopen="${h.m}"><b>${mName(h.m)}</b><small>${esc(label(h.rank, h.sub))} · ${hhmm(h.bh)} hrs · gross ${inr(h.gross)}</small></span>
      <span class="side"><span class="amt num">${inr(h.net)}</span>
      <button type="button" class="mini danger" data-hdel="${h.m}" aria-label="Remove ${mName(h.m)}">Remove</button></span></div>`).join("");
  }
}
async function addToHistory(){
  const {r, chk} = calcFor(rank, vals[rank], sub);
  if (!chk.ok){ toast("Fix the highlighted entries first"); go("calc"); return; }
  const now = new Date(), cm = ym(now), pm = ym(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const m = await dialog({title: "Add to History", text: `${label(rank, sub)} · ${hhmm(r.bh)} hrs · take-home ${inr(r.net)}. Which month is this for?`,
    buttons: [{label: mName(cm), value: cm, cls: "pri"}, {label: mName(pm), value: pm}, {label: "Cancel", value: null}]});
  if (!m) return;
  const ex = hist.find(h => h.m === m);
  if (ex){ const ok = await dialog({title: `Replace ${mName(m)}?`, text: `${mName(m)} already has a take-home of ${inr(ex.net)}. Replace it with ${inr(r.net)}?`,
    buttons: [{label: "Replace", value: true, cls: "pri"}, {label: "Cancel", value: false}]}); if (!ok) return; }
  hist = hist.filter(h => h.m !== m);
  hist.push({m, rank, sub, v: Object.assign({}, vals[rank]), bh: r.bh, net: r.net, gross: r.gross, taxA: r.taxA, ts: Date.now()});
  store.set("aix-history", hist); histFY = fyOf(m); histTab = "months"; haptic();
  toast(`Added ${mName(m)} to History`); render(); go("history");
}
function openHistory(m){
  const h = hist.find(x => x.m === m); if (!h) return;
  const prev = {rank, sub, v: Object.assign({}, vals[h.rank])};
  rank = h.rank; if (TR(h.rank)) sub = h.sub || "line";
  vals[rank] = Object.assign(E.defaults(rank), h.v); editingId = null; planH = null;
  store.rawSet("aix-rank", rank); store.rawSet("aix-sc-sub", sub); persist(); renderRanks(); loadInputs(); go("breakdown");
  toast(`Opened ${mName(m)}`, {label: "Undo", run: () => { vals[h.rank] = prev.v; rank = prev.rank; sub = prev.sub;
    store.rawSet("aix-rank", rank); store.rawSet("aix-sc-sub", sub); store.set(RANKS[h.rank].store, vals[h.rank]); renderRanks(); loadInputs(); render(); }});
}
async function removeHistory(m){
  const ok = await dialog({title: `Remove ${mName(m)}?`, text: "This can't be undone.", buttons: [{label: "Remove", value: true, cls: "danger"}, {label: "Cancel", value: false}]});
  if (!ok) return; hist = hist.filter(h => h.m !== m); store.set("aix-history", hist); toast("Removed"); render();
}

// ---------- Saved ----------
function renderSaved(){
  $("saved-empty").hidden = saved.length > 0;
  $("saved-list").innerHTML = saved.map(s => { const {r, chk} = calcFor(s.rank, s.v, s.sub);
    return `<div class="saved-row"><span class="row-main" role="button" tabindex="0" data-open="${s.id}"><b>${esc(s.name)}</b><small>${esc(label(s.rank, s.sub))} · ${hhmm(E.hrs(s.v.bh))} hrs · ${fmtDate(s.ts)}${s.id === editingId ? " · open" : ""}</small></span>
      <span class="amt num">${chk.ok ? inr(r.net) : "—"}</span>
      <button type="button" class="mini danger" data-del="${s.id}" aria-label="Delete ${esc(s.name)}">Delete</button></div>`; }).join("");
}
function openSaved(id){
  const s = saved.find(x => x.id === id); if (!s) return;
  const prev = {rank, sub, v: Object.assign({}, vals[s.rank]), editingId};
  rank = s.rank; if (TR(s.rank)) sub = s.sub || "line";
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
  const dflt = `${RANKS[rank].short || RANKS[rank].name} · ${hhmm(r.bh)} hrs · ${new Date().toLocaleDateString("en-IN", {month: "short", year: "numeric"})}`;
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
function render(){ renderCalc(); renderBreakdown(); renderHome(); renderPlanner(); renderHistory(); renderSaved(); }

// ---------- Events ----------
$("ranks").addEventListener("click", e => {
  const b = e.target.closest(".rank"); if (!b) return; const k = b.dataset.k;
  if (RANKS[k].soon){ $("rank-soon").textContent = `${RANKS[k].name} pay isn't in the app yet. It will be added once the rates are confirmed.`; $("rank-soon").hidden = false; return; }
  $("rank-soon").hidden = true; if (k === rank) return;
  haptic(); rank = k; editingId = null; planH = null; touched.clear(); forceShow = false; store.rawSet("aix-rank", rank); renderRanks(); loadInputs(); render();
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
  if (k === "bh") planH = null; // the Planner starts from the Calculator's hours
  render();
});
$("frm").addEventListener("focusout", e => { if (FIELDS.includes(e.target.id)){ touched.add(e.target.id); renderCalc(); } });
$("frm").addEventListener("submit", e => e.preventDefault());
$("frm").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.tagName === "INPUT"){ e.preventDefault();
  const ins = qa("#frm input").filter(i => i.offsetParent), i = ins.indexOf(e.target); (ins[i + 1] || e.target).focus(); } });
qa(".stp[data-step]").forEach(b => b.addEventListener("click", () => { const el = $("lay"), n = Math.max(0, (parseInt(el.value, 10) || 0) + +b.dataset.step);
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
// Planner
const setPlan = (h, exact) => { planH = Math.min(110, Math.max(40, exact ? h : Math.round(h * 2) / 2)); renderPlanner(); };
$("p-slider").addEventListener("input", e => { const h = +e.target.value; if (Math.floor(h) !== Math.floor(planH)) haptic(); planH = h; renderPlanner(); });
qa(".stp[data-p]").forEach(b => b.addEventListener("click", () => { haptic(); setPlan(planH + +b.dataset.p); }));
$("p-use").addEventListener("click", () => { vals[rank].bh = hhmm(planH); persist(); loadInputs(); haptic(); render(); toast(`Calculator set to ${hhmm(planH)} block hours`, {label: "Open", run: () => go("calc")}); });
$("p-target").addEventListener("input", () => { store.rawSet("aix-target", $("p-target").value); renderTarget(); });
new ResizeObserver(() => { if (!$("p-body").hidden) renderPlanner(); }).observe($("p-chart"));
// History
// Salary tab: Calculator | Breakdown switch at the top of both pages
for (const sg of qa(".sal-tabs")) sg.addEventListener("click", e => { const b = e.target.closest("button"); if (!b || b.getAttribute("aria-checked") === "true") return; haptic(); go(b.dataset.go); });
$("hist-tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || b.dataset.t === histTab) return; haptic(); histTab = b.dataset.t; renderHistory(); });
$("hist-fy").addEventListener("change", e => { histFY = +e.target.value; renderHistory(); });
$("hist-add").addEventListener("click", addToHistory); $("bd-hist").addEventListener("click", addToHistory);
document.addEventListener("click", e => {
  const o = e.target.closest("[data-open]"); if (o){ openSaved(o.dataset.open); return; }
  const ho = e.target.closest("[data-hopen]"); if (ho){ openHistory(ho.dataset.hopen); return; }
  const hd = e.target.closest("[data-hdel]"); if (hd){ removeHistory(hd.dataset.hdel); return; }
  const tg = e.target.closest("#p-tgo"); if (tg){ setPlan(+$("p-res").dataset.h, true); $("p-slider").scrollIntoView({block: "center", behavior: reduced() ? "auto" : "smooth"}); return; }
  const d = e.target.closest("[data-del]"); if (d){ deleteSaved(d.dataset.del); return; }
  if (e.target.closest("[data-open-import]")) openSheet();
});
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-open][role=button]")){ e.preventDefault(); openSaved(e.target.dataset.open); }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-hopen][role=button]")){ e.preventDefault(); openHistory(e.target.dataset.hopen); }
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

$("del-hist").addEventListener("click", async () => {
  if (!hist.length){ toast("No history"); return; }
  const ok = await dialog({title: `Delete ${hist.length} month${hist.length > 1 ? "s" : ""} of history?`, text: "This can't be undone.", buttons: [{label: "Delete all", value: true, cls: "danger"}, {label: "Cancel", value: false}]});
  if (!ok) return; hist = []; store.set("aix-history", hist); render(); toast("History deleted");
});

// ---------- Start ----------
applyTheme(store.raw("aix-theme"));
$("p-target").value = store.raw("aix-target") || "";
renderRanks(); loadInputs(); route();
// ---------- App version and updates ----------
// A new version is downloaded in the background; it is used once the pilot taps Update.
const APP_VERSION = 61; // keep the same as the version in sw.js; used only to spot updates
const VERSION_NAME = "Beta v57"; // the name pilots see: keep NAME in sw.js the same. Raise it with every release (Beta v32, v33…), together with APP_VERSION.
window.APP_VERSION_NUM = APP_VERSION; // for error reports
let swReg = null, waitingSW = null, newVer = null, wantReload = false, updHidden = false;
// The page and the code must be the same version. If this phone has an older copy of the page
// (for example during an update), load it again once so every part matches.
(() => { const v = $("ver-name"), k = "cv-page-reload-" + VERSION_NAME;
  if (v && v.textContent.trim() !== VERSION_NAME){ try { if (!sessionStorage.getItem(k)){ sessionStorage.setItem(k, "1"); location.reload(); } } catch(e){} } })();
$("ver-name").textContent = VERSION_NAME;
let newName = "";
function swAsk(sw, type){ return new Promise(res => { const ch = new MessageChannel(); ch.port1.onmessage = e => res(e.data); try { sw.postMessage({type}, [ch.port2]); } catch(e){ res(null); } setTimeout(() => res(null), 3000); }); }
const swVersion = sw => swAsk(sw, "version");
function showUpdate(){
  const on = !!newVer;
  const show = on && !updHidden, was = !$("upd").hidden;
  if (justUpdated) return; // the "CrewVault Updated" notice is showing: it hands back to this when closed
  $("upd").hidden = !show; if (show && !was) setTimeout(() => $("upd").querySelector(".upd-card").focus(), 50);
  $("upd-v").textContent = newName || "New version"; $("ver-go").hidden = !on; $("ver-new").textContent = newName ? " (" + newName + ")" : "";
  $("ver-state").textContent = on ? `A new version${newName ? ", " + newName + "," : ""} is ready to install.` : navigator.onLine === false ? "You're offline. Connect to check for updates." : "You have the latest version.";
}
async function onWaiting(sw){
  if (!sw) return;
  const v = await swVersion(sw);
  if (v != null && v <= APP_VERSION){ sw.postMessage({type: "update"}); return; } // already running these files: switch over quietly
  const n = await swAsk(sw, "name"); newName = typeof n === "string" ? n.slice(0, 30) : "";
  waitingSW = sw; newVer = v || APP_VERSION + 1; showUpdate();
}
function applyUpdate(){
  haptic(); wantReload = true; $("upd-go").disabled = true; $("upd-go").textContent = "Updating…";
  if (waitingSW) waitingSW.postMessage({type: "update"}); else location.reload();
  setTimeout(() => location.reload(), 4000); // in case the switch-over isn't reported
}
async function checkUpdate(manual){
  if (!swReg){ if (manual) toast(navigator.onLine === false ? "You're offline" : "Updates aren't available in this browser"); return; }
  if (manual){ $("ver-state").textContent = "Checking for updates…"; updHidden = false; }
  try { await swReg.update(); } catch(e){}
  setTimeout(() => { if (swReg.waiting) onWaiting(swReg.waiting); else if (!swReg.installing) showUpdate(); if (manual && !newVer && !swReg.installing) toast("You have the latest version"); }, 800);
}
if ("serviceWorker" in navigator){
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (wantReload) location.reload(); });
  addEventListener("load", async () => {
    try { swReg = await navigator.serviceWorker.register("sw.js"); } catch(e){ swReg = null; }
    if (!swReg){ $("ver-state").textContent = "Updates aren't available in this browser."; return; }
    swReg.addEventListener("updatefound", () => { const w = swReg.installing; if (!w) return;
      $("ver-state").textContent = "Downloading an update…";
      w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) onWaiting(w); else if (w.state === "activated" || w.state === "redundant") showUpdate(); }); });
    if (swReg.waiting) onWaiting(swReg.waiting); else checkUpdate(false);
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkUpdate(false); });
  setInterval(() => checkUpdate(false), 30 * 60000);
} else $("ver-state").textContent = "Updates aren't available in this browser.";
// Opening the app online already loads the newest files, so an update is usually in place before the check above runs.
// Tell the pilot once, the first time a new version opens. (A first install is not an update: nothing is shown.)
const WHATS_NEW = ""; // one short line about this release, or "" for none
// This release's news, for iPhone pilots on Crew Access airlines (the sync works through Apple's Shortcuts app).
const NEWS = (() => { const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let air = ""; try { air = localStorage.getItem("aix-airline") || ""; } catch(e){} // contract.js loads after this file
  return ios && air !== "indigo" ? {title: "Auto Roster Sync Is Now Live", text: "Your Crew Access roster, with training and the pilots on each flight, can now come into CrewVault by itself. Set it up once in about a minute.", go: "Set Up Now"} : null; })();
let justUpdated = false;
(() => { const k = "cv-last-ver"; let last = null; try { last = localStorage.getItem(k); localStorage.setItem(k, VERSION_NAME); } catch(e){}
  let used = false; try { used = !!(localStorage.getItem("cv-profile") || localStorage.getItem("aix-rank")); } catch(e){}
  if (last === VERSION_NAME || (!last && !used)) return; // same version, or a new install
  justUpdated = true;
  $("upd-t").textContent = NEWS ? NEWS.title : "CrewVault Updated"; $("upd-v").textContent = VERSION_NAME;
  $("upd-m").textContent = NEWS ? NEWS.text : "You now have the latest version." + (WHATS_NEW ? " " + WHATS_NEW : "");
  $("upd-go").textContent = NEWS ? NEWS.go : "OK"; $("upd-x").hidden = !NEWS; $("upd").hidden = false;
  setTimeout(() => $("upd").querySelector(".upd-card").focus(), 50); })();
function closeUpdated(){ justUpdated = false; $("upd").hidden = true; $("upd-t").textContent = "Update Available"; $("upd-m").textContent = "A new version of CrewVault is ready. Update to continue.";
  $("upd-go").textContent = "Update"; $("upd-x").hidden = false; showUpdate(); }
$("upd-go").addEventListener("click", e => { if (justUpdated){ e.stopImmediatePropagation(); const news = NEWS && $("upd-go").textContent === NEWS.go; closeUpdated();
  if (news) setTimeout(() => { const o = document.querySelector("[data-open-import]"); if (o) o.click(); setTimeout(() => { const c = $("cvt-card"); if (c) c.scrollIntoView({block: "start"}); }, 400); }, 100); } });
$("upd-go").addEventListener("click", applyUpdate);
$("ver-go").addEventListener("click", applyUpdate);
$("upd-x").addEventListener("click", e => { if (justUpdated){ e.stopImmediatePropagation(); closeUpdated(); return; } updHidden = true; showUpdate(); });
$("upd").addEventListener("keydown", e => { if (e.key === "Escape"){ if (justUpdated) closeUpdated(); else { updHidden = true; showUpdate(); } } });
$("ver-check").addEventListener("click", () => checkUpdate(true));

window.__app = {vals: () => vals, rank: () => rank, sub: () => sub, calcFor, dialog}; // for testing

// Moving to a new home-screen icon. iPhone keeps the name and icon a home-screen app had when it was
// added, and each icon has its own storage, so the data is copied from the old icon and pasted into the new one.
(() => {
  const MINE = k => /^(aix-|srcdr|cv-|sr-)/.test(k) && !/^(aix-mv-|cv-move|cv-page-reload-)/.test(k); // every saved item, logbook included
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const alone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const keys = () => { const a = []; try { for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (MINE(k)) a.push(k); } } catch(e){} return a; };
  const pack = () => { const o = {}; keys().forEach(k => o[k] = store.raw(k)); return "CREWVAULT1:" + btoa(unescape(encodeURIComponent(JSON.stringify(o)))); };
  const unpack = t => { const m = String(t || "").replace(/\s+/g, "").match(/CREWVAULT1:([A-Za-z0-9+/=]+)/); if (!m) return null;
    try { const o = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return o && typeof o === "object" ? o : null; } catch(e){ return null; } };
  const load = t => {
    const o = unpack(t); if (!o){ toast("That isn't CrewVault data. Copy it again from the old icon."); return; }
    const ks = Object.keys(o).filter(k => MINE(k) && typeof o[k] === "string");
    if (!ks.length){ toast("The copied data is empty."); return; }
    if (keys().some(k => !/^(aix-(theme|festive)|cv-last-ver)$/.test(k)) && !confirm("Replace the data in this icon with the copied data?")) return;
    keys().forEach(k => store.del(k)); ks.forEach(k => store.rawSet(k, o[k])); store.rawSet("aix-mv-new", "1"); store.rawSet("aix-mv-done", "1");
    toast("Data loaded. Restarting…"); setTimeout(() => location.reload(), 700);
  };
  const paste = async () => {
    try { const t = await navigator.clipboard.readText(); if (t && /CREWVAULT1:/.test(t)) return load(t); } catch(e){}
    $("mv-txt").hidden = $("mv-load").hidden = false; $("mv-txt").value = ""; $("mv-txt").focus();
    toast("Paste the copied data into the box, then tap Load data.");
  };
  $("mv-load").addEventListener("click", () => load($("mv-txt").value));

  // One-time card on the home page (iPhone/iPad only).
  if (!ios) return;
  const card = $("mv-card"), t = $("mv-t"), m = $("mv-m"), go = $("mv-go"), x = $("mv-x");
  const show = (title, msg, btn, later) => { t.textContent = title; m.textContent = msg; go.textContent = btn; go.hidden = !btn; x.textContent = later || ""; x.hidden = !later; card.hidden = false; };
  const hide = () => { card.hidden = true; };
  const SITE = location.origin + location.pathname.replace(/[^/]*$/, "");
  const hasData = keys().some(k => !/^(aix-(theme|festive)|cv-last-ver)$/.test(k));
  if (!alone){
    // Safari, opened from the old icon's Update now.
    if (!/[?&]add=1/.test(location.search)) return;
    // The icon added from this page opens with ?restore=1, so only a moved icon offers Restore my data.
    try { $("mf").setAttribute("href", "manifest-move.webmanifest"); } catch(e){}
    show("Add the new icon", "Tap the Share button below, then Add to Home Screen, then Add. Open the new CrewVault icon and tap Restore my data.", "", "OK");
    x.onclick = hide; return;
  }
  // An icon that starts with no data is a new one: it never asks to be replaced.
  if (!hasData && !store.raw("aix-mv-sent")) store.rawSet("aix-mv-new", "1");
  const moved = /[?&](restore|add)=1/.test(location.search); // opened from an icon added through Update now
  if (store.raw("aix-mv-done") === "1"){
    show("All set", "Your data is in the new icon. Now delete the old one: touch and hold the old icon, then Remove App.", "", "OK");
    x.onclick = () => { store.rawSet("aix-mv-done", "2"); hide(); }; return;
  }
  x.hidden = true;
  if (store.raw("aix-mv-new")){
    if (hasData || !moved) return; // a first-time install never sees this
    show("Finish updating", "Bring your rosters, history, scenarios and settings across from the old icon.", "Restore my data");
    go.onclick = paste; return;
  }
  const sent = () => show("Data copied", "Safari is opening: tap Share, then Add to Home Screen. Open the new icon and tap Restore my data, then delete this one.", "Copy again");
  show("Get the new CrewVault icon", "Update now copies all your data, including the crew code and calendar link, and opens Safari to add the new icon.", "Update now");
  if (store.raw("aix-mv-sent")) sent();
  go.onclick = async () => {
    const data = pack();
    try { await navigator.clipboard.writeText(data); }
    catch(e){ toast("Couldn't copy. Tap Update now again."); return; }
    store.rawSet("aix-mv-sent", "1"); sent();
    const before = Date.now();
    location.href = "x-safari-" + SITE + "?add=1";
    setTimeout(() => { if (document.visibilityState === "visible" && Date.now() - before < 4000)
      m.textContent = "Your data is copied. Open Safari, go to " + SITE.replace(/^https?:\/\//, "") + ", tap Share, then Add to Home Screen. Open the new icon and tap Restore my data."; }, 1800);
  };
})();
})();
