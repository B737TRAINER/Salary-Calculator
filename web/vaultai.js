// CrewVault — Vault.ai: ask about your roster, hours, FDTL, sims and training, layovers, the pilots you fly with,
// your logbook and your own company manual, in plain words. Everything is worked out on this phone from what is
// saved here: nothing is sent anywhere. A company manual added here is read and kept on this phone only.
// A guide only: the operator's records and the manual itself are what count.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const H = 36e5, DAY = 864e5;
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
const pad = n => String(n).padStart(2, "0");
const hm = m => { m = Math.max(0, Math.round(m || 0)); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const day0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dd = d => d.toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short"});
const ddY = d => d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
const rel = d => { const a = Math.round((day0(d) - day0(new Date())) / DAY); return a === 0 ? "Today" : a === 1 ? "Tomorrow" : a === -1 ? "Yesterday" : dd(d); };

// ---- What is saved on this phone ----
const roster = () => { try { return (window.__roster && window.__roster.saved && window.__roster.saved()) || []; } catch(e){ return []; } };
const dayOf = e => { try { return window.__glance ? window.__glance.dayOf(e) : day0(new Date(e.start || e.date)); } catch(x){ return day0(new Date(e.start || e.date)); } };
const isDH = e => /^DH/i.test(e.role || "");
const isSim = e => e.kind === "ground" && /SIM/i.test(e.name || "") && !/BRFG|BRIEF/i.test(e.name || "");
const isSby = e => e.kind === "off" && /^Standby/i.test(e.name || "");
const isLeave = e => e.kind === "off" && /^Leave/i.test(e.name || "");
const gname = e => String(e.name || "").replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ");
const endOf = e => e.arr ? new Date(e.arr) : e.start && e.mins ? new Date(+new Date(e.start) + e.mins * 6e4) : null;
const sectors = () => { try { return window.CVLog ? window.CVLog.sectors() : []; } catch(e){ return []; } };
const myName = () => { try { return (localStorage.getItem("cv-name") || "").replace(/^(capt|captain|fo|f\/o|sfo|mr|ms|mrs)\.?\s+/i, "").trim(); } catch(e){ return ""; } };

// ---- Reading the question: when it is about ----
function period(q, def){
  const now = new Date(), t = day0(now);
  const R = (a, b, label) => ({a, b: new Date(+b + DAY - 1), label});
  if (/\btoday\b/.test(q)) return R(t, t, "today");
  if (/\btomorrow\b/.test(q)) { const d = new Date(+t + DAY); return R(d, d, "tomorrow"); }
  if (/\byesterday\b/.test(q)) { const d = new Date(+t - DAY); return R(d, d, "yesterday"); }
  let m = q.match(/\b(?:last|past|previous)\s+(\d{1,3})\s*days?\b/) || q.match(/\b(\d{1,3})\s*days?\b/);
  if (m) return R(new Date(+t - (+m[1] - 1) * DAY), t, `the last ${m[1]} days`);
  m = q.match(/\b(?:next|coming)\s+(\d{1,2})\s*days?\b/);
  if (m) return R(t, new Date(+t + (+m[1] - 1) * DAY), `the next ${m[1]} days`);
  const mon = (Y, M, label) => R(new Date(Y, M, 1), new Date(Y, M + 1, 0), label);
  if (/\bthis month\b/.test(q)) return mon(t.getFullYear(), t.getMonth(), "this month");
  if (/\blast month\b|\bprevious month\b/.test(q)) return mon(t.getFullYear(), t.getMonth() - 1, MON[(t.getMonth() + 11) % 12]);
  if (/\bnext month\b/.test(q)) return mon(t.getFullYear(), t.getMonth() + 1, MON[(t.getMonth() + 1) % 12]);
  if (/\bthis week\b/.test(q)) { const a = new Date(+t - ((t.getDay() + 6) % 7) * DAY); return R(a, new Date(+a + 6 * DAY), "this week"); }
  if (/\bnext week\b/.test(q)) { const a = new Date(+t + (7 - (t.getDay() + 6) % 7) * DAY); return R(a, new Date(+a + 6 * DAY), "next week"); }
  if (/\blast week\b/.test(q)) { const a = new Date(+t - (((t.getDay() + 6) % 7) + 7) * DAY); return R(a, new Date(+a + 6 * DAY), "last week"); }
  if (/\bthis year\b/.test(q)) return R(new Date(t.getFullYear(), 0, 1), t, String(t.getFullYear()));
  if (/\blast year\b/.test(q)) return R(new Date(t.getFullYear() - 1, 0, 1), new Date(t.getFullYear() - 1, 11, 31), String(t.getFullYear() - 1));
  if (/\b(12 months|365 days|past year)\b/.test(q)) return R(new Date(+t - 364 * DAY), t, "the last 12 months");
  const dm = q.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/) || q.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/);
  if (dm){ const [dn, mn] = /^\d/.test(dm[1]) ? [+dm[1], dm[2]] : [+dm[2], dm[1]]; const M = MONTHS.findIndex(x => x.startsWith(mn));
    let Y = t.getFullYear(); const yy = q.match(/\b(20\d\d)\b/); if (yy) Y = +yy[1];
    const d = new Date(Y, M, dn); return R(d, d, dd(d)); }
  const nd = q.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
  if (nd && +nd[2] <= 12){ const Y = nd[3] ? (+nd[3] < 100 ? 2000 + +nd[3] : +nd[3]) : t.getFullYear(); const d = new Date(Y, +nd[2] - 1, +nd[1]); return R(d, d, dd(d)); }
  const mo = MONTHS.findIndex(x => new RegExp("\\b" + x.slice(0, 3) + "(" + x.slice(3) + ")?\\b").test(q));
  if (mo >= 0 && !/\bmay i\b/.test(q)){ const yy = q.match(/\b(20\d\d)\b/); let Y = yy ? +yy[1] : t.getFullYear(); if (!yy && mo > t.getMonth() + 1) Y--; return mon(Y, mo, MON[mo] + " " + Y); }
  return def === undefined ? null : def;
}
const inP = (e, P) => { const d = dayOf(e); return d >= P.a && d <= P.b; };
const thisMonth = () => period("this month");
const stn = q => { const m = q.toUpperCase().match(/\b([A-Z]{3})\b/g) || []; const STOP = new Set(["THE","AND","FOR","WHO","HOW","MANY","WAS","DID","ARE","OFF","SIM","FDP","FDT","PIC","LAST","NEXT","WHEN","WITH","DAY","DAYS","MY","ALL","ANY","OM","TRG","SBY","DHP","SOD","UTC","IST","VT"]); return m.filter(x => !STOP.has(x)); };

// ---- Little pieces of an answer ----
const card = (title, rows, foot) => `<div class="va-card">${title ? `<b class="va-ct">${title}</b>` : ""}${rows.map(r => `<div class="va-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join("")}${foot ? `<small class="va-foot">${foot}</small>` : ""}</div>`;
const p = t => `<p>${t}</p>`;
const link = (href, t) => `<a class="va-link" href="${href}">${t} ›</a>`;
const itemLine = e => {
  const s = e.start ? new Date(e.start) : null, en = endOf(e), tm = s && en && e.kind !== "off" ? `${clock(s)}–${clock(en)}` : s && e.mins && e.mins < 1440 ? `${clock(s)}–${clock(new Date(+s + e.mins * 6e4))}` : "";
  if (e.kind === "flight") return `${esc(e.name)} ${esc(e.route)}${isDH(e) ? " · Deadhead" : ""}`;
  if (e.kind === "ground") return `${esc(gname(e))}${e.stn ? " " + esc(e.stn) : ""}${(e.codes || []).length ? " · " + esc(e.codes.slice(0, 3).join(", ")) : ""}${e.instr ? " · Instructor" : ""}`;
  if (e.kind === "stay") return `${e.intl ? "International layover" : "Layover"} ${esc(e.stn)}`;
  if (e.kind === "hotel") return `Hotel ${esc(e.stn || "")}`;
  return esc(e.name) + (tm && isSby(e) ? "" : "");
};
const itemTime = e => { const s = e.start ? new Date(e.start) : null, en = endOf(e); return s && (e.kind === "flight" || e.kind === "ground" || (isSby(e) && e.mins < 1440)) ? `${clock(s)}${en ? "–" + clock(en) : ""}` : ""; };
const NO_ROSTER = p(`I don't have a roster to look at yet. ${link("#roster", "Import your roster")}`);

// ---- Answers ----
function hours(q){
  const all = roster(); if (!all.length && !sectors().length) return NO_ROSTER;
  const P = period(q, thisMonth()), L = all.filter(e => inP(e, P));
  const fl = L.filter(e => e.kind === "flight" && !isDH(e)), dh = L.filter(e => e.kind === "flight" && isDH(e)), sim = L.filter(isSim);
  const S = l => l.reduce((t, e) => t + (e.mins || 0), 0);
  let fm = S(fl), note = "";
  if (!fl.length){ const lb = sectors().filter(f => { const d = new Date(f.d); return d >= P.a && d <= P.b; }); if (lb.length){ fm = lb.reduce((t, f) => t + (f.m || 0), 0); note = "From your logbook."; } }
  const trg = L.filter(e => (e.kind === "flight" || e.kind === "ground") && (e.instr || (e.codes || []).length));
  const rows = [["Flight (block)", hm(fm)], ["Simulator", hm(S(sim))], ["Total", `<span class="va-big">${hm(fm + S(sim))}</span>`], ["Deadhead (SOD)", hm(S(dh))], ["Sectors", String(fl.length)], ["With training", String(trg.length)]];
  return p(`Your hours for <b>${esc(P.label)}</b>:`) + card("", rows, note || (P.b > new Date() ? "Includes duties still to come on your roster." : "From your saved roster.")) + link("#roster", "Open Roster");
}

function fdtl(q){
  const all = roster(); if (!all.length) return NO_ROSTER;
  const F = window.__fdtl; if (!F) return p("The FDTL check isn't ready yet. Try again in a moment.");
  const E = F.engine(all), now = new Date();
  const fl = (F.flights ? F.flights() : all.filter(e => e.kind === "flight" && !isDH(e) && e.mins > 0)).filter(e => new Date(e.start || e.date) <= now);
  const lim = F.LIMITS3, row = (d, h, dh) => { const u = F.flightIn(fl, now, d), du = F.dutyIn(E, now, d);
    return [`${d} days`, `${hm(u)} <small>of ${h}:00 · ${u <= h * 60 ? hm(h * 60 - u) + " left" : "over"}</small><br><small>Duty ${hm(du)} of ${dh}:00</small>`]; };
  const next = E.D.find(d => d.flying && d.end >= now);
  let out = p("Your flight and duty time up to now, as on the FDTL tab:") + card("Cumulative limits", lim.filter(l => [7, 28, 365].includes(l[0]) || /90|14/.test(q) && [14, 90].includes(l[0])).map(l => row(...l)));
  if (next){ const r = next.restBefore, ok = next.okAll && !(r && r.short);
    out += card(`Next flight duty: ${esc(rel(next.start))} · ${esc(next.label)}`, [
      ["Report", clock(next.start)], ["FDP", `${hm(next.fdp)} of ${hm(next.maxFdp)}`], ["Flight time", `${hm(next.ft)} of ${next.maxFt / 60}:00`],
      ["Landings", `${next.landings} of ${next.maxL}`], r ? ["Rest before", `${hm(r.mins)}${r.short ? ` <span class="va-bad">needs ${hm(r.need)}</span>` : ""}`] : null].filter(Boolean),
      ok ? "Within the limits on your saved roster." : `<span class="va-bad">Check this duty: ${esc((next.why || []).join("; ") || "a limit is exceeded")}.</span>`);
  }
  return out + link("#fdtl", "Open FDTL") + `<small class="va-note">A guide from DGCA CAR Section 7 Series J Part III. Your company's FDTL records are what count.</small>`;
}

function crewOf(e){ const c = e.crew && e.crew.cockpit || [], me = myName().toLowerCase(); return c.filter(x => !x.me && x.name && x.name !== "Self" && !(me && x.name.toLowerCase() === me)); }
function crew(q){
  const all = roster(), lb = sectors(), me = myName().toLowerCase();
  const flights = all.filter(e => e.kind === "flight" && crewOf(e).length);
  // "when did I fly with <name>": look for a name in the question
  const words = q.replace(/[^a-z\s.]/gi, " ").split(/\s+/).filter(w => w.length > 2 && !/^(who|whom|did|fly|flew|flying|with|when|last|time|was|the|my|captain|capt|first|officer|copilot|pilot|pilots|crew|on|in|and|have|has|been|times|how|many|i|me|next|flight|flights|is|are|will|be|what|which|to|from)$/i.test(w));
  const hit = n => { const l = String(n || "").toLowerCase(); return words.length && words.every(w => l.includes(w.toLowerCase())) && !(me && l === me); };
  const byName = words.length ? flights.filter(e => crewOf(e).some(c => hit(c.name))) : [];
  const lbName = words.length ? lb.filter(f => [f.pn, f.cn].some(hit)) : [];
  if (byName.length || lbName.length){
    const rows = byName.map(e => [`${esc(ddY(dayOf(e)))}`, `${esc(e.name)} ${esc(e.route)} · ${esc(crewOf(e).find(c => hit(c.name)).name)}`])
      .concat(lbName.filter(f => !byName.some(e => e.route === f.f + "–" + f.to && Math.abs(dayOf(e) - new Date(f.d)) < DAY)).map(f => [esc(ddY(new Date(f.d))), `${esc(f.f)}–${esc(f.to)} · ${esc(hit(f.pn) ? f.pn : f.cn)}`]));
    rows.sort((a, b) => new Date(b[0]) - new Date(a[0]));
    const fut = byName.filter(e => dayOf(e) > new Date()).length;
    return p(`You're rostered or logged with <b>${esc(words.map(w => w[0].toUpperCase() + w.slice(1)).join(" "))}</b> on ${rows.length} sector${rows.length === 1 ? "" : "s"}${fut ? `, ${fut} still to come` : ""}:`) + card("", rows.slice(0, 12), rows.length > 12 ? `And ${rows.length - 12} more.` : "");
  }
  // "who is my crew next / on <date> / on <flight>"
  const P = period(q), S = stn(q), fn = (q.toUpperCase().match(/\b(?:IX|AI|6E|QP|SG)\s?\d{2,4}\b/) || [])[0];
  let list = all.filter(e => e.kind === "flight");
  if (fn) list = list.filter(e => e.name.replace(/\s/g, "") === fn.replace(/\s/g, ""));
  if (P) list = list.filter(e => inP(e, P));
  if (S.length) list = list.filter(e => S.some(s => String(e.route).includes(s)));
  const now = new Date();
  if (!P && !fn && !S.length) list = /\b(last|previous)\b/.test(q) ? list.filter(e => new Date(e.start) < now).slice(-1) : list.filter(e => endOf(e) >= now).slice(0, 1);
  list = list.slice(-6);
  if (!list.length) return p(`I couldn't find ${fn ? esc(fn) : "that flight"} on your saved roster. Try a date (e.g. "who did I fly with on 8 Dec") or a name.`);
  return list.map(e => { const c = crewOf(e), lbS = lb.find(f => e.route === f.f + "–" + f.to && Math.abs(dayOf(e) - new Date(f.d)) < DAY);
    const names = c.length ? c.map(x => [esc(x.pos || "Pilot"), esc(x.name)]) : lbS ? [[ "PIC", esc(lbS.pn || "-")], ["Co-pilot", esc(lbS.cn || "-")]] : [["Crew", "Not on your roster yet"]];
    return card(`${esc(rel(dayOf(e)))} · ${esc(e.name)} ${esc(e.route)}${e.reg ? " · " + esc(e.reg) : ""}`, names); }).join("") +
    `<small class="va-note">Crew names come from your roster and logbook on this phone.</small>`;
}

function layovers(q){
  const all = roster(); if (!all.length) return NO_ROSTER;
  const now = new Date(), P = period(q, /\b(next|upcoming)\b/.test(q) ? {a: day0(now), b: new Date(+now + 60 * DAY), label: "coming up"} : thisMonth());
  const S = stn(q), L = all.filter(e => e.kind === "stay" && inP(e, P) && (!S.length || S.includes(e.stn)));
  if (!L.length) return p(`No layovers ${S.length ? "in " + esc(S.join(", ")) + " " : ""}for ${esc(P.label)} on your saved roster.`);
  return p(`Layovers for <b>${esc(P.label)}</b>:`) + card("", L.map(e => [esc(dd(dayOf(e))), `${esc(e.stn)}${e.intl ? " · international" : ""}${e.dep ? ` · until ${esc(dd(new Date(e.dep)))} ${clock(new Date(e.dep))}` : ""}`]),
    "Your roster gives the station, not the hotel's name.");
}

function sims(q){
  const all = roster(); if (!all.length) return NO_ROSTER;
  const now = new Date(), wantNext = /\b(next|upcoming|when is|when's)\b/.test(q);
  const code = (q.toUpperCase().match(/\b(CAT ?[23I]+[A-Z_0-9]*|LPC|OPC|PPC|IR|LOFT|CRM|DGR|SEP|CBT)\b/) || [])[0];
  let L = all.filter(e => e.kind === "ground" || (e.kind === "flight" && (e.codes || []).length));
  if (/\bsim/.test(q) && !/train/.test(q)) L = L.filter(isSim);
  if (code) L = L.filter(e => (e.codes || []).concat(e.name).some(c => c.toUpperCase().replace(/\s/g, "").includes(code.replace(/\s/g, ""))));
  const P = period(q, wantNext ? null : thisMonth());
  if (P) L = L.filter(e => inP(e, P)); else L = L.filter(e => (endOf(e) || new Date(e.start || e.date)) >= now).slice(0, wantNext ? 1 : 8);
  if (!L.length) return p(`No ${code ? esc(code) + " " : ""}${/sim/.test(q) ? "simulator duties" : "training"} ${P ? "for " + esc(P.label) : "coming up"} on your saved roster.`);
  const mins = L.filter(isSim).reduce((t, e) => t + (e.mins || 0), 0);
  return p(P ? `${L.length} ${/sim/.test(q) ? "simulator duties" : "training duties"} for <b>${esc(P.label)}</b>${mins ? ` · ${hm(mins)} in the simulator` : ""}:` : wantNext ? "Your next one:" : "Coming up:") +
    card("", L.map(e => [esc(rel(dayOf(e))) + (itemTime(e) ? `<br><small>${itemTime(e)}</small>` : ""), itemLine(e)]));
}

function duties(q){
  const all = roster(); if (!all.length) return NO_ROSTER;
  const now = new Date(), P = period(q);
  const what = /\bflight|fly|flying\b/.test(q) ? (e => e.kind === "flight") : /\b(off|leave|holiday)\b/.test(q) ? (e => e.kind === "off" && !isSby(e)) : /\bstandby|sby\b/.test(q) ? isSby : (e => e.kind !== "stay" && e.kind !== "hotel");
  let L = all.filter(what);
  if (P) L = L.filter(e => inP(e, P));
  else { const first = L.find(e => (endOf(e) || dayOf(e)) >= now); if (!first) return p("Nothing coming up on your saved roster. Import the next month when it's out."); L = L.filter(e => +dayOf(e) === +dayOf(first)); }
  if (!L.length) return p(`Nothing ${/off/.test(q) ? "off" : ""} on ${esc(P.label)} on your saved roster.`);
  const byDay = new Map(); for (const e of L){ const k = +dayOf(e); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(e); }
  return [...byDay].slice(0, 10).map(([k, l]) => card(esc(rel(new Date(k))), l.map(e => [itemTime(e) || "", itemLine(e)]))).join("") + (byDay.size > 10 ? p(`And ${byDay.size - 10} more days.`) : "");
}

function logbook(q){
  const lb = sectors(); if (!lb.length) return p(`I don't have a logbook to look at yet. ${link("#logbook", "Add your logbook")}`);
  const P = period(q), L = P ? lb.filter(f => { const d = new Date(f.d); return d >= P.a && d <= P.b; }) : lb;
  const reg = (q.toUpperCase().match(/\bVT-?[A-Z]{3}\b/) || [])[0], S = stn(q);
  let l = L; if (reg) l = l.filter(f => (f.r || "").replace("-", "") === reg.replace("-", ""));
  if (S.length) l = l.filter(f => S.includes(f.f) || S.includes(f.to));
  const sum = k => l.reduce((t, f) => t + (f[k] || 0), 0);
  const last = l[l.length - 1];
  return p(`From your logbook${P ? ` for <b>${esc(P.label)}</b>` : ""}${reg ? ` on <b>${esc(reg)}</b>` : ""}${S.length ? ` to or from <b>${esc(S.join(", "))}</b>` : ""}:`) +
    card("", [["Sectors", String(l.length)], ["Total", `<span class="va-big">${hm(sum("m"))}</span>`], ["PIC", hm(sum("pic"))], ["Co-pilot", hm(sum("sic"))], ["Night", hm(sum("n"))],
      last ? ["Last one", `${esc(ddY(new Date(last.d)))} · ${esc(last.f)}–${esc(last.to)}`] : null].filter(Boolean), "Times as in your logbook (UTC).") + link("#logbook", "Open Logbook");
}

function places(q){
  const all = roster(), S = stn(q); if (!S.length) return null;
  const L = all.filter(e => e.kind === "flight" && !isDH(e) && S.some(s => String(e.route).includes(s)));
  const lb = sectors().filter(f => S.includes(f.f) || S.includes(f.to));
  if (!L.length && !lb.length) return p(`No flights to or from ${esc(S.join(", "))} on your saved roster or logbook.`);
  const now = new Date(), past = L.filter(e => new Date(e.start) < now), fut = L.filter(e => new Date(e.start) >= now);
  const rows = [["Sectors on your roster", String(L.length)], ["Logbook sectors", String(lb.length)]];
  if (past.length) rows.push(["Last time", `${esc(ddY(dayOf(past[past.length - 1])))} · ${esc(past[past.length - 1].name)} ${esc(past[past.length - 1].route)}`]);
  if (fut.length) rows.push(["Next time", `${esc(ddY(dayOf(fut[0])))} · ${esc(fut[0].name)} ${esc(fut[0].route)}`]);
  return card(esc(S.join(", ")), rows);
}

// ---- Your company manual, on this phone ----
const DB = "cv-vaultai", STORE = "om";
const idb = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idbDo = async (mode, fn) => { const db = await idb(); return new Promise((ok, no) => { const tx = db.transaction(STORE, mode), st = tx.objectStore(STORE), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); }); };
let OM = null; // {name, added, chunks: [{p, t}]}
const loadOM = async () => { if (OM) return OM; try { OM = await idbDo("readonly", st => st.get("om")) || null; } catch(e){ OM = null; } return OM; };
const STOPW = new Set("a an the of to in on for and or is are was be by with at as it this that what which who how does do say says about from under when can i my me we our any per shall should must may".split(" "));
const terms = s => String(s).toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(w => w.length > 1 && !STOPW.has(w)).map(w => w.replace(/(ies)$/, "y").replace(/([^s])s$/, "$1"));
const SYN = {fuel: ["fuel"], diversion: ["alternate", "divert"], alternate: ["diversion"], rest: ["rest"], fdp: ["flight duty period"], minimum: ["min"], crosswind: ["wind"], tailwind: ["wind"], rvr: ["visibility"], lvo: ["low visibility", "cat"], mel: ["minimum equipment"], deice: ["de-icing", "anti-icing"]};
function searchOM(q){
  const T = terms(q); if (!T.length || !OM) return [];
  const N = OM.chunks.length, df = {}; for (const t of T) df[t] = OM.chunks.reduce((n, c) => n + (c.l.includes(t) ? 1 : 0), 0);
  const phrase = q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
  return OM.chunks.map((c, i) => { let s = 0; for (const t of T){ const n = c.l.split(t).length - 1; if (n) s += Math.log(1 + N / (1 + df[t])) * (1 + Math.log(n)); else for (const y of SYN[t] || []) if (c.l.includes(y)) s += 0.5; }
      const hits = T.filter(t => c.l.includes(t)).length; s *= hits / T.length; if (phrase.length > 8 && c.l.includes(phrase)) s *= 2; return {i, s}; })
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map(x => OM.chunks[x.i]);
}
const mark = (t, q) => { let h = esc(t); for (const w of terms(q).filter(w => w.length > 2)) h = h.replace(new RegExp("(" + w.replace(/[^a-z0-9]/g, "") + "[a-z]*)", "gi"), "<mark>$1</mark>"); return h; };
async function manual(q){
  await loadOM();
  if (!OM) return p("You haven't added your company manual yet. Add it below (Add manual) and I'll search it on this phone. It isn't uploaded anywhere.");
  const hits = searchOM(q);
  if (!hits.length) return p(`I couldn't find that in <b>${esc(OM.name)}</b>. Try other words, for example "minimum fuel" or "crosswind limit".`);
  return p(`From <b>${esc(OM.name)}</b>:`) + hits.map(c => `<div class="va-card va-om"><small class="va-pg">Page ${c.p}</small><p>${mark(c.t, q)}</p></div>`).join("") +
    `<small class="va-note">Quoted from your manual on this phone. Check the full section in the manual itself.</small>`;
}
async function readManual(file){
  const say = m => { const s = $("va-omst"); if (s) s.textContent = m; };
  let pages = [];
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf"){
    if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "lib/pdf.min.js"; s.onload = ok; s.onerror = () => no(new Error("The PDF reader could not load. Open the app once with internet, then try again.")); document.head.appendChild(s); });
    pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
    const doc = await pdfjsLib.getDocument({data: await file.arrayBuffer()}).promise;
    for (let i = 1; i <= doc.numPages; i++){ if (i % 10 === 1) say(`Reading page ${i} of ${doc.numPages}…`);
      const pg = await doc.getPage(i), tc = await pg.getTextContent(); let y = null, line = "", out = [];
      for (const it of tc.items){ const yy = Math.round(it.transform[5]); if (y !== null && Math.abs(yy - y) > 3){ out.push(line); line = ""; } line += (line && !/\s$/.test(line) ? " " : "") + it.str; y = yy; }
      out.push(line); pages.push(out.join("\n")); }
  } else pages = (await file.text()).split(/\f/);
  const chunks = [];
  pages.forEach((txt, i) => { const paras = txt.split(/\n\s*\n|\n(?=\s*\d+(?:\.\d+)+\s)/).map(s => s.replace(/\s+/g, " ").trim()).filter(s => s.length > 3);
    // one paragraph per piece; a short line (a heading) joins the paragraph after it; a long paragraph is split by sentences
    let head = ""; for (const s of paras){ if (s.length < 90){ head = head ? head + " · " + s : s; continue; }
      const parts = s.length > 600 ? s.match(/[^.]+(?:\.(?!\d)|$)\s*/g).reduce((a, x) => { if (a.length && (a[a.length - 1] + x).length < 500) a[a.length - 1] += x; else a.push(x); return a; }, []) : [s];
      for (const x of parts) chunks.push({p: i + 1, t: (head ? head + " — " : "") + x.trim()}); head = ""; }
    if (head) chunks.push({p: i + 1, t: head}); });
  if (!chunks.length) throw new Error("No text could be read from this file. A scanned manual (pictures of pages) can't be searched.");
  chunks.forEach(c => c.l = c.t.toLowerCase());
  OM = {name: file.name.replace(/\.[a-z]+$/i, ""), added: Date.now(), pages: pages.length, chunks};
  await idbDo("readwrite", st => st.put(OM, "om"));
  return OM;
}

// ---- Which question is it ----
const HELLO = /^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/;
async function answer(raw){
  const q = " " + raw.toLowerCase().replace(/[?!]/g, " ").replace(/\s+/g, " ") + " ";
  if (HELLO.test(q.trim()) || /\b(help|what can you)\b/.test(q)) return p(`Hello${myName() ? " " + esc(myName().split(" ")[0]) : ""}! Ask me about your roster, hours, FDTL, sims and training, layovers, who you fly with, your logbook, or your company manual. Tap a suggestion below to start.`);
  if (/\b(om|om-?a|manual|policy|procedure|sop|according to|what does .* say)\b/.test(q)) return manual(raw);
  // Operating questions (fuel, wind, minima, MEL…) are for the manual, not your own data
  if (/\b(crosswind|tailwind|wind limit|rvr|decision height|minima|fuel|contingency|reserve fuel|alternate|diversion|holding|mel|cdl|de-?ic|anti-?ic|runway|stabili[sz]ed|go-?around|callouts?|approach ban)\b/.test(q)) return manual(raw);
  if (/\b(fdtl|legal|limits?|fdp|duty time|duty period|rest|how much .*left|can i fly|over the limit|cumulative)\b/.test(q)) return fdtl(q);
  if (/\b(who|fly with|flew with|flying with|crew|captain|copilot|co-pilot|first officer|fo|pilots?)\b/.test(q)) return crew(q);
  if (/\b(hotel|layovers?|night ?stops?|staying|stay)\b/.test(q)) return layovers(q);
  if (/\b(sims?|simulator|training|trainings|checks?|lpc|opc|ppc|cat ?2|cat ?3|cat2_3|instruct|trg|crm|dgr|sep)\b/.test(q)) return sims(q);
  if (/\b(logbook|pic|career|total time|night hours|vt-?[a-z]{3})\b/.test(q)) return logbook(q);
  if (/\b(hours|flown|block|sod|deadhead|how much .*fl|how many hours|flying time|flight time)\b/.test(q)) return hours(q);
  if (/\b(how many times|last time|been to|when .* (to|in))\b/.test(q)){ const a = places(q); if (a) return a; }
  if (/\b(next|upcoming|tomorrow|today|duty|duties|roster|off|leave|standby|schedule|when is|what.*on)\b/.test(q) || period(q)) return duties(q);
  const a = places(q); if (a) return a;
  await loadOM(); if (OM){ const r = await manual(raw); if (!/couldn't find/.test(r)) return r; }
  return p("I'm not sure about that one yet. I can answer about your hours, FDTL, duties, sims and training, layovers, crew, logbook and your company manual. Try one of the suggestions below.");
}

// ---- The screen ----
const SUGGEST = ["What's my next duty?", "Hours this month", "Am I legal for my next flight?", "Who's my crew on my next flight?", "When is my next sim?", "Layovers this month", "Logbook total", "What does the OM say about minimum fuel?"];
const HKEY = "cv-vai-chat";
const hist = () => { try { return JSON.parse(sessionStorage.getItem(HKEY) || "[]"); } catch(e){ return []; } };
function bubble(who, html){ const box = $("va-log"); box.insertAdjacentHTML("beforeend", `<div class="va-msg va-${who}">${who === "ai" ? `<span class="va-av">${logo()}</span>` : ""}<div class="va-b">${html}</div></div>`); box.lastElementChild.scrollIntoView({block: "end", behavior: "smooth"}); }
async function ask(text){
  text = String(text || "").trim().slice(0, 300); if (!text) return;
  bubble("me", esc(text)); const h = hist(); h.push(["me", esc(text)]);
  let a; try { a = await answer(text); } catch(e){ a = p("Something went wrong working that out: " + esc(e.message || e)); }
  bubble("ai", a); h.push(["ai", a]); try { sessionStorage.setItem(HKEY, JSON.stringify(h.slice(-40))); } catch(e){}
}
async function omState(){ await loadOM(); const s = $("va-omst"), d = $("va-omdel"); if (!s) return;
  s.textContent = OM ? `${OM.name} · ${OM.pages} pages · added ${ddY(new Date(OM.added))}. Kept on this phone only.` : "No manual added. Add your company's operations manual (PDF) to ask questions from it. It's read and kept on this phone, never uploaded.";
  if (d) d.hidden = !OM; }
function render(){
  const v = $("v-vai"); if (!v || v.dataset.ready) return; v.dataset.ready = "1";
  const box = $("va-log"), h = hist();
  if (h.length) h.forEach(([w, x]) => bubble(w, x));
  else bubble("ai", p(`Hi${myName() ? " " + esc(myName().split(" ")[0]) : ""}, I'm <b>Vault.ai</b>. Ask me anything about your roster, hours, FDTL, sims and training, layovers, the pilots you fly with, your logbook or your company manual.`) + `<small class="va-note">Everything is worked out on this phone. Nothing you ask or have saved is sent anywhere.</small>`);
  $("va-sug").innerHTML = SUGGEST.map(s => `<button type="button" class="va-chip">${esc(s)}</button>`).join("");
  $("va-sug").addEventListener("click", e => { const b = e.target.closest(".va-chip"); if (b) ask(b.textContent); });
  $("va-form").addEventListener("submit", e => { e.preventDefault(); const i = $("va-in"); const t = i.value; i.value = ""; ask(t); });
  $("va-omfile").addEventListener("change", async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { const m = await readManual(f); omState(); bubble("ai", p(`Added <b>${esc(m.name)}</b> (${m.pages} pages). Ask me anything from it.`)); } catch(err){ $("va-omst").textContent = err.message || String(err); } });
  $("va-omdel").addEventListener("click", async () => { if (!confirm("Remove the manual from this phone?")) return; OM = null; try { await idbDo("readwrite", st => st.delete("om")); } catch(e){} omState(); });
  $("va-clear").addEventListener("click", () => { try { sessionStorage.removeItem(HKEY); } catch(e){} box.innerHTML = ""; v.dataset.ready = ""; render(); });
  omState();
}
// The Vault.ai logo: a gold vault-door dial with a spark in the centre (the dial turns slowly on the button)
const star = (x, y, r, f) => { const k = r * .18; return `<path d="M${x} ${y - r}C${x + k} ${y - k} ${x + k} ${y - k} ${x + r} ${y}C${x + k} ${y + k} ${x + k} ${y + k} ${x} ${y + r}C${x - k} ${y + k} ${x - k} ${y + k} ${x - r} ${y}C${x - k} ${y - k} ${x - k} ${y - k} ${x} ${y - r}Z" fill="${f}"/>`; };
let logoN = 0;
const logo = cls => { const n = ++logoN, g = `va-gd${n}`, b = `va-nv${n}`;
  return `<svg class="${cls || ""}" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EBD29E"/><stop offset="1" stop-color="#B38B48"/></linearGradient>
    <linearGradient id="${b}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A4A72"/><stop offset="1" stop-color="#101C2C"/></linearGradient></defs>
    <circle cx="24" cy="24" r="23" fill="url(#${b})"/><g class="va-dial"><circle cx="24" cy="24" r="17" fill="none" stroke="url(#${g})" stroke-width="2.2"/>` +
    Array.from({length: 12}, (_, i) => `<rect x="23.1" y="5.2" width="1.8" height="3.6" rx=".9" fill="#C6A46A" transform="rotate(${i * 30} 24 24)"/>`).join("") +
    `</g>${star(24, 24, 9, `url(#${g})`)}${star(31, 16.5, 2.6, "#A5BCF7")}</svg>`; };
// The Vault.ai button: at the bottom right, above the tab bar, on every screen but Vault.ai itself
function fab(){
  if ($("va-fab")) return;
  document.body.insertAdjacentHTML("beforeend", `<a id="va-fab" class="va-fab" href="#vai" aria-label="Open Vault.ai">${logo()}</a>`);
  const sync = () => { $("va-fab").hidden = location.hash === "#vai"; };
  addEventListener("hashchange", sync); sync();
}
function start(){ fab(); addEventListener("hashchange", () => { if (location.hash === "#vai") render(); }); if (location.hash === "#vai") render(); }
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__vai = {answer, ask, period, searchOM, readManual, loadOM};
})();
