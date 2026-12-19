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
  const code = /\bcat (ii|iii)\b|\blvo\b/.test(q) ? "CAT" : (q.toUpperCase().match(/\b(LPC|OPC|PPC|IR|LOFT|CRM|DGR|SEP|CBT)\b/) || [])[0];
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

// ---- Your company manuals and documents, on this phone ----
// Each document is kept in IndexedDB: "d:<id>" holds its name and searchable paragraphs, "f:<id>" the PDF itself,
// so an answer can open the very page it quotes. Nothing here is uploaded.
const DB = "cv-vaultai", STORE = "om";
const idb = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idbDo = async (mode, fn) => { const db = await idb(); return new Promise((ok, no) => { const tx = db.transaction(STORE, mode), st = tx.objectStore(STORE), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); }); };
let OM = null; // [{id, name, added, pages, kind, chunks: [{p, t, l}], texts?}]
const loadOM = async () => {
  if (OM) return OM;
  try {
    const old = await idbDo("readonly", st => st.get("om"));
    if (old && old.chunks){ old.id = "m" + old.added.toString(36); old.kind = "old"; await idbDo("readwrite", st => { st.put(old, "d:" + old.id); return st.delete("om"); }); }
    OM = (await idbDo("readonly", st => st.getAll(IDBKeyRange.bound("d:", "d:\uffff")))) || [];
  } catch(e){ OM = []; }
  OM.sort((x, y) => x.added - y.added); return OM;
};
const STOPW = new Set("a an the of to in on for and or is are was be by with at as it this that what which who how does do say says about from under when can i my me we our any per shall should must may manual om".split(" "));
const terms = s => String(s).toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(w => w.length > 1 && !STOPW.has(w)).map(w => w.replace(/(ies)$/, "y").replace(/([^s])s$/, "$1"));
const SYN = {fuel: ["fuel"], diversion: ["alternate", "divert"], alternate: ["diversion"], rest: ["rest"], fdp: ["flight duty period"], minimum: ["min"], crosswind: ["wind"], tailwind: ["wind"], rvr: ["visibility"], lvo: ["low visibility", "cat"], mel: ["minimum equipment"], deice: ["de-icing", "anti-icing"]};
// The best paragraphs across every document: [{d (document), i (paragraph number), p, t}]
function searchOM(q, n = 3){
  const T = terms(q); if (!T.length || !OM || !OM.length) return [];
  const all = []; OM.forEach(d => d.chunks.forEach((c, i) => all.push({d, i, c})));
  const N = all.length, df = {}; for (const t of T) df[t] = all.reduce((k, x) => k + (x.c.l.includes(t) ? 1 : 0), 0);
  const phrase = q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
  return all.map(x => { const c = x.c; let s = 0; for (const t of T){ const k = c.l.split(t).length - 1; if (k) s += Math.log(1 + N / (1 + df[t])) * (1 + Math.log(k)); else for (const y of SYN[t] || []) if (c.l.includes(y)) s += 0.5; }
      const hits = T.filter(t => c.l.includes(t)).length; s *= hits / T.length; if (phrase.length > 8 && c.l.includes(phrase)) s *= 2; return {x, s}; })
    .filter(y => y.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(({x}) => ({d: x.d, i: x.i, p: x.c.p, t: x.c.t}));
}
const mark = (t, q) => { let h = esc(t); for (const w of terms(q).filter(w => w.length > 2)) h = h.replace(new RegExp("(" + w.replace(/[^a-z0-9]/g, "") + "[a-z]*)", "gi"), "<mark>$1</mark>"); return h; };
// One quoted paragraph, with a link that opens that page of the document
const hitCard = (c, q) => `<div class="va-card va-om"><div class="va-omh"><small class="va-pg">${OM.length > 1 ? esc(c.d.name) + " · " : ""}Page ${c.p}</small>` +
  `<button type="button" class="va-open" data-doc="${esc(c.d.id)}" data-p="${c.p}" data-i="${c.i}">Open page ${c.p} ›</button></div><p>${mark(c.t, q)}</p></div>`;
const docNames = () => OM.map(d => d.name);
async function manual(q){
  await loadOM();
  if (!OM.length) return p("You haven't added your company manual yet. Add it below (Add document) and I'll search it on this phone. It isn't uploaded anywhere.");
  const hits = searchOM(q);
  const where = OM.length === 1 ? `<b>${esc(OM[0].name)}</b>` : "your documents";
  if (!hits.length) return p(`I couldn't find that in ${where}. Try other words, for example "minimum fuel" or "crosswind limit".`);
  const from = [...new Set(hits.map(h => h.d.name))];
  return p(`From <b>${esc(from.join(", "))}</b>:`) + hits.map(c => hitCard(c, q)).join("") +
    `<small class="va-note">Quoted from your own copy on this phone. Tap <b>Open page</b> to read the whole page.</small>`;
}
const pdfLib = async () => {
  if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "lib/pdf.min.js"; s.onload = ok; s.onerror = () => no(new Error("The PDF reader could not load. Open the app once with internet, then try again.")); document.head.appendChild(s); });
  pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js"; return pdfjsLib;
};
async function readManual(file){
  const say = m => { const s = $("va-omst"); if (s) s.textContent = m; };
  let pages = [], kind = "txt";
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf"){
    kind = "pdf"; const doc = await (await pdfLib()).getDocument({data: await file.arrayBuffer()}).promise;
    for (let i = 1; i <= doc.numPages; i++){ if (i % 10 === 1) say(`Reading ${file.name}: page ${i} of ${doc.numPages}…`);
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
  if (!chunks.length) throw new Error(`No text could be read from ${file.name}. A scanned document (pictures of pages) can't be searched.`);
  chunks.forEach(c => c.l = c.t.toLowerCase());
  await loadOM();
  const name = file.name.replace(/\.[a-z]+$/i, ""), same = OM.find(d => d.name === name);
  const d = {id: same ? same.id : "m" + Date.now().toString(36), name, added: Date.now(), pages: pages.length, kind, chunks};
  if (kind === "txt") d.texts = pages;
  await idbDo("readwrite", st => { st.put(d, "d:" + d.id); return kind === "pdf" ? st.put(file, "f:" + d.id) : st.delete("f:" + d.id); });
  OM = OM.filter(x => x.id !== d.id).concat(d);
  return d;
}
async function removeDoc(id){ await idbDo("readwrite", st => { st.delete("d:" + id); return st.delete("f:" + id); }); OM = (OM || []).filter(d => d.id !== id); }

// ---- The page viewer: opens the quoted page, marks the paragraph, and lets you turn pages and zoom ----
let pv = null, pvS = null;
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
async function openPage(id, page, idx){
  await loadOM(); const d = OM.find(x => x.id === id);
  if (!pv){ pv = document.createElement("dialog"); pv.className = "bf-pv va-pv"; document.body.append(pv);
    pv.addEventListener("click", e => { const b = e.target.closest("[data-pv]");
      if (e.target === pv || b && b.dataset.pv === "x") return pv.close();
      if (!b || !pvS) return;
      if (b.dataset.pv === "prev" && pvS.page > 1) pvS.page--, pvS.idx = null;
      else if (b.dataset.pv === "next" && pvS.page < pvS.d.pages) pvS.page++, pvS.idx = null;
      else if (b.dataset.pv === "zin") pvS.zoom = Math.min(3, pvS.zoom + .5);
      else if (b.dataset.pv === "zout") pvS.zoom = Math.max(1, pvS.zoom - .5);
      else return;
      drawPage(); }); }
  if (!d){ pvS = null; pv.innerHTML = `<div class="bf-pvh"><b>Document</b><button type="button" class="pill" data-pv="x">Done</button></div><div class="bf-pvc"><p class="bf-sub">This document has been removed from this phone. Add it again to open its pages.</p></div>`; pv.showModal(); return; }
  pvS = {d, page: +page, idx: idx == null ? null : +idx, zoom: 1, pdf: null};
  pv.innerHTML = `<div class="bf-pvh"><b class="va-pvt"></b><button type="button" class="pill" data-pv="x">Done</button></div>` +
    `<div class="va-pvbar"><button type="button" class="pill" data-pv="prev" aria-label="Previous page">‹</button><span class="va-pvn"></span><button type="button" class="pill" data-pv="next" aria-label="Next page">›</button>` +
    `<span class="va-pvsp"></span><button type="button" class="pill" data-pv="zout" aria-label="Zoom out">−</button><button type="button" class="pill" data-pv="zin" aria-label="Zoom in">+</button></div><div class="bf-pvc va-pvc"></div>`;
  pv.showModal(); drawPage();
}
async function drawPage(){
  const S = pvS, {d} = S, box = pv.querySelector(".va-pvc");
  pv.querySelector(".va-pvt").textContent = d.name; pv.querySelector(".va-pvn").textContent = `Page ${S.page} of ${d.pages}`;
  const want = S.idx != null && d.chunks[S.idx] && d.chunks[S.idx].p === S.page ? d.chunks[S.idx].t : "";
  if (d.kind === "txt"){ const t = esc((d.texts || [])[S.page - 1] || ""); box.innerHTML = `<pre class="va-pvtxt">${want ? t.replace(esc(want.split(" — ").pop().slice(0, 60)), m => `<mark>${m}</mark>`) : t}</pre>`; return; }
  if (d.kind === "old"){ box.innerHTML = `<p class="bf-sub">This manual was added before pages could be opened. Remove it and add it again to read whole pages here.</p>` + (want ? `<div class="va-card va-om"><p>${esc(want)}</p></div>` : ""); return; }
  box.innerHTML = `<p class="bf-sub">Opening page ${S.page}…</p>`;
  try {
    if (!S.pdf){ const blob = await idbDo("readonly", st => st.get("f:" + d.id)); if (!blob) throw new Error("gone"); S.pdf = await (await pdfLib()).getDocument({data: await blob.arrayBuffer()}).promise; }
    if (pvS !== S) return;
    const pg = await S.pdf.getPage(S.page), vp0 = pg.getViewport({scale: 1});
    const w = (Math.min(innerWidth, 920) - 24) * S.zoom, scale = Math.min(4, w / vp0.width * (devicePixelRatio || 1)), vp = pg.getViewport({scale});
    const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; c.style.width = w + "px";
    await pg.render({canvasContext: c.getContext("2d"), viewport: vp}).promise;
    let top = null;
    if (want){ // mark the lines of the quoted paragraph
      const W = " " + norm(want) + " ", g = c.getContext("2d"), tc = await pg.getTextContent(); g.fillStyle = "rgba(255,214,10,.33)";
      for (const it of tc.items){ const n = norm(it.str); if (n.length < 6 || !W.includes(" " + n + " ")) continue;
        const [, , , dd, e, ff] = pdfjsLib.Util.transform(vp.transform, it.transform), h = Math.abs(dd), x0 = Math.max(0, e - 4), wd = it.width * scale + 8;
        g.fillRect(x0, ff - h - 2, wd, h + 6); if (top === null || ff - h < top) top = ff - h; } }
    if (pvS !== S || S.page !== pg.pageNumber) return;
    box.innerHTML = ""; box.append(c);
    if (top !== null) requestAnimationFrame(() => { pv.scrollTop = Math.max(0, top / (c.width / w) - 120); }); else pv.scrollTop = 0;
  } catch(e){ box.innerHTML = `<p class="bf-sub">${e.message === "gone" ? "The PDF isn't on this phone any more. Add the document again to open its pages." : "This page couldn't be shown."}</p>` + (want ? `<div class="va-card va-om"><p>${esc(want)}</p></div>` : ""); }
}

// ---- Pay and tax, from the salary screen and History ----
const inr = n => "₹" + Math.round(n || 0).toLocaleString("en-IN");
const lakh = n => n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} crore` : `₹${(n / 1e5).toFixed(2)} lakh`;
const payHist = () => { try { const a = JSON.parse(localStorage.getItem("aix-history") || "[]"); return Array.isArray(a) ? a.filter(h => h && h.m) : []; } catch(e){ return []; } };
const mLabel = m => { const [y, mo] = String(m).split("-"); return `${MON[+mo - 1]} ${y}`; };
const fyOf = d => d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; // Indian financial year starts in April
function nowPay(){ try { const A = window.__app; if (!A) return null; const x = A.calcFor(A.rank(), A.vals()[A.rank()], A.sub()); return x && x.chk && x.chk.ok ? x.r : null; } catch(e){ return null; } }
// New-regime tax on a year's salary: standard deduction, slabs, the 87A rebate (with marginal relief), surcharge and 4% cess
function newRegime(income){
  const t = Math.max(0, income - 75000), sl = [[4e5, 0], [8e5, .05], [12e5, .10], [16e5, .15], [20e5, .20], [24e5, .25], [Infinity, .30]];
  let tax = 0, lo = 0; for (const [hi, r] of sl){ if (t > lo) tax += (Math.min(t, hi) - lo) * r; lo = hi; }
  if (t <= 12e5) tax = 0; else tax = Math.min(tax, t - 12e5);
  const sc = t > 2e7 ? .25 : t > 1e7 ? .15 : t > 5e6 ? .10 : 0;
  return {taxable: t, tax: Math.round(tax * (1 + sc) * 1.04)};
}
function oldRegime(income, ded){
  const t = Math.max(0, income - 50000 - ded); let tax = 0;
  if (t > 25e4) tax += (Math.min(t, 5e5) - 25e4) * .05; if (t > 5e5) tax += (Math.min(t, 1e6) - 5e5) * .2; if (t > 1e6) tax += (t - 1e6) * .3;
  if (t <= 5e5) tax = 0; const sc = t > 5e7 ? .37 : t > 2e7 ? .25 : t > 1e7 ? .15 : t > 5e6 ? .10 : 0;
  return {taxable: t, tax: Math.round(tax * (1 + sc) * 1.04)};
}
function myTax(q){
  const H = payHist(), cur = nowPay(), fy = fyOf(new Date());
  const inFy = H.filter(h => { const [y, m] = h.m.split("-").map(Number); return fyOf(new Date(y, m - 1, 1)) === fy; });
  const avg = inFy.length ? inFy.reduce((t, h) => t + (h.gross || 0), 0) / inFy.length : H.length ? H.slice(-3).reduce((t, h) => t + (h.gross || 0), 0) / Math.min(3, H.length) : cur ? cur.gross : 0;
  if (!avg) return p(`I need your salary first. Fill in this month on the ${link("#calc", "Salary screen")} or save a month to History, and I'll work out your tax.`);
  const year = avg * 12, N = newRegime(year), O = oldRegime(year, 150000 + 25000), better = N.tax <= O.tax ? "new" : "old";
  let out = "";
  if (inFy.length){ const tx = inFy.reduce((t, h) => t + (h.taxA || 0), 0), gr = inFy.reduce((t, h) => t + (h.gross || 0), 0);
    out += p(`So far this financial year (FY ${fy}-${String(fy + 1).slice(2)}), from ${inFy.length} month${inFy.length === 1 ? "" : "s"} in History:`) +
      card("", [["Gross", inr(gr)], ["Tax (CrewVault estimate)", inr(tx)], ["Take-home", inr(gr - tx)], ["Last saved", `${mLabel(inFy[inFy.length - 1].m)}: tax ${inr(inFy[inFy.length - 1].taxA)}`]]); }
  else if (cur) out += p("This month on the Salary screen:") + card("", [["Gross", inr(cur.gross)], [`Tax at ${cur.tax}%`, inr(cur.taxA)], ["Take-home", inr(cur.net)]]);
  out += p(`At about <b>${inr(avg)}</b> gross a month (<b>${lakh(year)}</b> a year), your income tax for the year would be roughly:`) +
    card("", [["New regime", `<span class="va-big">${inr(N.tax)}</span> <small>(${(N.tax / year * 100).toFixed(1)}% of gross)</small>`], ["Old regime", `${inr(O.tax)} <small>with ₹1.5 lakh 80C and ₹25,000 80D</small>`], ["Per month (new)", inr(N.tax / 12)]],
      `The ${better} regime looks lower for you${better === "old" ? ", if you really have those deductions" : ""}. Employer NPS (up to 14% of basic) lowers it further in the new regime.`) +
    `<small class="va-note">An estimate on salary only, with cess and surcharge. Your Form 16 and a CA's working are what count. The Salary screen uses a flat ${cur ? cur.tax : "tax"}% you can change.</small>`;
  return out;
}
function pay(q){
  const H = payHist(), cur = nowPay(), P = period(q);
  if (P && !/this month/.test(q)){ const L = H.filter(h => { const [y, m] = h.m.split("-").map(Number); const d = new Date(y, m - 1, 1); return d >= new Date(P.a.getFullYear(), P.a.getMonth(), 1) && d <= P.b; });
    if (!L.length) return p(`No months saved in History for ${esc(P.label)}. ${link("#history", "Open History")}`);
    const S = k => L.reduce((t, h) => t + (h[k] || 0), 0);
    return p(`From History for <b>${esc(P.label)}</b>:`) + card("", L.map(h => [mLabel(h.m), `${inr(h.net)} <small>take-home · ${h.bh || 0} h</small>`]).concat(L.length > 1 ? [["Total take-home", `<span class="va-big">${inr(S("net"))}</span>`], ["Gross", inr(S("gross"))], ["Tax", inr(S("taxA"))]] : []));
  }
  if (!cur) return p(`Fill in this month on the ${link("#calc", "Salary screen")} and I'll tell you your pay.`);
  return p("This month on the Salary screen:") + card("", [["Take-home", `<span class="va-big">${inr(cur.net)}</span>`], ["Gross", inr(cur.gross)], ["Block hours", String(cur.bh)], [`Tax (${cur.tax}%)`, inr(cur.taxA)]]) +
    (H.length ? p(`Last saved month: ${esc(mLabel(H[H.length - 1].m))}, take-home ${inr(H[H.length - 1].net)}.`) : "") + link("#breakdown", "See the breakdown");
}
function docs(q){
  const D = window.__docs; let L = []; try { L = D ? D.load() : []; } catch(e){}
  if (!L.length) return p(`You haven't added documents yet. ${link("#docs", "Add your licence, medical and other documents")} and I'll keep track of their expiry.`);
  const w = q.match(/\b(medical|licen[cs]e|passport|rtr|frtol|elp|aep|ir|lpc|opc|visa|crm|dgr|sep)\b/);
  let l = L.map(o => Object.assign({}, o, {st: D.status(o)})); if (w) l = l.filter(o => (o.name + " " + (o.type || "")).toLowerCase().includes(w[1].slice(0, 5)));
  l.sort((a, b) => (a.st.days == null ? 1e9 : a.st.days) - (b.st.days == null ? 1e9 : b.st.days));
  if (!l.length) return p(`I couldn't find ${esc(w[1])} in your documents. ${link("#docs", "Open Documents")}`);
  return p(w ? "Here it is:" : "Your documents, soonest first:") + card("", l.slice(0, 10).map(o => [esc(o.name), `${o.expires ? esc(ddY(new Date(o.expires))) : "-"}<br><small class="${o.st.k === "exp" || o.st.k === "due" ? "va-bad" : ""}">${esc(o.st.txt)}</small>`])) + link("#docs", "Open Documents");
}

// ---- Built-in know-how (vaultkb.js), with your manual's own words when you've added it ----
async function know(raw, hit){
  let out = hit.html; await loadOM();
  if (OM.length){ const m = searchOM(raw, 2); if (m.length) out += p(`<b>From ${esc([...new Set(m.map(c => c.d.name))].join(", "))}:</b>`) + m.map(c => hitCard(c, raw)).join(""); }
  return out;
}

// ---- Reading the question: spelling, follow-ups, which answer ----
const VOC = ["roster","hours","layover","layovers","simulator","training","logbook","captain","officer","standby","deadhead","legal","limits","limit","taxes","salary","medical","licence","license","manual","crosswind","minimum","minima","approach","category","schedule","tomorrow","yesterday","flight","flights","duties","month","crew","pilot","weather","expiry","expire","regime","income","document","documents","take-home","earnings","next","week","fuel","visibility","autoland","contingency","reserve","alternate","landing","takeoff","today","sectors","night"];
function lev(a, b){ const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; const d = Array.from({length: m + 1}, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
const fix = q => q.replace(/[a-z]{5,}/g, w => { if (VOC.includes(w)) return w; let best = null, bd = 9; for (const v of VOC){ const x = lev(w, v); if (x < bd){ bd = x; best = v; } } return bd <= (w.length > 7 ? 2 : 1) ? best : w; })
  .replace(/\bcat\s*(?:-|\s)?(3|iii)\b/g, "cat iii").replace(/\bcat\s*(?:-|\s)?(2|ii)\b/g, "cat ii").replace(/\btaxs?\b/g, "tax");
const PERIOD_RE = /\b(today|tomorrow|yesterday|this|last|next|previous|past|coming)\s+(month|week|year|\d+\s*days?)\b|\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(january|february|march|april|june|july|august|september|october|november|december)\b|\b(today|tomorrow|yesterday)\b/g;
let last = null; // the previous question, for "and last month?"
const followUp = q => { const t = q.trim(); if (!last) return null;
  if (/^(and|what about|how about|same for|also|for)\b/.test(t) || (t.split(" ").length <= 4 && period(q) && t.replace(PERIOD_RE, "").replace(/\b(and|what|about|how|for|in|the|of)\b/g, "").trim().length < 3))
    return " " + last.replace(PERIOD_RE, " ") + " " + t.replace(/^(and|what about|how about|same for|also|for)\b/, "") + " ";
  return null; };
const MINE = /\b(my|me|mine|am i|i am|im|i'm|do i|did i|have i|will i|i have|i fly|i flew|i'll)\b/;
function learn(raw){ // a question Vault.ai couldn't answer: only the words of the question are sent, so it can learn (names are taken out)
  try { const t = String(raw).replace(/\b(with|capt|captain|fo|f\/o|officer|mr|ms|mrs)\s+([a-z]+(\s+[a-z]+)?)/gi, "$1 [name]").replace(/(?!^)\b[A-Z][a-z]{2,}\b/g, "[name]");
    window.AppReport && window.AppReport.error("vaultai", {message: "Vault.ai couldn't answer: " + t.slice(0, 160)}); } catch(e){}
}

const HELLO = /^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/;
async function route(q, raw){
  const kb = window.__vaikb ? window.__vaikb.find(q) : null, mine = MINE.test(q);
  if (HELLO.test(q.trim()) && q.trim().split(" ").length <= 3) return p(`Hello${myName() ? " " + esc(myName().split(" ")[0]) : ""}! What would you like to know? Your next duty, hours, FDTL, crew, pay and tax, documents, or something from the manual.`);
  if (kb && kb.id === "app") return kb.html;
  if (/\b(om|om-?[a-d]|manual|manuals|fcom|fctm|qrh|sop|sops|circular|document says|according to|what does .* say)\b/.test(q)){ await loadOM(); if (OM.length && searchOM(raw).length || !kb) return manual(raw); }
  if (/\b(weather|metar|taf|forecast|visibility at|fog)\b/.test(q) && !/\b(read|decode|what is a|whats a|what's a|mean)\b/.test(q))
    return p(`For live weather, open a flight on your ${link("#roster", "Roster")} and tap <b>Weather</b>: it shows the METAR and TAF for both airports at your times, decoded. Ask me "how do I read a METAR" for the codes.`);
  // pay, tax and documents
  if (/\b(tax|taxes|tds|income tax|regime|itr|form 16)\b/.test(q)) return mine || /\b(how much|estimate|this year|pay)\b/.test(q) && !/\b(slab|rule|rate|how does)\b/.test(q) ? myTax(q) : know(raw, kb || window.__vaikb.find("tax regime"));
  if (/\b(salary|take-?home|earnings?|pay|paid|net pay|gross)\b/.test(q) && !/\b(rule|how is)\b/.test(q)) return pay(q);
  if (/\b(medical|licen[cs]e|passport|expir\w*|documents?|valid|validity|renew\w*)\b/.test(q) && !/\b(cat|lvo)\b/.test(q)) return docs(q);
  // rules and know-how (unless it's about your own roster)
  if (kb && (!mine || ["cat", "lvto", "fuel", "metar", "crosswind"].includes(kb.id)) && !/\b(next|when is|this month|last month|upcoming)\b/.test(q)) return know(raw, kb);
  if (/\b(crosswind|tailwind|rvr|decision height|minima|contingency|diversion|holding|mel|cdl|de-?ic|anti-?ic|stabili[sz]ed|go-?around|callouts?|approach ban|procedure|policy|sop)\b/.test(q)) return manual(raw);
  // your own data
  if (/\b(fdtl|legal|limits?|fdp|duty time|duty period|rest|how much .*left|can i fly|over the limit|cumulative)\b/.test(q)) return fdtl(q);
  if (/\b(who|fly with|flew with|flying with|crew|captain|copilot|co-pilot|first officer|fo|pilots?)\b/.test(q)) return crew(q);
  if (/\b(hotel|layovers?|night ?stops?|staying|stay)\b/.test(q)) return layovers(q);
  if (/\b(sims?|simulator|training|trainings|checks?|lpc|opc|ppc|cat ii|cat iii|cat2_3|instruct|trg|crm|dgr|sep)\b/.test(q)) return sims(q);
  if (/\b(logbook|pic|career|total time|night hours|vt-?[a-z]{3})\b/.test(q)) return logbook(q);
  if (/\b(hours|flown|block|sod|deadhead|how much .*fl|how many hours|flying time|flight time)\b/.test(q)) return hours(q);
  if (/\b(how many times|last time|been to|when .* (to|in))\b/.test(q)){ const a = places(q); if (a) return a; }
  if (/\b(next|upcoming|tomorrow|today|duty|duties|roster|off|leave|standby|schedule|when is|what.*on)\b/.test(q) || period(q)) return duties(q);
  if (kb) return know(raw, kb);
  const a = places(q); if (a) return a;
  await loadOM(); if (OM.length){ const r = await manual(raw); if (!/couldn't find/.test(r)) return r; }
  return null;
}
async function answer(raw){
  let q = fix(" " + raw.toLowerCase().replace(/[?!,]/g, " ").replace(/\s+/g, " ") + " ");
  const f = followUp(q); if (f) q = f;
  const a = await route(q, raw);
  if (a){ last = q; return a; }
  learn(raw);
  return p("I don't know that one yet, and I've noted it so I can learn it. Meanwhile I can help with your roster, hours, FDTL, crew, sims and training, pay and tax, documents, logbook, rules like CAT II/III and fuel, and your company manual.");
}

// ---- The screen ----
const SUGGEST = ["What's my next duty?", "Am I legal for my next flight?", "How much tax will I pay this year?", "Who's my crew on my next flight?", "When is my next sim?", "CAT III minima on the B737", "Hours this month", "When does my medical expire?", "Layovers this month", "Fuel policy"];
const HKEY = "cv-vai-chat";
const hist = () => { try { return JSON.parse(sessionStorage.getItem(HKEY) || "[]"); } catch(e){ return []; } };
function bubble(who, html){ const box = $("va-log"); box.insertAdjacentHTML("beforeend", `<div class="va-msg va-${who}">${who === "ai" ? `<span class="va-av">${logo()}</span>` : ""}<div class="va-b">${html}</div></div>`); box.lastElementChild.scrollIntoView({block: "end", behavior: "smooth"}); }
async function ask(text){
  text = String(text || "").trim().slice(0, 300); if (!text) return;
  bubble("me", esc(text)); const h = hist(); h.push(["me", esc(text)]);
  let a; try { a = await answer(text); } catch(e){ a = p("Something went wrong working that out: " + esc(e.message || e)); }
  bubble("ai", a); h.push(["ai", a]); try { sessionStorage.setItem(HKEY, JSON.stringify(h.slice(-40))); } catch(e){}
}
async function omState(){ await loadOM(); const s = $("va-omst"), L = $("va-omlist"); if (!s) return;
  s.textContent = OM.length ? "Kept on this phone only, never uploaded. Answers link to the page they come from." : "Add your company's manuals and documents (PDF), for example OM-A, OM-B, SOPs or circulars. They're read and kept on this phone, never uploaded, and answers open the page they quote.";
  if (L) L.innerHTML = OM.map(d => `<div class="va-doc"><div><b>${esc(d.name)}</b><small>${d.pages} page${d.pages === 1 ? "" : "s"} · added ${ddY(new Date(d.added))}</small></div>` +
    `<button type="button" class="va-open" data-doc="${esc(d.id)}" data-p="1">Open</button><button type="button" class="va-rm" data-rm="${esc(d.id)}" aria-label="Remove ${esc(d.name)}">Remove</button></div>`).join(""); }
function render(){
  const v = $("v-vai"); if (!v || v.dataset.ready) return; v.dataset.ready = "1";
  const box = $("va-log"), h = hist();
  if (h.length) h.forEach(([w, x]) => bubble(w, x));
  else bubble("ai", p(`Hi${myName() ? " " + esc(myName().split(" ")[0]) : ""}, I'm <b>Vault.ai</b>. Ask me anything about your roster, hours, FDTL, sims and training, layovers, the pilots you fly with, your logbook or your company manual.`) + `<small class="va-note">Answers are worked out on this phone from what you have saved. Only a question I can't answer is sent, just its words without names, so I can learn it.</small>`);
  $("va-sug").innerHTML = SUGGEST.map(s => `<button type="button" class="va-chip">${esc(s)}</button>`).join("");
  $("va-sug").addEventListener("click", e => { const b = e.target.closest(".va-chip"); if (b) ask(b.textContent); });
  $("va-form").addEventListener("submit", e => { e.preventDefault(); const i = $("va-in"); const t = i.value; i.value = ""; ask(t); });
  $("va-omfile").addEventListener("change", async e => { const fs = [...e.target.files]; e.target.value = ""; if (!fs.length) return;
    const done = [];
    for (const f of fs){ try { done.push(await readManual(f)); } catch(err){ $("va-omst").textContent = err.message || String(err); return; } }
    omState(); bubble("ai", p(`Added ${done.map(m => `<b>${esc(m.name)}</b> (${m.pages} pages)`).join(", ")}. Ask me anything from ${done.length > 1 ? "them" : "it"}, and I'll show the page it's on.`)); });
  $("va-omlist").addEventListener("click", async e => { const b = e.target.closest("[data-rm]"); if (!b) return; const d = OM.find(x => x.id === b.dataset.rm);
    if (!d || !confirm(`Remove ${d.name} from this phone?`)) return; try { await removeDoc(d.id); } catch(err){} omState(); });
  v.addEventListener("click", e => { const b = e.target.closest(".va-open"); if (b) openPage(b.dataset.doc, b.dataset.p, b.dataset.i); });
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
window.__vai = {answer, ask, period, searchOM, readManual, loadOM, openPage, removeDoc};
})();
