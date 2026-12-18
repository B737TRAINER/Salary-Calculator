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
// Flights (not deadhead) and simulator sessions by start time: red-eye 22:00–03:59, early 04:00–06:59.
// A day takes red-eye colours over any other, then early, then its own.
const timed = e => !!e.start && ((e.kind === "flight" && !isDH(e)) || isSim(e));
const redEye = e => timed(e) && flyType(e) === "red", early = e => timed(e) && flyType(e) === "early";
// Simulator sessions take the duty colours like a flight (Day, Early, Red-eye): instructors and examiners fly mostly sims.
// Other training (classroom, ground school) keeps the Training colour.
const simDay = e => timed(e) && isSim(e);
const dutyT = e => redEye(e) ? "red" : early(e) ? "early" : simDay(e) ? "day" : "";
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
    const all2 = [...live, ...gr]; o.k = "fly"; o.t = all2.some(redEye) ? "red" : all2.some(early) ? "early" : live.length ? flyType(live[0]) : "dh";
    const ch = [codes(fl[0])[0]]; for (const f of fl){ const c = codes(f); if (c[0] !== ch[ch.length - 1]) ch.push(c[0]); ch.push(c[c.length - 1]); }
    o.chain = ch.filter(Boolean);
    o.plus = fl.some(f => { const a = endOf(f); return a && key(a) > key(f.start); });
  } else if (gr.length){ o.k = "trg"; o.label = gshort(gr[0]); o.tt = gr.some(redEye) ? "red" : gr.some(early) ? "early" : gr.some(simDay) ? "day" : ""; }
  else if (offs.length){ o.k = offWord(offs[0]); }
  return o;
}
const blockOf = e => e.kind === "flight" && e.f && e.f.block ? (e.basis === "fixed" && e.fixed != null ? e.fixed : e.mins || 0) : 0;
// The weekly column adds simulator time (not simulator briefings) to the flying block hours.
const simMins = e => e.mins || (e.start && endOf(e) ? Math.round((endOf(e) - e.start) / 6e4) : 0);
const isSim = e => e.kind === "ground" && !/BRFG|BRIEF/i.test(e.name) && (gshort(e) === "SIM" || !!(e.f && e.f.block));
const weekOf = e => blockOf(e) || (isSim(e) ? simMins(e) : 0);

// One day, in the style of a calendar month: the date, a capsule for the duty and where the day starts.
// The capsule runs on into the next day when the trip carries on (a layover, or a duty that ends after midnight).
const TONE = o => o.k === "fly" ? "t-" + o.t : o.k === "trg" ? (o.tt ? "t-" + o.tt : "k-trg") : o.k ? "k-" + o.k : "";
function pillText(o, stn, base){
  if (o.k === "fly"){ const away = o.chain.filter(c => c !== stn && c !== base); return away.length ? away[away.length - 1] : o.chain[o.chain.length - 1] || ""; } // where the day takes you
  return o.k === "trg" ? o.label : o.k === "sby" ? "SBY" : o.k === "leave" ? (((o.offs[0] || {}).name || "").match(/\(([A-Z]{1,3})\)/) || [, "PL"])[1] : o.k === "off" ? "Off" : "";
}
// Tile labels in capitals; a word too long for a tile is shortened (FLIGHT → FLT).
const SHORT = {FLIGHT: "FLT", LEAVE: "PL", STANDBY: "SBY", TRAINING: "TRG", RESERVE: "RES", OFFICE: "OFC"};
const short = t => { t = String(t || "").toUpperCase(); return t.length <= 4 ? t : SHORT[t] || t.slice(0, 3); };
function cellHTML(d, o, stn, joinL, joinR, today, tail, base){
  const tone = TONE(o) || (joinL ? tail : ""), txt = short(pillText(o, stn, base));
  const cls = o.k ? tone : tone ? tone + " tail" : "none";
  return `<button type="button" class="gl-d ${cls}${+d === +today ? " today" : ""}" data-day="${+d}" aria-label="${esc(d.toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long"}) + (txt ? ", " + txt : ""))}">` +
    `<b class="gl-n">${d.getDate()}</b><small class="gl-lab">${esc(txt)}</small></button>`;
}
const lastStnOf = list => { const fl = list.filter(e => e.kind === "flight" && e.start).sort((a, b) => a.start - b.start);
  if (fl.length) return codes(fl[fl.length - 1]).slice(-1)[0]; const g = list.find(e => e.kind === "ground" && e.stn); return g ? g.stn : ""; };
const carries = (o, d) => !!o.stay || [...o.fl, ...o.gr].some(e => { const a = e.rel || endOf(e); return a && key(a) > +d; });

function glance(all, now, mon){
  const today = day0(now), ref = mon || today, Y = ref.getFullYear(), M = ref.getMonth();
  const by = new Map(); for (const e of all){ const k = key(dayOf(e)); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
  const first = new Date(Y, M, 1), last = new Date(Y, M + 1, 0);
  const inMonth = e => { const d = dayOf(e); return d >= first && d <= last; };
  const mine = all.filter(inMonth);
  if (!mine.length) return "";
  const days = (f) => new Set(mine.filter(f).map(e => key(dayOf(e)))).size;
  const flyM = mine.reduce((s, e) => s + blockOf(e), 0), totM = mine.reduce((s, e) => s + weekOf(e), 0);
  const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;
  const offN = days(e => e.kind === "off" && offWord(e) === "off" && !(e.mins && e.mins < 1440));
  const stats = [["tot", "Total", hm(totM)], ["fly", "Flight", hm(flyM)], ["sim", "Sim", hm(totM - flyM)], ["off", "Off", offN]]
    .map(([c, l, v]) => `<div class="gl-st s-${c}"><small>${l}</small><b>${v}</b></div>`).join("");
  const counts = [
    n(mine.filter(e => e.kind === "stay").length, "layover", "layovers"), n(days(e => e.kind === "off" && offWord(e) === "sby"), "standby", "standby"),
    n(days(e => e.kind === "ground"), "training", "training")].join('<i aria-hidden="true">·</i>');
  let start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7)); // weeks start on Monday
  // Where the pilot is each day: the first departure, the training station, or where the last day ended
  const fromAll = all.filter(e => e.kind === "flight" && e.start).map(e => codes(e)[0]), cnt = {};
  for (const c of fromAll) cnt[c] = (cnt[c] || 0) + 1;
  const home = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  let where = (all.base) || Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  { const before = all.filter(e => dayOf(e) < first).sort((a, b) => dayOf(a) - dayOf(b)); for (const e of before){ const x = lastStnOf([e]); if (x) where = x; } }
  let rows = "", prevR = false, prevTone = "";
  for (let w = new Date(start); w <= last; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7)){
    let blk = 0;
    for (let i = 0; i < 7; i++){
      const d = new Date(w.getFullYear(), w.getMonth(), w.getDate() + i);
      if (d.getMonth() !== M){ rows += '<span class="gl-d gl-blank"></span>'; prevR = false; prevTone = ""; continue; }
      const list = by.get(+d) || [], o = dayInfo(list); blk += list.reduce((t, e) => t + weekOf(e), 0);
      const stn = o.k === "fly" ? codes(o.fl[0])[0] : o.k === "trg" ? (o.gr[0].stn || where) : where;
      const jr = carries(o, d) && i < 6 && d < last;
      const jl = prevR && i > 0;
      rows += cellHTML(d, o, stn, jl, jr && (!!o.k || jl), today, prevTone, all.base || home);
      prevTone = TONE(o) || (jl ? prevTone : ""); prevR = carries(o, d); const ls = lastStnOf(list); if (ls) where = ls; if (o.stay) where = o.stay.stn;
    }
    rows += `<span class="gl-wk">${blk ? hm(blk) : ""}</span>`;
  }
  const hd = ["M", "T", "W", "T", "F", "S", "S"].map(x => `<span class="gl-h">${x}</span>`).join("") + '<span class="gl-h wk">Hrs</span>';
  const leg = [["t-day", "Day"], ["t-early", "Early"], ["t-red", "Red-eye"], ["t-dh", "Deadhead"], ["k-trg", "Training"], ["k-sby", "Standby"], ["k-off", "Off"]]
    .map(([c, l]) => `<span class="gl-lg"><i class="${c}"></i>${l}</span>`).join("");
  return `<div class="card gl-card"><div class="gl-head"><div class="eyebrow">Roster</div><h3 class="gl-mon">${esc(first.toLocaleDateString("en-IN", {month: "long"}))} <span>${Y}</span></h3></div>` +
    `<div class="gl-stats">${stats}</div><p class="gl-counts">${counts}</p>` +
    `<div class="gl-grid">${hd}${rows}</div><div class="gl-legend">${leg}</div>` +
    `<p class="foot">Tap a day to see its duty. A faded day carries on the duty from the day before. Hrs is the week's flight and sim time.</p></div>`;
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
  } else if (e.kind === "ground"){ k = dutyT(e) || "trg"; title = `${gname(e).replace(/_/g, " ")}${e.stn ? " " + e.stn : ""}`; sub = (gshort(e) === "SIM" ? "Simulator" : "Training") + (k === "red" ? " · Red-eye" : k === "early" ? " · Early" : ""); }
  else { k = "sby"; title = "Standby"; }
  const icn = e.kind === "ground" ? ico("trg") : k === "sby" ? ico("sby") : ico(k === "dh" ? "dh" : "fly");
  const rs = e.rep || e.start, on = rs <= now;
  const when = on ? `<b>On duty now</b>` : `${e.rep ? "Report" : "Starts"} <b>${esc(rs.toLocaleDateString("en-IN", {weekday: "short", day: "numeric", month: "short"}))} · ${clock(rs)}</b> · in <b>${until(rs - now)}</b>`;
  return `<div class="card nd-card"><div class="eyebrow">Next duty</div><div class="nd-row"><span class="nd-tile k-${k === "trg" || k === "sby" ? k : "fly"} t-${k}">${icn}</span><div class="nd-main"><b class="nd-title">${esc(title)}</b>` +
    `${sub ? `<small>${esc(sub)}</small>` : ""}</div></div><p class="nd-when">${when}</p>${end ? `<p class="nd-until">until ${clock(end)}${key(end) > key(e.start) ? " next day" : ""}</p>` : ""}</div>`;
}

function draw(){
  const box = $("h-glance"); if (!box) return;
  const all = load(), now = new Date();
  if (!all.length){ box.innerHTML = `<div class="card nd-card nd-empty"><div class="eyebrow">Next duty</div><p>Import your roster to see your next duty and your month at a glance here.</p><button type="button" class="btn-tinted" data-open-import>Import Roster</button></div>`; return; }
  box.innerHTML = (nextDuty(all, now) || `<div class="card nd-card"><div class="eyebrow">Next duty</div><p class="nd-when">No more duties in the roster saved on this phone. Import the next month to see what's coming.</p></div>`) + glance(all, now);
}
// ---------- A day's duty, in a small card: Report, each flight, Release ----------
// Report and Release come from the roster when it lists them; otherwise they're estimated (1 hour before the
// first departure, 15 minutes after the last landing) and marked as estimated.
const REP_MIN = 60, REL_MIN = 15;
const dt = d => `${d.getDate()} ${d.toLocaleDateString("en-IN", {month: "short"})} ${clock(d)}`;
const dur = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return !h ? `${mm}m` : mm ? `${h}h ${mm}m` : `${h}h`; };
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
// The day's card, drawn like an iOS inset list: a summary of the duty on top, then each flight as a row.
const RIN = "", ROUT = "";
const svgI = p => `<svg class="gl-ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const tile = (tone, icon) => `<span class="dv-tile ${tone}">${icon}</span>`;
const plus1 = (a, b) => a && b && key(a) > key(b) ? '<sup>+1</sup>' : "";
// Summary on top: start → end in large figures, what it is and how long, and Report / Release under them.
function sumHTML(label, from, to, sub1, sub2, est){
  return `<div class="dv-sum"><div class="dv-cap"><span>${label}</span><span>${dur((to - from) / 6e4)}</span></div>` +
    `<div class="dv-big"><b>${clock(from)}</b><i aria-hidden="true"></i><b>${clock(to)}${plus1(to, from)}</b></div>` +
    `<div class="dv-ends"><span>${sub1}</span><span>${sub2}</span></div>${est ? '<p class="dv-est">Report and Release estimated</p>' : ""}</div>`;
}
function blockHTML(b, ctx){
  if (b.kind === "flight"){ // each flight as a pass: large airport codes, the plane between them, times under
    const f0 = b.fl[0], fl = b.fl[b.fl.length - 1], last = endOf(fl) || fl.start;
    const rep = f0.rep || new Date(+f0.start - REP_MIN * 6e4), rel = fl.rel || new Date(+last + REL_MIN * 6e4), est = !f0.rep || !fl.rel;
    let h = `<div class="pc-top"><span><small>Report${est ? "*" : ""}</small><b>${clock(rep)}</b><small>${esc(codes(f0)[0] || "")}</small></span><span class="c"><small>Duty</small><b>${dur((rel - rep) / 6e4)}</b></span><span class="r"><small>Release${est ? "*" : ""}</small><b>${clock(rel)}${plus1(rel, rep)}</b><small>${esc(codes(fl).slice(-1)[0] || "")}</small></span></div>`;
    b.fl.forEach((f, i) => { const c = codes(f), a = endOf(f), t = isDH(f) ? "dh" : flyType(f);
      if (i){ const p = b.fl[i - 1], g = (f.start - (endOf(p) || p.start)) / 6e4; if (g > 0) h += `<p class="pass-gap">${dur(g)} at ${esc(c[0] || "")}</p>`; }
      const tag = t === "dh" ? " · Deadhead" : t === "red" ? " · Red-eye" : t === "early" ? " · Early" : "";
      h += `<button type="button" class="pass t-${t}" data-gi="${dayItems.push(f) - 1}"><span class="ps-h"><span>${esc(f.name)}${tag}</span><span>${esc([f.ac, f.reg].filter(Boolean).join(" · "))}</span></span>` +
        `<span class="ps-m"><span><b>${esc(c[0] || "")}</b><small>${clock(f.start)}</small></span><span class="ps-mid">${ico(t === "dh" ? "dh" : "fly")}${a ? dur((a - f.start) / 6e4) : ""}</span>` +
        `<span><b>${esc(c[c.length - 1] || "")}</b><small>${a ? clock(a) : ""}${plus1(a, f.start)}</small><i class="chev ps-go" aria-hidden="true"></i></span></span></button>`; });
    return `<section class="dv-card pc">${h}${est ? '<i class="dv-est" hidden></i>' : ""}</section>`;
  }
  const e = b.e, st = e.start, en = endOf(e);
  if (b.kind === "ground"){
    const rep = e.rep || st, rel = e.rel || en, t = dutyT(e), sim = gshort(e) === "SIM";
    const title = gname(e).replace(/_/g, " ");
    return `<section class="dv-card">${rep && rel ? sumHTML(sim ? "Simulator" : "Training", rep, rel, e.rep ? `Report · ${esc(e.stn || "")}` : esc(e.stn || ""), e.rel ? `Release · ${esc(e.stn || "")}` : "", false) : ""}` +
      `<div class="dv-list"><button type="button" class="dv-row" data-gi="${dayItems.push(e) - 1}">${tile(t ? "t-" + t : "k-trg", ico("trg"))}<span class="dv-main"><b>${esc(title)}${t === "red" ? " <em>Red-eye</em>" : t === "early" ? " <em>Early</em>" : ""}</b><small>${esc(e.stn || "")}${st && en ? " · " + dur((en - st) / 6e4) : ""}${(e.codes || []).length ? " · " + esc(e.codes.join(", ")) : ""}</small></span>` +
      `${st && en ? `<span class="dv-time">${clock(st)}<small>${clock(en)}${plus1(en, st)}</small></span>` : ""}<span class="chev" aria-hidden="true"></span></button></div></section>`;
  }
  if (b.kind === "stay") return `<section class="dv-card"><div class="dv-list"><button type="button" class="dv-row" data-gi="${dayItems.push(e) - 1}">${tile("k-lay", ico("bed"))}<span class="dv-main"><b>${e.intl ? "International layover" : "Layover"} · ${esc(e.stn)}</b><small>${e.dep ? `Until ${esc(dt(e.dep))}` : ""}${e.mins ? ` · ${dur(e.mins)}` : ""}</small></span><span class="chev" aria-hidden="true"></span></button></div></section>`;
  if (b.kind === "off"){ const w = offWord(e), name = w === "sby" ? "Standby" : w === "leave" ? "Leave" : "Day off";
    const code = (e.name.match(/\(([^)]+)\)/) || [])[1] || "";
    // a stretch of off that began on an earlier day or ends on a later one: say when it starts or ends
    const src = (ctx || []).find(o => o.kind === "off" && o.name === e.name && o.start && o.mins > 0 && +o.start <= +ctx.d + 864e5 && +o.start + o.mins * 6e4 > +ctx.d) || (st && e.mins ? e : null);
    let when = "";
    if (src){ const s0 = src.start, e0 = new Date(+s0 + src.mins * 6e4), d0 = +ctx.d, d1 = d0 + 864e5;
      const sIn = +s0 > d0 && +s0 < d1, eIn = +e0 > d0 && +e0 < d1;
      when = sIn && eIn ? `${clock(s0)} – ${clock(e0)}` : sIn ? `From ${clock(s0)}` : eIn ? `Until ${clock(e0)}` : "All day"; }
    return `<section class="dv-card"><div class="dv-list"><button type="button" class="dv-row" data-gi="${dayItems.push(src || e) - 1}">${tile("k-" + w, ico(w))}<span class="dv-main"><b>${name}</b><small>${[when, code && code !== "W-OFF" ? code : ""].filter(Boolean).join(" · ") || "All day"}</small></span><span class="chev" aria-hidden="true"></span></button></div></section>`; }
  return "";
}
function openDay(d){
  const all = load(), list = all.filter(e => key(dayOf(e)) === +d), ctx = Object.assign(all.filter(e => e.kind === "off"), {d});
  dayItems = [];
  let dlg = $("gl-dlg");
  if (!dlg){ dlg = document.createElement("dialog"); dlg.id = "gl-dlg"; dlg.className = "gl-dlg";
    dlg.innerHTML = '<div class="gl-dlg-h"><div><small id="gl-dlg-w"></small><h2 id="gl-dlg-t"></h2></div><button type="button" class="pill" id="gl-dlg-x">Done</button></div><div id="gl-dlg-b"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("click", e => { if (e.target === dlg || e.target.id === "gl-dlg-x") dlg.close();
      const b = e.target.closest("[data-gi]"); if (b && window.__roster && window.__roster.flightDetail) window.__roster.flightDetail(dayItems[+b.dataset.gi]); }); }
  $("gl-dlg-w").textContent = d.toLocaleDateString("en-IN", {weekday: "long"});
  $("gl-dlg-t").textContent = d.toLocaleDateString("en-IN", {day: "numeric", month: "long"});
  const html = dutyBlocks(list).map(b => blockHTML(b, ctx)).join("");
  $("gl-dlg-b").innerHTML = html || '<p class="foot dd-none">Nothing on the roster for this day.</p>';
  if (/dv-est/.test(html)) $("gl-dlg-b").insertAdjacentHTML("beforeend", '<p class="foot dd-note">* Estimated: your roster file didn\'t list this Report or Release, so they\'re shown 1 hour before the first departure and 15 minutes after the last landing.</p>');
  if (dayItems.length) $("gl-dlg-b").insertAdjacentHTML("beforeend", '<p class="foot dd-note">Tap a duty for its details: aircraft, registration and crew for flights.</p>');
  dlg.showModal();
}
document.addEventListener("click", e => { const b = e.target.closest(".gl-d"); if (!b || !b.closest("#h-glance, #cv2-rcal")) return; openDay(new Date(+b.dataset.day)); });
const onHome = () => !location.hash || location.hash === "#home";
addEventListener("hashchange", () => { if (onHome()) draw(); });
addEventListener("storage", draw);
document.addEventListener("visibilitychange", () => { if (!document.hidden && onHome()) draw(); });
setInterval(() => { if (!document.hidden && onHome()) draw(); }, 60000); // the countdown keeps up
window.__glance = {draw, cal: mon => glance(load(), new Date(), mon), week: weekOf, dayOf};
draw();
})();
