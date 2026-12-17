// CrewVault — FDTL: flight and duty time limits for flight crew (DGCA CAR Section 7, Series J, Part III),
// checked against the roster saved on this phone. Operator-specific rules are left out.
// Cumulative flight time also counts logbook sectors the roster doesn't have. Positioning (DH) sectors are not flight time.
// A guide only: the operator's own FDTL records are what count.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const HIST_KEY = "srcdr-hist", H = 36e5, MIN = 6e4;
const LIMITS = [[7, 35, 60], [14, 65, 100], [28, 100, 190], [90, 300, 600], [365, 1000, 1800]]; // days, flight time h, duty period h
// Two-pilot operation: landings -> [max flight time h, max FDP minutes]
const TABLE = {1: [10, 780], 2: [9, 780], 3: [8, 750], 4: [8, 720], 5: [8, 690], 6: [8, 660]};
const NIGHT = {ft: 8, fdp: 600, land: 2}; // a duty encroaching night duty
// Report and post-flight times: Air India Express (15 min post-flight) and Air India (30 min) are built in; other
// airlines start at 60 minutes report and duty ending on blocks.
// Every pilot can change them; changes are saved on this phone for the airline chosen.
const BIG7 = new Set(["BOM", "DEL", "MAA", "HYD", "BLR", "CCU", "NMI"]);
const TKEY = "cv-fdtl-times";
const airline = () => { try { return localStorage.getItem("aix-airline") || "aix"; } catch(e){ return "aix"; } };
// Report and post-duty times by airline, in minutes. "ok" marks times the airline is known to use; the rest are
// starting values for the pilot to check against their company manual and change here.
const AIRLINES = [["aix", "Air India Express"], ["ai", "Air India"], ["akasa", "Akasa Air"], ["indigo", "IndiGo"], ["other", "Other airlines"]];
const TABLE_T = {
  aix:    {dom: 60, intl: 60, big: 75,   post: 15, postIntl: 30, simRep: 60, simPost: 30, sby: 100, ok: true},
  ai:     {dom: 60, intl: 60, big: null, post: 30, postIntl: 30, simRep: 60, simPost: 30, sby: 100, ok: false},
  akasa:  {dom: 60, intl: 60, big: null, post: 0,  postIntl: 0,  simRep: 60, simPost: 30, sby: 100, ok: false},
  indigo: {dom: 60, intl: 60, big: null, post: 0,  postIntl: 0,  simRep: 60, simPost: 30, sby: 100, ok: false},
  other:  {dom: 60, intl: 60, big: null, post: 0,  postIntl: 0,  simRep: 60, simPost: 30, sby: 100, ok: false}
};
const DEF = a => Object.assign({}, TABLE_T[a] || TABLE_T.other);
const KEYS = ["dom", "intl", "big", "post", "postIntl", "simRep", "simPost", "sby"];
const tkey = () => TKEY + ":" + airline();
function saved(a){ try { return JSON.parse(localStorage.getItem(a ? TKEY + ":" + a : tkey()) || "{}") || {}; } catch(e){ return {}; } }
function times(a){
  a = a || airline(); const d = DEF(a), t = saved(a);
  const n = (v, x) => v !== "" && v != null && Number.isFinite(+v) ? Math.max(0, Math.min(240, Math.round(+v))) : x;
  return {dom: n(t.dom, d.dom), intl: n(t.intl, d.intl), big: d.big == null ? null : n(t.big, d.big), post: n(t.post, d.post),
    postIntl: n(t.postIntl, d.postIntl), simRep: n(t.simRep, d.simRep), simPost: n(t.simPost, d.simPost), sby: Math.min(100, n(t.sby, d.sby)),
    aix: a === "aix", ai: a === "ai", set: Object.keys(t).length > 0, def: d, a};
}
const timesText = () => { const T = times();
  return `report ${T.dom} min before departure (international ${T.intl} min${T.big != null ? `, ${T.big} min from BOM, DEL, MAA, HYD, BLR, CCU, NMI` : ""}); duty ends ${T.post ? T.post + " min after on blocks" : "on blocks"}${T.postIntl !== T.post ? ` (international ${T.postIntl} min)` : ""}; simulator: report ${T.simRep} min before, duty ends ${T.simPost} min after`; };
const pad = n => String(n).padStart(2, "0");
const hm = m => { const s = m < 0 ? "-" : ""; m = Math.abs(Math.round(m)); return `${s}${Math.floor(m / 60)}:${pad(m % 60)}`; };
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const day = d => d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
const dd = d => d.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"});
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

// ---- Flight time, with logbook sectors the roster doesn't already have (same route within three hours) ----
const items = () => {
  let a = []; try { a = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  const lb = window.CVLog ? window.CVLog.flights() : [];
  const dup = l => a.some(e => e.kind === "flight" && e.route === l.route && Math.abs(new Date(e.start || e.date) - new Date(l.start)) < 3 * H);
  // On dates a logbook covers, the logbook is the record: roster flights there count only if the logbook has them too.
  const utcDay = e => { try { return new Date(e.start || e.date).toISOString().slice(0, 10); } catch(x){ return ""; } };
  const inLog = e => window.CVLog && e.kind === "flight" && window.CVLog.covered(utcDay(e));
  const logHas = e => lb.some(l => l.route === e.route && Math.abs(new Date(e.start || e.date) - new Date(l.start)) < 3 * H);
  return a.filter(e => !inLog(e) || logHas(e)).concat(lb.filter(l => !dup(l)));
};
const when = e => new Date(e.start || e.date);
const counts = e => e.kind === "flight" && !/^DH/i.test(e.role || "") && (e.mins || 0) > 0;

// ---- Duties from the saved roster ----
const isDH = e => /^DH/i.test(e.role || "");
const endOf = e => e.arr ? new Date(e.arr) : new Date(+new Date(e.start) + (e.mins || 0) * MIN);
const intlFlight = e => { const R = window.__roster; if (!R || !R.isIndia) return false; return String(e.route || "").split("–").some(c => c && !R.isIndia(c)); };
const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(+a1, +b1) - Math.max(+a0, +b0));
// Minutes of [s, e] inside the clock window from h0 to h1 (local), on every day it crosses.
function inWindow(s, e, h0, h1){
  let t = 0; const d = new Date(s); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 1);
  for (; d < e; d.setDate(d.getDate() + 1)){ const a = new Date(d), b = new Date(d); a.setHours(h0, 0, 0, 0); b.setHours(h1, 0, 0, 0); t += overlap(s, e, a, b); }
  return t / MIN;
}
// A local night: 8 hours between 22:00 and 08:00 local time.
function localNights(a, b){
  let n = 0; const d = new Date(a); d.setHours(22, 0, 0, 0); d.setDate(d.getDate() - 1);
  for (; d < b; d.setDate(d.getDate() + 1)) if (overlap(a, b, d, +d + 10 * H) >= 8 * H) n++;
  return n;
}
// Sectors and simulator sessions less than 4 hours apart are one duty. Report: the roster's report time, or the
// airline's report time before the first departure (times()). The FDP ends on blocks of the last sector; the duty ends
// at the roster's release time, or the post-flight time after on blocks.
function duties(all){
  const a = all.filter(e => (e.kind === "flight" || e.kind === "ground") && e.start).map(e => Object.assign({}, e, {start: new Date(e.start)})).sort((x, y) => x.start - y.start), out = [];
  for (const e of a){
    const last = out[out.length - 1];
    // A new duty: 4 hours or more after the last one ended, or the roster gives this sector its own report time
    const ownRep = e.rep && new Date(e.rep) > last?.lastEnd;
    if (last && e.start - last.lastEnd < 4 * H && !ownRep){ last.items.push(e); last.lastEnd = Math.max(last.lastEnd, +endOf(e)); continue; }
    out.push({items: [e], lastEnd: +endOf(e)});
  }
  const T = times();
  for (const d of out){
    const f = d.items[0], fl = d.items.filter(e => e.kind === "flight"), op = fl.filter(e => !isDH(e));
    const rep = f.rep && f.start - new Date(f.rep) >= 0 && f.start - new Date(f.rep) < 5 * H ? new Date(f.rep) : null;
    const lead = f.kind !== "flight" ? 0 : intlFlight(f) ? (T.big != null && BIG7.has(String(f.route).split("–")[0]) ? T.big : T.intl) : T.dom;
    // Simulator and ground training: report 1 hour before the simulator starts (a briefing already on the roster counts as reported)
    const simF = d.items.find(e => e.kind === "ground" && !/BRFG|BRIEF/i.test(e.name || ""));
    if (!rep && f.kind !== "flight" && simF){ const r = new Date(+simF.start - T.simRep * MIN); d.start = r < f.start ? r : new Date(+f.start); }
    else d.start = rep || new Date(+f.start - lead * MIN);
    d.fdpEnd = new Date(d.lastEnd);
    const lz = d.items[d.items.length - 1], rel = lz.rel ? new Date(lz.rel) : null;
    // Post-duty: after a flight, the airline's post-flight time; after a simulator or ground duty, at least 30 minutes
    const lastE = d.items.reduce((p, e) => +endOf(e) >= +endOf(p) ? e : p, d.items[0]);
    const post = lastE.kind === "flight" ? (intlFlight(lastE) ? T.postIntl : T.post) : T.simPost;
    d.end = rel && rel >= d.fdpEnd && rel - d.fdpEnd < 3 * H ? rel : new Date(d.lastEnd + post * MIN);
    d.len = (d.end - d.start) / MIN; d.fdp = (d.fdpEnd - d.start) / MIN;
    d.landings = op.length; d.sectors = fl.length; d.flying = op.length > 0;
    d.positioning = fl.length > 0 && !op.length; d.sim = d.items.some(e => e.kind === "ground"); d.groundOnly = !fl.length;
    d.ft = op.reduce((t, e) => t + (e.mins || 0), 0);
    d.label = fl.length ? fl.map(e => e.route).reduce((s, r) => { const [x, y] = String(r).split("–"); return s ? s + "–" + (y || "") : x + "–" + (y || ""); }, "")
      : String(f.name || "Duty").replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ");
    d.intl = fl.some(intlFlight);
    // Night duty: any part of the duty between 00:00 and 06:00; "core" when it reaches 02:00 to 05:00.
    d.night = inWindow(d.start, d.fdpEnd, 0, 6) > 0;
    d.nightCore = inWindow(d.start, d.fdpEnd, 2, 5) > 0;
    if (d.flying) limits(d);
  }
  return out;
}
// Maximum FDP, flight time and landings for one two-pilot duty, with the WOCL (02:00 to 06:00) reduction.
function limits(d){
  const L = Math.max(1, d.landings), row = TABLE[Math.min(6, L)];
  let maxFdp = row[1], maxFt = row[0] * 60, maxL = 6; const why = [];
  const rh = d.start.getHours() + d.start.getMinutes() / 60;
  let red = 0;
  if (rh >= 2 && rh < 6){ red = Math.min(120, (6 - rh) * 60); why.push(`starts in the WOCL: ${hm(red)} off the max FDP`); }
  else { const ov = inWindow(d.start, d.fdpEnd, 2, 6); if (ov > 0){ red = ov / 2; why.push(`ends in the WOCL: ${hm(red)} off the max FDP`); } }
  maxFdp -= red;
  // Night duty (any part of 00:00 to 06:00): 10:00 FDP, 8 h, 2 landings; 3 landings if it only touches 00:00-01:59 or 05:01-06:00.
  if (d.night){ maxFdp = Math.min(maxFdp, NIGHT.fdp); maxFt = Math.min(maxFt, NIGHT.ft * 60); maxL = d.nightCore ? NIGHT.land : 3;
    why.unshift(d.nightCore ? "night duty: 10:00 FDP, 8 h, 2 landings" : "night duty in 00:00-01:59 or 05:01-06:00: 10:00 FDP, 8 h, 3 landings"); }
  d.maxFdp = Math.round(maxFdp); d.maxFt = maxFt; d.maxL = maxL; d.why = why;
  d.ok = {fdp: d.fdp <= d.maxFdp, ft: d.ft <= d.maxFt, land: d.landings <= d.maxL};
  d.okAll = d.ok.fdp && d.ok.ft && d.ok.land;
}
// Rest before each duty: before a flight duty, at least the preceding duty and at least 12 hours (12 hours after
// positioning or standby); 10 hours between simulator or office duty cycles; a local night after a duty over 18 hours.
function rests(D, sby){
  const out = [];
  for (let i = 1; i < D.length; i++){
    const a = D[i - 1], b = D[i], mins = (b.start - a.end) / MIN;
    let need = b.flying ? Math.max(a.len, 720) : 600;
    let rule = b.flying ? (a.len > 720 ? "as long as the duty before" : "12 h before a flight duty") : "10 h between duty cycles";
    if (b.flying && a.positioning){ need = 720; rule = "12 h after positioning"; }
    if ((sby || []).some(s => s.end > a.end && s.end <= b.start)){ need = Math.max(need, 720); rule = "12 h after standby"; }
    const nights = localNights(a.end, b.start), needNight = a.len > 18 * 60;
    const r = {from: a.end, to: b.start, mins, need, rule, nights, needNight, short: mins < need || (needNight && nights < 1), after: a, before: b};
    out.push(r); b.restBefore = r;
  }
  return out;
}
// Weekly rest: 48 continuous hours with two local nights (60 hours if more than 3 duties in the 168 hours before
// encroached night duty), never more than 168 hours from the end of one to the start of the next.
function weekly(D, R){
  const W = [];
  const base = (localStorage.getItem("cv-base") || "").toUpperCase();
  const atBase = d => { const fl = d.items.filter(e => e.kind === "flight"); return !base || !fl.length || String(fl[fl.length - 1].route).split("–")[1] === base; };
  for (const r of R){
    if (!atBase(r.after)) continue; // weekly rest is at home base
    const nightN = D.filter(d => d.night && d.start >= new Date(+r.from - 168 * H) && d.start < r.from).length, need = nightN > 3 ? 60 : 48;
    if (r.mins >= need * 60 && r.nights >= 2) W.push({from: r.from, to: r.to, mins: r.mins, need, nights: r.nights});
    r.weeklyNeed = need;
  }
  const gaps = []; for (let i = 1; i < W.length; i++){ const g = (W[i].from - W[i - 1].to) / H; if (g > 168) gaps.push({from: W[i - 1].to, to: W[i].from, h: g}); }
  return {W, gaps};
}
// Consecutive nights with flight duty embracing 00:00 to 06:00: no more than 2 (3 once in 168 hours).
function nightRuns(D){
  const runs = []; let cur = null;
  for (const d of D.filter(x => x.flying && x.night)){
    const nk = new Date(+d.start + 6 * H); nk.setHours(0, 0, 0, 0); // the night a duty belongs to, dated by its morning
    if (cur && (nk - cur.lastN) / 864e5 <= 1.01 && (nk - cur.lastN) > 0){ cur.n++; cur.lastN = nk; cur.end = d.fdpEnd; }
    else if (!cur || +nk !== +cur.lastN){ cur = {n: 1, first: d.start, lastN: nk, end: d.fdpEnd}; runs.push(cur); }
  }
  return runs;
}
// Standby on the roster: counted as duty at the share set in the times table (100% by default, as Crew Access counts it).
// Standby counts as duty: the full standby time by default (the share is set per airline in the times table).
// When called out, the part of the standby that a duty already covers is not counted twice.
function standbys(all, D){
  const pct = times().sby / 100;
  return all.filter(e => e.kind === "off" && /^Standby|^SBY|Reserve/i.test(e.name || "") && e.start && e.mins > 0 && e.mins < 1440).map(e => {
    const s = new Date(e.start), end = new Date(+s + e.mins * MIN), apt = /\b(ASBY|APT|AIRPORT)\b/i.test(e.name || "");
    const called = D.some(d => d.start >= s && d.start < end);
    const cover = D.reduce((t, d) => t + overlap(d.start, d.end, s, end) / MIN, 0);
    return {s, end, mins: e.mins, apt, called, duty: Math.max(0, e.mins - cover) * pct};
  });
}
function engine(all){
  const D = duties(all), S = standbys(all, D), R = rests(D, S), WK = weekly(D, R);
  return {D, S, R, WK, runs: nightRuns(D)};
}
// Duty period in the days up to a moment: duties (report to duty end) plus the counted share of standby.
function dutyIn(E, end, days){
  const st = new Date(end); st.setHours(0, 0, 0, 0); st.setDate(st.getDate() - (days - 1));
  return E.D.reduce((t, d) => t + overlap(d.start, d.end, st, end) / MIN, 0) + E.S.filter(s => s.s >= st && s.s <= end).reduce((t, s) => t + s.duty, 0);
}
function flightIn(fl, end, days){
  const st = new Date(end); st.setHours(0, 0, 0, 0); st.setDate(st.getDate() - (days - 1));
  return fl.filter(e => when(e) >= st && when(e) <= end).reduce((a, e) => a + e.mins, 0);
}

// ---- The FDTL tab ----
const bar = (used, lim) => { const pct = Math.round(used / lim * 100), lvl = pct >= 100 ? "over" : pct >= 85 ? "near" : "ok";
  return {pct, lvl, html: `<div class="ftl-bar" role="progressbar" aria-valuenow="${Math.min(pct, 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(pct, 100)}%"></i></div>`}; };
const pill = (ok, t) => `<span class="ftl-pill ${ok ? "ok" : "bad"}">${esc(t)}</span>`;
function renderTimes(){
  const el = $("ftl-times"); if (!el) return; const T = times(), name = (AIRLINES.find(x => x[0] === T.a) || AIRLINES[4])[1];
  const f = (k, label, v, note) => `<div class="ftl-kv"><label for="ftl-t${k}">${label}</label><span class="ftl-in"><input id="ftl-t${k}" data-k="${k}" type="number" inputmode="numeric" min="0" max="240" value="${v}"> min</span></div>${note ? `<small class="ftl-why">${note}</small>` : ""}`;
  const rows = [["dom", "Report, domestic"], ["intl", "Report, international"], ["big", "Report, intl from big airports"], ["post", "Post-flight, domestic"], ["postIntl", "Post-flight, international"], ["simRep", "Report before simulator"], ["simPost", "Post-duty after simulator"], ["sby", "Standby counted as duty (%)"]];
  const cell = (a, k) => { const t = times(a); if (k === "big" && t.big == null) return "–"; const own = saved(a)[k] != null;
    return `${t[k]}${own ? "<sup>*</sup>" : !TABLE_T[a].ok ? "<sup>†</sup>" : ""}`; };
  el.innerHTML = `<b class="ftl-tt">${esc(name)}</b>` +
    f("dom", "Report, domestic", T.dom) + f("intl", "Report, international", T.intl) +
    (T.big != null ? f("big", "International from big airports", T.big, "BOM, DEL, MAA, HYD, BLR, CCU and NMI") : "") +
    f("post", "Post-flight, domestic", T.post) + f("postIntl", "Post-flight, international", T.postIntl) +
    f("simRep", "Report before the simulator", T.simRep) + f("simPost", "Post-duty after the simulator", T.simPost) +
    f("sby", "Standby counted as duty", T.sby, "Percent of the standby time. 100 counts all of it, as Crew Access does.").replace(' max="240"', ' max="100"').replace("> min</span>", "> %</span>") +
    `<small class="ftl-why">${T.set ? "Changed by you and saved on this phone. " : TABLE_T[T.a].ok ? "" : "Starting values: check them against your company manual and change them here. "}Where your roster gives report and release times, those are used.</small>` +
    (T.set ? `<button type="button" class="ftl-reset" id="ftl-treset">Reset to the starting times</button>` : "") +
    `<details class="ftl-tbl"><summary>Times for each airline</summary><div class="ftl-tw"><table><thead><tr><th>Minutes</th>${AIRLINES.map(([a, n]) => `<th${a === T.a ? ' class="me"' : ""}>${esc(n.replace(" airlines", "").replace("Air India Express", "AI Express"))}</th>`).join("")}</tr></thead><tbody>` +
    rows.map(([k, l]) => `<tr><th>${l}</th>${AIRLINES.map(([a]) => `<td${a === T.a ? ' class="me"' : ""}>${cell(a, k)}</td>`).join("")}</tr>`).join("") +
    `</tbody></table></div><small class="ftl-why">* changed by you. † starting value, not yet confirmed for that airline. Your airline is highlighted; change it in Settings.</small></details>`;
}
function saveTimes(ev){
  const i = ev.target; if (!i.dataset || !i.dataset.k) return;
  const t = saved(), d = times().def;
  t[i.dataset.k] = i.value === "" ? d[i.dataset.k] : Math.max(0, Math.min(240, Math.round(+i.value) || 0));
  try { localStorage.setItem(tkey(), JSON.stringify(t)); } catch(e){}
  render(true);
  if (!$("ftl-treset")) renderTimes();
}
function resetTimes(ev){
  if (!ev.target.closest("#ftl-treset")) return;
  try { localStorage.removeItem(tkey()); } catch(e){}
  render();
}
function render(keepTimes){
  const box = $("ftl-list"); if (!box) return;
  if (!keepTimes) renderTimes();
  const now = new Date(), all = items(), fl = all.filter(counts).filter(e => when(e) <= now);
  const first = all.length ? new Date(Math.min(...all.map(e => +when(e)))) : null;
  let saved = []; try { saved = window.__roster && window.__roster.saved ? window.__roster.saved() : []; } catch(e){}
  const E = engine(saved);
  // Cumulative limits: flight time and duty period
  box.innerHTML = LIMITS.map(([d, h, dh]) => {
    const used = flightIn(fl, now, d), du = dutyIn(E, now, d), a = bar(used, h * 60), b = bar(du, dh * 60);
    const from = new Date(now); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (d - 1));
    const short = first && first > from;
    return `<div class="ftl-row ftl-${a.lvl}">
      <div class="ftl-top"><b>${d} days</b><span class="num">${hm(used)} <small>/ ${h}:00 flight time</small></span></div>${a.html}
      <div class="ftl-sub"><span>${a.pct}% used</span><span>${used <= h * 60 ? hm(h * 60 - used) + " left" : hm(used - h * 60) + " over the limit"}</span></div>
      <div class="ftl-dp ftl-${b.lvl}"><div class="ftl-top"><span>Duty period</span><span class="num">${hm(du)} <small>/ ${dh}:00</small></span></div>${b.html}
      <div class="ftl-sub"><span>${b.pct}% used</span><span>${du <= dh * 60 ? hm(dh * 60 - du) + " left" : hm(du - dh * 60) + " over the limit"}</span></div></div>
      ${short ? `<small class="ftl-note">Your saved roster starts on ${day(first)}, so time before that isn't counted.</small>` : ""}
    </div>`;
  }).join("");
  $("ftl-empty").hidden = fl.length > 0 || E.D.length > 0;
  // Each duty: FDP, flight time and landings against its limits, and the rest before it
  const up = E.D.filter(d => d.end >= now && d.start < new Date(+now + 14 * 864e5)), past = E.D.filter(d => d.end < now && d.start > new Date(+now - 14 * 864e5));
  const kv = (k, v) => `<div class="ftl-kv"><span>${k}</span><b>${v}</b></div>`;
  const dutyRow = d => {
    const r = d.restBefore;
    const rest = r ? kv("Rest before", `${hm(r.mins)} ${pill(!r.short, r.short ? "needs " + hm(r.need) : "OK")}`) + `<small class="ftl-why">Needs ${hm(r.need)}: ${esc(r.rule)}${r.needNight ? ", including a local night" : ""}</small>` : "";
    const flag = (d.flying && !d.okAll) || (r && r.short);
    const F = window.__fatigue, fc = F ? F.chip({lvl: F.LEVEL(F.score(d, r).p)}) : "";
    const head = `<div class="ftl-top"><b>${esc(dd(d.start))} · ${esc(d.positioning ? "Positioning " + d.label : d.label)} ${fc}</b><span class="num">${clock(d.start)}–${clock(d.end)}</span></div>`;
    if (!d.flying) return `<div class="ftl-drow${flag ? " ftl-flag" : ""}">${head}${rest}</div>`;
    return `<div class="ftl-drow${flag ? " ftl-flag" : ""}">${head}
      ${kv("FDP", `${hm(d.fdp)} of ${hm(d.maxFdp)} ${pill(d.ok.fdp, d.ok.fdp ? "OK" : "over")}`)}
      ${kv("Flight time", `${hm(d.ft)} of ${d.maxFt / 60}:00 ${pill(d.ok.ft, d.ok.ft ? "OK" : "over")}`)}
      ${kv("Landings", `${d.landings} of ${d.maxL} ${pill(d.ok.land, d.ok.land ? "OK" : "over")}`)}
      ${d.why.length ? `<small class="ftl-why">${esc(d.why.join("; "))}</small>` : ""}${rest}</div>`;
  };
  $("ftl-next").innerHTML = up.length ? up.map(dutyRow).join("") : `<p class="foot ftl-none">No duties in the next 14 days on your saved roster.</p>`;
  $("ftl-past").innerHTML = past.length ? past.slice().reverse().map(dutyRow).join("") : `<p class="foot ftl-none">No duties in the last 14 days on your saved roster.</p>`;
  if (window.__fatigue) window.__fatigue.render(); // the Fatigue section uses the same duties and times
  // Weekly rest and night duties
  const W = E.WK.W, lastW = W.filter(w => w.to <= now).pop(), nextW = W.find(w => w.from > now);
  const due = lastW ? new Date(+lastW.to + 168 * H) : null;
  const nights168 = E.D.filter(d => d.night && d.start >= new Date(+now - 168 * H) && d.start <= now).length;
  const rr = E.runs.filter(r => r.end >= new Date(+now - 168 * H)), run = rr.reduce((m, r) => Math.max(m, r.n), 0);
  const runOk = run <= 2 || (run === 3 && rr.filter(r => r.n >= 3).length === 1);
  const gap = E.WK.gaps.filter(g => g.to >= new Date(+now - 28 * 864e5));
  $("ftl-rest").innerHTML =
    kv("Last weekly rest", lastW ? `${esc(dd(lastW.from))} ${clock(lastW.from)} – ${esc(dd(lastW.to))} ${clock(lastW.to)}` : "None found") +
    (lastW ? `<small class="ftl-why">${hm(lastW.mins)}, ${lastW.nights} local nights</small>` : "") +
    kv("Next one must start by", due ? `${esc(dd(due))} ${clock(due)} ${pill(!!nextW && nextW.from <= due, nextW ? (nextW.from <= due ? "rostered " + dd(nextW.from) : "rostered late") : "not on the roster yet")}` : "-") +
    kv("Night duties, last 168 h", `${nights168} ${pill(nights168 <= 3, nights168 > 3 ? "next weekly rest 60 h" : "48 h is enough")}`) +
    kv("Nights in a row (00:00–06:00)", `${run} ${pill(runOk, run > 3 || !runOk ? "more than allowed" : run === 3 ? "3: once in 168 h only" : "OK")}`) +
    (gap.length ? `<small class="ftl-why bad">More than 168 h between weekly rests: ${esc(gap.map(g => `${dd(g.from)} – ${dd(g.to)} (${Math.round(g.h)} h)`).join(", "))}</small>` : "");
}
function start(){
  const tm = $("ftl-times"); if (tm){ tm.addEventListener("change", saveTimes); tm.addEventListener("click", resetTimes); }
  addEventListener("hashchange", () => { if (location.hash === "#fdtl") render(); });
  addEventListener("storage", e => { if (e.key === HIST_KEY || e.key === "cv-logbook") render(); });
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__fdtl = {times, timesText, render, LIMITS: LIMITS.map(([d, h]) => [d, h]), LIMITS3: LIMITS, engine, duties, dutyIn, flightIn, localNights};
})();
