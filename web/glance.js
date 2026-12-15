// Home: the next duty and the month's roster (the "Roster" card), from the roster saved on this phone.
// Nothing here is sent anywhere: it reads the same saved roster as the Roster tab.
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const two = n => String(n).padStart(2, "0"), clock = d => `${two(d.getHours())}:${two(d.getMinutes())}`;
const hm = m => { m = Math.round(m); return `${Math.floor(m / 60)}:${two(m % 60)}`; };
const DAY = 864e5, day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayOf = e => day0(e.start || e.date), key = d => +day0(d);
const endOf = e => e.arr || (e.start && e.mins ? new Date(+e.start + e.mins * 6e4) : null);
const isDH = e => /^DH/.test(e.role || "");
const codes = e => String(e.route || "").split(/[–-]/).filter(Boolean);
const gname = e => String(e.name || "").replace(/^Ground \((.*)\)$/, "$1");
const gshort = e => { const n = gname(e) + " " + (e.codes || []).join(" "); return /SIM|FFS|FBS|LOFT|LPC|OPC|LOE/i.test(n) ? "SIM" : "TRG"; };
const offWord = e => /^Standby/.test(e.name) ? "sby" : /^Leave/.test(e.name) ? "leave" : "off";
// Icons in CrewVault's own line style
const I = {
  fly: '<path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0v5l-8 5v2l8-2.5v5.5l-2 1.5V21l3.5-1 3.5 1v-1.5l-2-1.5V13z" fill="currentColor"/>',
  dh: '<path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0v5l-8 5v2l8-2.5v5.5l-2 1.5V21l3.5-1 3.5 1v-1.5l-2-1.5V13z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  trg: '<path d="M12 4 2 9l10 5 10-5-10-5zM6 11.2V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  off: '<path d="M4 11.5 12 5l8 6.5V20h-5v-5h-6v5H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  sby: '<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  leave: '<path d="M12 3v18M5 8c2-3 12-3 14 0H5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
};
const ico = (k, c = "") => `<svg class="gl-ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
// Flights by the local time of the day's first departure: Red-eye 22:00–03:59, Early 04:00–06:59, otherwise Day.
const flyType = f => { const h = f.start.getHours(); return h >= 22 || h < 4 ? "red" : h < 7 ? "early" : "day"; };
const TYPE_NAME = {day: "Day flight", early: "Early flight", red: "Red-eye flight", dh: "Deadhead"};

function load(){ try { return (window.__roster && window.__roster.saved && window.__roster.saved()) || []; } catch(e){ return []; } }

// What one day holds, ready to draw
function dayInfo(list){
  const fl = list.filter(e => e.kind === "flight" && e.start).sort((a, b) => a.start - b.start);
  const gr = list.filter(e => e.kind === "ground"), offs = list.filter(e => e.kind === "off");
  const stay = list.find(e => e.kind === "stay");
  const part = offs.find(e => e.start && e.mins && e.mins < 1440 && offWord(e) === "off");
  const o = {fl, gr, offs, stay, part};
  if (fl.length){
    const live = fl.filter(f => !isDH(f));
    o.k = "fly"; o.t = live.length ? flyType(live[0]) : "dh";
    const ch = [codes(fl[0])[0]]; for (const f of fl){ const c = codes(f); if (c[0] !== ch[ch.length - 1]) ch.push(c[0]); ch.push(c[c.length - 1]); }
    o.chain = ch.filter(Boolean);
    o.plus = fl.some(f => { const a = endOf(f); return a && key(a) > key(f.start); });
  } else if (gr.length){ o.k = "trg"; o.label = gshort(gr[0]); }
  else if (offs.length){ o.k = offWord(offs[0]); }
  return o;
}
const blockOf = e => e.kind === "flight" && e.f && e.f.block ? (e.basis === "fixed" && e.fixed != null ? e.fixed : e.mins || 0) : 0;
// The weekly column adds simulator time (not simulator briefings) to the flying block hours.
const simMins = e => e.mins || (e.start && endOf(e) ? Math.round((endOf(e) - e.start) / 6e4) : 0);
const isSim = e => e.kind === "ground" && !/BRFG|BRIEF/i.test(e.name) && (gshort(e) === "SIM" || !!(e.f && e.f.block));
const weekOf = e => blockOf(e) || (isSim(e) ? simMins(e) : 0);

// One day: the date, an icon for what it is, the station, and a bar under it for a duty day.
// The bar joins the next day when the trip carries on (a layover, or a duty that ends after midnight).
function cellHTML(d, o, stn, joinL, joinR, today){
  const k = o.k || "none";
  let ic = "";
  if (k === "fly") ic = ico(o.t === "dh" ? "dh" : "fly", "t-" + o.t);
  else if (k === "trg" || k === "off" || k === "sby" || k === "leave") ic = ico(k);
  const tone = k === "fly" ? "t-" + o.t : "k-" + k, duty = k === "fly" || k === "trg" || k === "sby";
  const lab = k === "trg" ? o.label : k === "sby" ? "SBY" : k === "leave" ? "LEAVE" : k === "off" ? "OFF" : "";
  return `<button type="button" class="gl-d ${tone}${+d === +today ? " today" : ""}" data-day="${+d}" aria-label="${esc(d.toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long"}))}">` +
    `<b class="gl-n">${d.getDate()}</b><span class="gl-icw">${ic}</span>` +
    (k === "fly" ? `<span class="gl-route">${o.chain.map(esc).join("<wbr>–")}</span>` : `<span class="gl-stn">${esc(stn || "")}</span><span class="gl-lab">${lab}</span>`) +
    `<span class="gl-sp"></span><span class="gl-bar${duty || joinL ? " on" : ""}${joinL ? " jl" : ""}${joinR ? " jr" : ""}"></span></button>`;
}
const lastStnOf = list => { const fl = list.filter(e => e.kind === "flight" && e.start).sort((a, b) => a.start - b.start);
  if (fl.length) return codes(fl[fl.length - 1]).slice(-1)[0]; const g = list.find(e => e.kind === "ground" && e.stn); return g ? g.stn : ""; };
const carries = (o, d) => !!o.stay || [...o.fl, ...o.gr].some(e => { const a = e.rel || endOf(e); return a && key(a) > +d; });

function glance(all, now){
  const today = day0(now), Y = today.getFullYear(), M = today.getMonth();
  const by = new Map(); for (const e of all){ const k = key(dayOf(e)); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
  const first = new Date(Y, M, 1), last = new Date(Y, M + 1, 0);
  const inMonth = e => { const d = dayOf(e); return d >= first && d <= last; };
  const mine = all.filter(inMonth);
  if (!mine.length) return "";
  const days = (f) => new Set(mine.filter(f).map(e => key(dayOf(e)))).size;
  const flyM = mine.reduce((s, e) => s + blockOf(e), 0), totM = mine.reduce((s, e) => s + weekOf(e), 0);
  const chips = [
    ["tot", "Total Hours", hm(totM)],
    ["fly", "Flight Hours", hm(flyM)],
    ["sim", "Sim Hours", hm(totM - flyM)],
    ["off", "OFF", days(e => e.kind === "off" && offWord(e) === "off" && !(e.mins && e.mins < 1440))],
    ["lay", "Layovers", mine.filter(e => e.kind === "stay").length],
    ["sby", "Standby", days(e => e.kind === "off" && offWord(e) === "sby")],
    ["trg", "Training", days(e => e.kind === "ground")]
  ].map(([c, n, v]) => `<span class="gl-chip c-${c}"><i></i>${n} <b>${v}</b></span>`).join("");
  let start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7)); // weeks start on Monday
  // Where the pilot is each day: the first departure, the training station, or where the last day ended
  const fromAll = all.filter(e => e.kind === "flight" && e.start).map(e => codes(e)[0]), cnt = {};
  for (const c of fromAll) cnt[c] = (cnt[c] || 0) + 1;
  let where = (all.base) || Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  { const before = all.filter(e => dayOf(e) < first).sort((a, b) => dayOf(a) - dayOf(b)); for (const e of before){ const x = lastStnOf([e]); if (x) where = x; } }
  let rows = "", prevR = false;
  for (let w = new Date(start); w <= last; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7)){
    let blk = 0;
    for (let i = 0; i < 7; i++){
      const d = new Date(w.getFullYear(), w.getMonth(), w.getDate() + i);
      if (d.getMonth() !== M){ rows += '<span class="gl-d gl-blank"></span>'; prevR = false; continue; }
      const list = by.get(+d) || [], o = dayInfo(list); blk += list.reduce((t, e) => t + weekOf(e), 0);
      const stn = o.k === "fly" ? codes(o.fl[0])[0] : o.k === "trg" ? (o.gr[0].stn || where) : where;
      const jr = carries(o, d) && i < 6 && d < last;
      rows += cellHTML(d, o, stn, prevR && i > 0, jr, today);
      prevR = carries(o, d); const ls = lastStnOf(list); if (ls) where = ls; if (o.stay) where = o.stay.stn;
    }
    rows += `<span class="gl-wk">${blk ? hm(blk) : "–"}</span>`;
  }
  const hd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(x => `<span class="gl-h">${x}</span>`).join("") + '<span class="gl-h wk">Total</span>';
  const leg = [["fly", "t-day", "Day"], ["fly", "t-early", "Early"], ["fly", "t-red", "Red-eye"], ["dh", "t-dh", "Deadhead"], ["off", "c-off", "OFF"], ["trg", "c-trg", "Training"], ["sby", "c-sby", "Standby"]]
    .map(([i, c, n]) => `<span class="gl-lg ${c}">${ico(i)}${n}</span>`).join("") + '<span class="gl-lg"><span class="gl-lgbar"></span>one trip or duty</span>';
  return `<div class="card gl-card"><div class="gl-head"><div class="eyebrow">Roster</div><span class="gl-mon">${esc(first.toLocaleDateString("en-IN", {month: "long", year: "numeric"}))}</span></div>` +
    `<div class="gl-chips">${chips}</div><div class="gl-grid">${hd}${rows}</div><div class="gl-legend">${leg}</div>` +
    `<p class="foot">Each day shows where you start it. A line under days joined together is one trip. Tap a day to see its duty.</p></div>`;
}

const until = ms => { const m = Math.max(0, Math.round(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${mm}m` : `${mm}m`; };
function nextDuty(all, now){
  const duties = all.filter(e => e.start && (e.kind === "flight" || e.kind === "ground" || (e.kind === "off" && offWord(e) === "sby"))).sort((a, b) => a.start - b.start);
  const e = duties.find(x => (x.rel || endOf(x) || x.start) > now);
  if (!e) return "";
  let title, k, sub = "", end = endOf(e);
  if (e.kind === "flight"){
    // The rest of that duty: flights that follow within 10 hours of each other
    const run = [e]; for (const f of duties.slice(duties.indexOf(e) + 1)){ const p = run[run.length - 1]; if (f.kind !== "flight" || f.start - (endOf(p) || p.start) > 10 * 36e5) break; run.push(f); }
    k = isDH(e) ? "dh" : flyType(e); title = `${e.name} ${e.route}`; end = run[run.length - 1].rel || endOf(run[run.length - 1]) || end;
    if (run.length > 1){ const ch = [codes(run[0])[0], ...run.map(f => codes(f).slice(-1)[0])]; sub = `${run.length} sectors · ${ch.join("–")}`; }
    else sub = TYPE_NAME[k];
  } else if (e.kind === "ground"){ k = "trg"; title = `${gname(e).replace(/_/g, " ")}${e.stn ? " " + e.stn : ""}`; sub = gshort(e) === "SIM" ? "Simulator" : "Training"; }
  else { k = "sby"; title = "Standby"; }
  const icn = k === "trg" ? ico("trg") : k === "sby" ? ico("sby") : ico(k === "dh" ? "dh" : "fly");
  const rs = e.rep || e.start, on = rs <= now;
  const when = on ? `<b>On duty now</b>` : `${e.rep ? "Report" : "Starts"} <b>${esc(rs.toLocaleDateString("en-IN", {weekday: "short", day: "numeric", month: "short"}))} · ${clock(rs)}</b> · in <b>${until(rs - now)}</b>`;
  return `<div class="card nd-card"><div class="eyebrow">Next duty</div><div class="nd-row"><span class="nd-tile k-${k === "trg" || k === "sby" ? k : "fly"} t-${k}">${icn}</span><div class="nd-main"><b class="nd-title">${esc(title)}</b>` +
    `${sub ? `<small>${esc(sub)}</small>` : ""}</div></div><p class="nd-when">${when}</p>${end ? `<p class="nd-until">until ${clock(end)}${key(end) > key(e.start) ? " next day" : ""}</p>` : ""}</div>`;
}

function draw(){
  const box = $("h-glance"); if (!box) return;
  const all = load(), now = new Date();
  if (!all.length){ box.innerHTML = `<div class="card nd-card nd-empty"><div class="eyebrow">Next duty</div><p>Import your roster to see your next duty and your month at a glance here.</p><button type="button" class="btn-tinted" data-open-import>Import roster</button></div>`; return; }
  box.innerHTML = (nextDuty(all, now) || `<div class="card nd-card"><div class="eyebrow">Next duty</div><p class="nd-when">No more duties in the roster saved on this phone. Import the next month to see what's coming.</p></div>`) + glance(all, now);
}
// ---------- A day's duty, in a small card: Report, each flight, Release ----------
// Report and Release come from the roster when it lists them; otherwise they're estimated (1 hour before the
// first departure, 15 minutes after the last landing) and marked as estimated.
const REP_MIN = 60, REL_MIN = 15;
const dt = d => `${d.getDate()} ${d.toLocaleDateString("en-IN", {month: "short"})} ${clock(d)}`;
const dur = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return mm ? `${h}h ${mm}m` : `${h}h`; };
let dayItems = [];
function dutyBlocks(list){
  const items = list.filter(e => e.kind !== "hotel").sort((a, b) => (a.start || a.date) - (b.start || b.date)), out = [];
  for (const e of items){
    const p = out[out.length - 1];
    if (e.kind === "flight" && p && p.kind === "flight"){ const lf = p.fl[p.fl.length - 1]; if (e.start - (endOf(lf) || lf.start) < 10 * 36e5){ p.fl.push(e); continue; } }
    out.push(e.kind === "flight" ? {kind: "flight", fl: [e]} : {kind: e.kind, e});
  }
  return out;
}
const row = (cls, icon, inner, idx) => `<${idx != null ? `button type="button" data-gi="${idx}"` : "div"} class="dd-row ${cls}"><span class="dd-ic">${icon}</span><span class="dd-bar"></span><span class="dd-main">${inner}</span>${idx != null ? '<span class="chev" aria-hidden="true"></span>' : ""}</${idx != null ? "button" : "div"}>`;
const two2 = (l1, v1, l2, v2, right) => `<span class="dd-col"><small>${l1}</small><b>${v1}</b></span>${right ? `<span class="dd-arrow" aria-hidden="true">→</span><span class="dd-col r"><small>${l2}</small><b>${v2}</b></span>` : ""}`;
const RIN = '<path d="M10 7l5 5-5 5M15 12H3M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
const ROUT = '<path d="M16 7l5 5-5 5M21 12H9M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
const svgI = p => `<svg class="gl-ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
function blockHTML(b){
  if (b.kind === "flight"){
    const f0 = b.fl[0], fl = b.fl[b.fl.length - 1], last = endOf(fl) || fl.start;
    const rep = f0.rep || new Date(+f0.start - REP_MIN * 6e4), rel = fl.rel || new Date(+last + REL_MIN * 6e4), est = !f0.rep || !fl.rel;
    let h = `<div class="dd-head">${dt(rep)} – ${dt(rel)} <small>(${dur((rel - rep) / 6e4)})</small></div>`;
    h += row("r-rep", svgI(RIN), `<b class="dd-t">Report${f0.rep ? "" : " <small>estimated</small>"}</b><span class="dd-two">${two2("Location", esc(codes(f0)[0] || ""), "Start", clock(rep), true).replace("Start</small><b>", "Start</small><b>")}</span>`.replace('<span class="dd-arrow" aria-hidden="true">→</span>', '<span class="dd-gap"></span>'));
    for (const f of b.fl){ const c = codes(f), a = endOf(f), t = isDH(f) ? "dh" : flyType(f);
      h += row("r-fly t-" + t, ico(t === "dh" ? "dh" : "fly"), `<b class="dd-t">${esc(f.name)}${isDH(f) ? " <small>deadhead</small>" : ""}</b><span class="dd-two">${two2("Departs", `${esc(c[0] || "")} ${clock(f.start)}`, "Arrives", `${esc(c[c.length - 1] || "")} ${a ? clock(a) : ""}${a && key(a) > key(f.start) ? " <sup>+1</sup>" : ""}`, true)}</span>`, dayItems.push(f) - 1); }
    h += row("r-rel", svgI(ROUT), `<b class="dd-t">Release${fl.rel ? "" : " <small>estimated</small>"}</b><span class="dd-two">${two2("Location", esc(codes(fl).slice(-1)[0] || ""), "End", clock(rel), true).replace('<span class="dd-arrow" aria-hidden="true">→</span>', '<span class="dd-gap"></span>')}</span>`);
    return `<div class="dd-card">${h}</div>${est ? "" : ""}`;
  }
  const e = b.e, st = e.start, en = endOf(e);
  if (b.kind === "ground"){
    const rep = e.rep || st, rel = e.rel || en;
    return `<div class="dd-card">${rep && rel ? `<div class="dd-head">${dt(rep)} – ${dt(rel)} <small>(${dur((rel - rep) / 6e4)})</small></div>` : ""}` +
      row("r-trg", ico("trg"), `<b class="dd-t">${esc(gname(e).replace(/_/g, " "))}</b><span class="dd-two">${two2("Location", esc(e.stn || "–"), "Time", st && en ? `${clock(st)} – ${clock(en)}` : "", true).replace('<span class="dd-arrow" aria-hidden="true">→</span>', '<span class="dd-gap"></span>')}</span>${(e.codes || []).length ? `<small class="dd-sub">${esc(e.codes.join(", "))}</small>` : ""}`) + "</div>";
  }
  if (b.kind === "stay") return `<div class="dd-card">${row("r-lay", ico("bed"), `<b class="dd-t">${e.intl ? "International layover" : "Layover"} ${esc(e.stn)}</b><small class="dd-sub">${e.dep ? `Until ${esc(dt(e.dep))}` : ""}${e.mins ? ` · ${dur(e.mins)}` : ""}</small>`)}</div>`;
  if (b.kind === "off"){ const w = offWord(e), part = st && e.mins && e.mins < 1440;
    return `<div class="dd-card">${row("r-" + w, ico(w), `<b class="dd-t">${esc(e.name)}</b>${part ? `<small class="dd-sub">${clock(st)} – ${clock(en)}</small>` : ""}`)}</div>`; }
  return "";
}
function openDay(d){
  const all = load(), list = all.filter(e => key(dayOf(e)) === +d);
  dayItems = [];
  let dlg = $("gl-dlg");
  if (!dlg){ dlg = document.createElement("dialog"); dlg.id = "gl-dlg"; dlg.className = "gl-dlg";
    dlg.innerHTML = '<div class="gl-dlg-h"><h2 id="gl-dlg-t"></h2><button type="button" class="pill" id="gl-dlg-x">Done</button></div><div id="gl-dlg-b"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("click", e => { if (e.target === dlg || e.target.id === "gl-dlg-x") dlg.close();
      const b = e.target.closest("[data-gi]"); if (b && window.__roster && window.__roster.flightDetail) window.__roster.flightDetail(dayItems[+b.dataset.gi]); }); }
  $("gl-dlg-t").textContent = d.toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long"});
  const html = dutyBlocks(list).map(blockHTML).join("");
  $("gl-dlg-b").innerHTML = html || '<p class="foot dd-none">Nothing on the roster for this day.</p>';
  if (/estimated/.test(html)) $("gl-dlg-b").insertAdjacentHTML("beforeend", '<p class="foot dd-note">Estimated: your roster file didn\'t list this Report or Release, so it\'s shown 1 hour before the first departure and 15 minutes after the last landing.</p>');
  if (dayItems.length) $("gl-dlg-b").insertAdjacentHTML("beforeend", '<p class="foot dd-note">Tap a flight for its aircraft, registration and crew.</p>');
  dlg.showModal();
}
document.addEventListener("click", e => { const b = e.target.closest(".gl-d"); if (!b || !b.closest("#h-glance")) return; openDay(new Date(+b.dataset.day)); });
const onHome = () => !location.hash || location.hash === "#home";
addEventListener("hashchange", () => { if (onHome()) draw(); });
addEventListener("storage", draw);
document.addEventListener("visibilitychange", () => { if (!document.hidden && onHome()) draw(); });
setInterval(() => { if (!document.hidden && onHome()) draw(); }, 60000); // the countdown keeps up
window.__glance = {draw};
draw();
})();
