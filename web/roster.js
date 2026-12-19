// Import from a CAE Crew Access "Schedule Summary" PDF.
// The file is read on the device only; nothing is uploaded or stored.
(() => {
const $ = id => document.getElementById(id);
// Hide or show a part of the page; a part missing from an older copy of the page is skipped, not a crash.
const hid = (id, v) => { const el = $(id); if (el) el.hidden = v; };
const txt = (id, v) => { const el = $(id); if (el) el.textContent = v; };
const MON = {January:0,February:1,March:2,April:3,May:4,June:5,July:6,August:7,September:8,October:9,November:10,December:11};
const DATE = /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/;
const TIME = /(\d{1,2})\s*:\s*(\d{2})\s*-\s*(\d{1,2})\s*:\s*(\d{2})(\s*\+\s*1)?/;
const CATS = {block:"Block", sod:"SOD", trg:"Training", lay:"Layover", intl:"International"};
// Indian airports. A stay at any other station is an international layover.
const INDIA = new Set(("AGR AGX AIP AJL AMD ATQ AYJ BBI BDQ BEK BEP BHJ BHO BHU BKB BLR BOM BUP CBD CCJ CCU CDP CJB CNN COH COK DBR DED DEL DGH DHM DIB DIU DMU GAU GAY GBI GDB GOI GOP GOX GWL HBX HDD HDO HGI HJR HSR HSS HYD IDR IMF ISK IXA IXB IXC IXD IXE IXG IXH IXI IXJ IXK IXL IXM IXN IXP IXQ IXR IXS IXT IXU IXV IXW IXY IXZ JAI JDH JGA JGB JLG JLR JRG JRH JSA KBK KJB KLH KNU KQH KTU KUU LDA LKO LUH MAA MOH MYQ MZU NAG NDC NMB NMI NVY PAB PAT PBD PGH PNQ PNY PUT PYB PYG RAJ RDP REW RJA RMD RPR RQY RRK RUP SAG SDW SHL SLV SSE STV SXR SXV TCR TEI TEZ TIR TJV TNI TRV TRZ UDR VDY VGA VNS VTZ WGC ZER").split(" "));
const isIndia = s => !s || INDIA.has(s);
// Off, standby and leave: listed like the roster, but not paid. Reserve is shown as Standby.
const OFFW = /^(Off|Day Off|Standby|Reserve|Leave|W-OFF|GOFF)$/i;
const offItem = (word, code) => { code = (code || "").trim();
  const w = /^(Reserve|Standby)$/i.test(word) ? "Standby" : /Leave/i.test(word) || /^(PL|SL|CL|EL|UCL|ML|LWP)$/i.test(code) ? "Leave" : "Off"; return {kind:"off", name: w + (code && code.toUpperCase() !== w.toUpperCase() ? " (" + code + ")" : ""), route:"", role:"", instr:false, codes:[], stn:"", cat:"none"}; };
// A trainer rostered as FO with an instructor code is the captain of a training flight, flying from the FO seat.
const fromFOseat = e => e.role === "FO" && !!e.instr;
const roleShort = e => /^DH/.test(e.role || "") ? "Deadhead" : fromFOseat(e) ? "CP (FO seat)" : e.role || "";
// The role on a flight; a deadhead (DHP, DH, DEADHEAD, PAX, POSITIONING) is shown as DHP.
// Aircraft type and registration, when the roster shows them: an Indian registration (VT-ABC / VTABC), a labelled field
// ("Aircraft: 7M8", "A/C Type: B38M", "Reg: VT-BXO", "Tail: VTBXO") or an aircraft type code such as 7M8, B38M, B738, 32N.
const AC_NAMES = {"7M8":"B737-8", "B38M":"B737-8", "738":"B737-800", "73H":"B737-800", "B738":"B737-800", "32N":"A320neo", "A20N":"A320neo",
  "320":"A320", "A320":"A320", "321":"A321", "A321":"A321", "32Q":"A321neo", "A21N":"A321neo", "319":"A319", "A319":"A319",
  "77W":"B777-300ER", "B77W":"B777-300ER", "77L":"B777-200LR", "B77L":"B777-200LR", "788":"B787-8", "B788":"B787-8", "789":"B787-9", "B789":"B787-9", "359":"A350-900", "A359":"A350-900", "351":"A350-1000", "A35K":"A350-1000"};
function acInfo(text, labelledOnly){
  const t = String(text || ""), o = {};
  const reg = t.match(/\b(?:Reg(?:istration)?|Tail(?:\s*No\.?)?|A\/C\s*Reg)\s*[:.]?\s*(VT-?[A-Z]{3})\b/i) || (!labelledOnly || /\bVT-[A-Z]{3}\b/.test(t)) && t.match(/\b(VT-?[A-Z]{3})\b/);
  if (reg) o.reg = reg[1].toUpperCase().replace(/^VT-?/, "VT-");
  const lab = t.match(/\b(?:A\/C(?:\s*Type)?|AC\s*Type|Aircraft(?:\s*Type)?|Equipment|Equip|Fleet|Type)\s*[:.]\s*([A-Z0-9][A-Z0-9-]{1,9})\b/i);
  const code = lab ? lab[1].toUpperCase() : !labelledOnly && (t.match(/\b(7M8|B38M|B738|73H|32N|A20N|32Q|A21N|A319|A320|A321|B77W|77W|B77L|B788|B789|A359|A35K)\b/) || [])[1];
  if (code && /\d/.test(code) && !/^VT/.test(code)) o.ac = AC_NAMES[code] || code;
  return o;
}
const roleOf = r => !r ? "" : /^(DH|DEADHEAD|PAX|POSITIONING)/i.test(r) ? "DHP" : r.length > 4 ? "" : r;
// An off, standby or leave lasting more than one day is shown on each day it covers, as on the roster.
function offDays(e, startMin, mins, day0){ // day0: the local date it starts; startMin: minutes after midnight
  const n = Math.max(1, Math.ceil((startMin + mins) / 1440)), out = [];
  for (let k = 0; k < n; k++){ const d = new Date(day0.getFullYear(), day0.getMonth(), day0.getDate() + k);
    out.push(Object.assign({}, e, {date: d, start: k ? d : e.start, mins: k ? 0 : e.mins})); }
  return out;
}
// A flight number: an airline code with at least one letter (IX, AI, 6E, G8) and the number.
const FNUM = /^(?:[A-Z][A-Z0-9]|\d[A-Z])\s?\d{1,4}[A-Z]?$/;
const DAY = 864e5;
const utcDay = t => new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); // flights count on their UTC date
// Times read as the local clock at a station: Indian stations are 5:30 ahead of UTC. Abroad the offset isn't known,
// which is fine for layovers because arrival and departure at one station use the same clock.
const wall = (y, mo, d, h, mi, stn, plusDays = 0) => new Date(Date.UTC(y, mo, d + plusDays, h, mi) - (INDIA.has(stn) ? 330 : 0) * 60000);
// AIX pay rules: flights (including OB) and simulator duties count as block hours (simulator briefings don't);
// deadhead (DHP/DH) counts as SOD hours; any flight with training planned on it
// (whatever role it shows, since roles can be wrong) and instructor simulator duties also count towards the training allowance; hotels away from base are layovers.
function rules(ev){
  ev = withStays(ev);
  for (const e of ev){
    const brief = /BRFG|BRIEF/i.test(e.name); // simulator briefings are not block hours
    const dh = /^DH/.test(e.role || ""), sim = !brief && (/SIM/i.test(e.name) || (e.codes || []).some(c => /SIM|FFS/i.test(c)));
    if (e.kind === "stay") e.f = {lay: !e.intl, intl: e.intl};
    else if (e.kind === "hotel") e.f = {lay: e.cat === "lay" && !e.intl, intl: e.cat === "lay" && !!e.intl};
    else if (e.kind === "flight"){ e.f = {block: !dh, sod: dh, trg: !dh && (e.instr || !!e.trn || (e.codes || []).length > 0)};
      e.fixed = fixedFor(e); if (!e.basisUser || e.fixed == null) e.basis = e.fixed != null ? "fixed" : "actual"; } // by default as per the list
    else if (e.kind === "off") e.f = {}; // off, standby and leave: shown as on the roster, not paid
    else e.f = {block: sim, trg: sim || !!e.instr}; // every simulator duty counts as training by default; untick any you didn't instruct
    if (e.fu && e.kind !== "stay") Object.assign(e.f, e.fu); // ticks the pilot changed (import screen or Roster tab)
  }
  return ev;
}

// Fixed block payment: from the list's start date, a sector on the company list is paid at its fixed block time;
// any other sector is paid at the actual block time.
const FB = window.FIXED_BLOCK || {sectors: {}, from: "9999"};
const routeKey = e => (e.route || "").replace("–", "-");
const aiKey = e => { const n = (e.name || "").replace(/\s/g, "").match(/^AI(\d{1,4})[A-Z]?$/i); return n ? "AI" + n[1].padStart(4, "0") + " " + routeKey(e) : null; };
const otherAirline = e => { const c = (e.name || "").match(/^([A-Z][A-Z0-9]|\d[A-Z])\s?\d/); return !!c && c[1] !== "IX" && c[1] !== "AI"; };
// AI flights: Air India list only; IX flights: IX list; other airlines (deadheads): actual block
const listedFor = e => { const k = aiKey(e); return k ? (FB.ai || {})[k] : otherAirline(e) ? undefined : FB.sectors[routeKey(e)]; };
function fixedFor(e){ const m = listedFor(e); return m != null && ymd(e.date) >= FB.from ? m : null; }
const paid = e => e.kind === "flight" && e.basis === "fixed" && e.fixed != null ? e.fixed : e.mins; // minutes that count for pay

// Layovers worked out from the flights:
// a stay away from base of 6 hours or more (from arrival to the next departure) is a layover.
// Domestic: take 1:15 off the stay (60 min before duty, 15 after), then one night for each started 24 hours, at least one;
// each night counts in the month it falls in. International: full days, and the last part-day pays 30% up to 6 hours,
// 70% up to 12 hours and 100% over that, with at least one full day; the whole stay counts in the month of arrival.
const dest = e => (e.route || "").split("–")[1] || "", orig = e => (e.route || "").split("–")[0] || "";
function nightsFor(mins){ return Math.max(1, Math.ceil((mins - 75) / 1440)); }
function intlDays(mins){ const full = Math.floor(mins / 1440), r = mins - full * 1440;
  return Math.max(1, Math.round((full + (r <= 0 ? 0 : r <= 360 ? 0.3 : r <= 720 ? 0.7 : 1)) * 10) / 10); } // a stay up to 24 hours is one full day
function guessBase(fl){
  const c = {};
  fl.forEach((f, i) => {
    const p = fl[i - 1], n = fl[i + 1];
    if (!p || f.start - p.arr > 10 * 36e5) c[orig(f)] = (c[orig(f)] || 0) + 1;
    if (!n || n.start - f.arr > 10 * 36e5) c[dest(f)] = (c[dest(f)] || 0) + 1;
  });
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}
function withStays(ev){
  const keep = ev.filter(e => e.kind !== "stay");
  const fl = keep.filter(e => e.kind === "flight" && e.start && e.arr && dest(e)).sort((a, b) => a.start - b.start);
  const base = ev.base || guessBase(fl), stays = [];
  for (let i = 0; i + 1 < fl.length; i++){
    const a = fl[i], b = fl[i + 1], x = dest(a);
    if (x !== orig(b) || x === base) continue;
    const mins = Math.round((b.start - a.arr) / 60000);
    if (mins < 360 || mins > 45 * 1440) continue;
    const intl = !isIndia(x), date = utcDay(a.arr);
    stays.push({kind:"stay", stn:x, intl, start:a.arr, arr:a.arr, dep:b.start, mins, date, name:"Layover", route:"", role:"", codes:[], instr:false,
      nights: intl ? 0 : nightsFor(mins), days: intl ? intlDays(mins) : 0});
  }
  // A hotel the flights already account for is shown as the stay instead. Hotels at base don't count.
  const out = keep.filter(e => !(e.kind === "hotel" && stays.some(s => +e.date >= +s.date - DAY && +e.date <= +utcDay(s.dep))));
  for (const e of out) if (e.kind === "hotel"){ if (base && e.stn === base) e.cat = "none"; e.intl = !!e.stn && !isIndia(e.stn); }
  const all = [...out, ...stays].sort((a, b) => (a.start || a.date) - (b.start || b.date) || +a.date - +b.date);
  all.forEach((e, i) => e.id = i);
  for (const k of ["unread", "raw", "source", "kept", "first", "last"]) all[k] = ev[k];
  all.base = base;
  return all;
}
let events = [];

function loadReader(){
  if (window.pdfjsLib) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "lib/pdf.min.js"; s.onload = ok;
    s.onerror = () => no(new Error("The PDF reader could not load. Open the app once with internet, then try again."));
    document.head.appendChild(s);
  });
}

// Rebuild text lines from the PDF by grouping words that sit on the same baseline.
async function pdfLines(buf){
  await loadReader();
  pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
  const doc = await pdfjsLib.getDocument({data: buf}).promise;
  const out = []; out.rows = []; // rows keep each word's position, for the newer Schedule Summary layout
  for (let p = 1; p <= doc.numPages; p++){
    const tc = await (await doc.getPage(p)).getTextContent();
    const rows = [];
    for (const it of tc.items){
      if (!it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let r = rows.find(r => Math.abs(r.y - y) < 3);
      if (!r){ r = {y, items: []}; rows.push(r); }
      r.items.push({x, s: it.str});
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows){ r.items.sort((a, b) => a.x - b.x); out.push(r.items.map(i => i.s).join("  ").replace(/\s+/g, " ").trim()); out.rows.push({p, y: r.y, items: r.items}); }
  }
  return out;
}

function parse(lines){
  let pendRep = null; // a Report line's time, kept with the next duty
  let date = null; const ev = [], bases = {};
  for (const l of lines){
    const d = l.match(DATE);
    if (d && /Local time|^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(l)){ date = new Date(+d[3], MON[d[2]], +d[1]); continue; }
    if (!date) continue;
    const t = l.match(TIME); if (!t) continue;
    const name = l.slice(0, t.index).trim(), rest = l.slice(t.index + t[0].length);
    let mins = (+t[3]*60 + +t[4]) - (+t[1]*60 + +t[2]);
    if (t[5] || mins < 0) mins += 1440;
    const stn = (rest.match(/\b[A-Z]{3}\b/) || [""])[0];
    if (/^Report\b/i.test(name)){ bases[stn] = (bases[stn] || 0) + 1; pendRep = wall(date.getFullYear(), date.getMonth(), date.getDate(), +t[1], +t[2], stn); continue; }
    if (/^Release\b/i.test(name)){ const lf = ev[ev.length - 1]; if (lf && (lf.kind === "flight" || lf.kind === "ground"))
      lf.rel = wall(date.getFullYear(), date.getMonth(), date.getDate(), +t[3], +t[4], stn, t[5] || (+t[3]*60 + +t[4]) < (+t[1]*60 + +t[2]) ? 1 : 0); continue; }
    const ft = l.match(/Flight\s*Time:?\s*(\d+)\s*:\s*(\d{2})/i);
    const instr = /\binstructor\b/i.test(rest), trn = /\b(trainee|training|check|LIFUS|line\s*training)\b/i.test(rest.replace(/Flight\s*Time.*/i, ""));
    const route = rest.match(/\b([A-Z]{3})\s*-\s*([A-Z]{3})\b/);
    const role = route ? roleOf((rest.slice(route.index + route[0].length).match(/^\s+([A-Z]{2,})\b/) || [])[1]) : "";
    const e = {date, name, stn, instr, trn, role, codes: [], route: route ? route[1] + "–" + route[2] : "", time: `${t[1]}:${t[2]}–${t[3]}:${t[4]}${t[5] ? " +1" : ""}`};
    if (ft){ e.kind = "flight"; e.mins = +ft[1]*60 + +ft[2]; e.cat = "block";
      if (route){ const Y = date.getFullYear(), M = date.getMonth(), D = date.getDate();
        e.start = wall(Y, M, D, +t[1], +t[2], route[1]);
        e.arr = wall(Y, M, D, +t[3], +t[4], route[2], t[5] || (+t[3]*60 + +t[4]) < (+t[1]*60 + +t[2]) ? 1 : 0);
        e.date = utcDay(e.start); } }
    else if (route && FNUM.test(name)){ // a flight with no flight time, such as a deadhead
      const Y = date.getFullYear(), M = date.getMonth(), D = date.getDate();
      Object.assign(e, {kind:"flight", mins, cat:"block", name: name.replace(/\s/g, ""), start: wall(Y, M, D, +t[1], +t[2], route[1])});
      e.arr = new Date(+e.start + mins * 60000); e.date = utcDay(e.start);
      if (!/^DH/.test(role) && /\b(DHP|DH|DEADHEAD|POSITIONING)\b/i.test(rest)) e.role = "DHP"; }
    else if (/^Ground\b/i.test(name)){ e.kind = "ground"; e.mins = mins; e.cat = instr ? "trg" : "none"; }
    else if (/^Hotel\b/i.test(name)){ e.kind = "hotel"; e.mins = 0; e.cat = "lay"; }
    else if (OFFW.test(name.replace(/\s*\(.*$/, ""))){ Object.assign(e, offItem(name.replace(/\s*\(.*$/, ""), (name.match(/\(([^)]+)\)/) || [])[1]), {mins}); }
    else continue;
    if (e.kind === "off"){ for (const o of offDays(e, +t[1]*60 + +t[2], mins, date)) ev.push(o); continue; }
    if (pendRep && (e.kind === "flight" || e.kind === "ground")){ if (!e.start || (e.start - pendRep >= 0 && e.start - pendRep < 5 * 36e5)) e.rep = pendRep; pendRep = null; }
    e.id = ev.length; ev.push(e);
  }
  const base = Object.entries(bases).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const e of ev) if (e.kind === "hotel" && e.stn === base) e.cat = "none";
  ev.sort((a, b) => +a.date - +b.date); ev.forEach((e, i) => e.id = i);
  if (base) ev.base = base;
  return ev;
}

// Newer Crew Access Schedule Summary PDF ("All activities times are in their local time", with crew lists).
// Read by column: the duty name on the left, then times, station or route, details and codes.
// For a flight that has flown, the actual times (in brackets) and the Flight Time are used, as in the calendar file.
// The crew on each flight is kept on this device only, to show in the flight's details.
// Crew Access month calendar PDF (the ↓ button on the calendar: "December 2026", a column for each weekday).
// It lists duties with scheduled times (local), but no crew and no flight times. Read by column: each day's box holds
// lines like "IX1046 DEL 07:49 ~ 09:57 IXR", "SIM_DUTY DEL 23:00 ~ DEL" (ends next day), "W-OFF", "PL", "Report 06:05 DEL".
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKDAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const isCAcal = lines => /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/.test(lines[0] || "")
  && WEEKDAYS.every(w => (lines[1] || "").includes(w));
function parseCAcal(rows){
  const all = rows.flatMap(r => r.items.map(i => ({x: i.x, y: r.y, p: r.p, s: i.s.trim()}))).filter(i => i.s);
  const title = all.map(i => i.s).join(" ").match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/);
  if (!title) return [];
  const M0 = MONTHS.indexOf(title[1]), Y0 = +title[2];
  const heads = WEEKDAYS.map(w => all.find(i => i.s === w)).filter(Boolean).map(i => i.x).sort((a, b) => a - b);
  if (heads.length !== 7) return [];
  const colOf = x => { let c = 0; for (let k = 0; k < 7; k++) if (x >= heads[k] - 6) c = k; return c; };
  const headY = all.find(i => i.s === "Monday").y;
  // Lines in each column, top to bottom (fragments on the same height joined left to right)
  const days = []; // {date, lines}
  for (let c = 0; c < 7; c++){
    const its = all.filter(i => i.y < headY - 2 && colOf(i.x) === c).sort((a, b) => a.p - b.p || b.y - a.y || a.x - b.x);
    const lines = [];
    for (const i of its){ const l = lines[lines.length - 1];
      if (l && l.p === i.p && Math.abs(l.y - i.y) < 3) l.parts.push(i); else lines.push({p: i.p, y: i.y, parts: [i]}); }
    let day = null;
    for (const l of lines){
      const t = l.parts.sort((a, b) => a.x - b.x).map(i => i.s).join(" ").replace(/\s+/g, " ").trim();
      const d = t.match(/^(?:(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+)?(\d{1,2})$/);
      if (d){ let m = M0, y = Y0;
        if (d[1]){ m = MONTHS.findIndex(n => n.startsWith(d[1])); if (m > M0 + 6) y--; else if (m < M0 - 6) y++; }
        day = {date: new Date(y, m, +d[2]), lines: []}; days.push(day); continue; }
      if (!day) continue;
      if (/^~/.test(t) && day.lines.length) day.lines[day.lines.length - 1] += " " + t; else day.lines.push(t);
    }
  }
  days.sort((a, b) => a.date - b.date);
  // Each line: name, then [station] [time] [~ [time] [station]]
  const items = [], unread = [];
  for (const d of days) for (const l of d.lines){
    const [left, right] = l.split(/\s*~\s*/); const tok = left.split(" "), name = tok.shift();
    const tm = s => { const m = (s || "").match(/\b(\d{1,2}):(\d{2})\b/); return m ? +m[1] * 60 + +m[2] : null; };
    const st = s => ((s || "").match(/\b([A-Z]{3})\b/) || [])[1] || "";
    const it = {day: d.date, name, raw: l, tilde: right !== undefined, from: st(tok.join(" ")), s: tm(tok.join(" ")), e: tm(right), to: st(right)};
    if (!it.tilde && it.s != null && !it.from) it.from = st(tok.join(" ").replace(/\d{1,2}:\d{2}/, ""));
    items.push(it);
  }
  // Join a duty that runs on: one with "~" and no end time, then whole days of it, then its "~ end" on a later day
  const D = 864e5, dayN = t => Math.round(t / D);
  const joined = [];
  for (let k = 0; k < items.length; k++){ const it = items[k];
    if (it.done) continue;
    if (it.tilde && it.s != null && it.e == null){
      let end = null, lastDay = it.day;
      for (let j = k + 1; j < items.length; j++){ const n = items[j];
        if (n.done || n.name !== it.name) continue;
        if (dayN(n.day) - dayN(lastDay) > 1) break;
        if (!n.tilde && n.s == null){ n.done = true; lastDay = n.day; continue; }           // a whole day of it
        if (n.tilde && n.s == null && n.e != null){ n.done = true; end = {day: n.day, e: n.e, to: n.to}; break; } // where it ends
        break; }
      const endDay = end ? end.day : new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1);
      joined.push(Object.assign({}, it, {endDay, e: end ? end.e : 0, to: (end && end.to) || it.to || it.from}));
    } else if (it.tilde && it.s == null && it.e != null){   // ends here, started before this calendar: from midnight
      if (k === 0 || dayN(it.day) === dayN(items[0].day)) continue; // its start is on a calendar not read here; that month's import has it
      joined.push(Object.assign({}, it, {s: 0, endDay: it.day}));
    } else if (!it.tilde && it.s == null){                   // a whole day (PL, W-OFF): from midnight; days off are joined with the next days, leave is a day each
      let lastDay = it.day;
      if (!/^(PL|SL|CL|EL|UCL|ML|LWP|LEAVE)$/i.test(it.name)) for (let j = k + 1; j < items.length; j++){ const n = items[j];
        if (n.done || n.name !== it.name || n.tilde || n.s != null) continue;
        if (dayN(n.day) - dayN(lastDay) !== 1) break; n.done = true; lastDay = n.day; }
      joined.push(Object.assign({}, it, {s: 0, e: 0, endDay: new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1)}));
    } else joined.push(Object.assign({}, it, {endDay: it.day, e: it.e == null ? it.s : it.e}));
  }
  // To CrewVault items, as the Schedule Summary reader makes them
  let calRep = null;
  const ev = [], bases = {}, hm2 = m => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  for (const j of joined){
    const Y = j.day.getFullYear(), Mo = j.day.getMonth(), Dd = j.day.getDate();
    const plus = dayN(j.endDay) - dayN(j.day), mins = plus * 1440 + j.e - j.s;
    const time = hm2(j.s) + "–" + hm2(j.e) + (plus === 1 ? " +1" : plus > 1 ? " +" + plus : "");
    const base = {date: j.day, name: j.name, stn: j.from || j.to, instr: false, trn: false, role: "", codes: [], route: "", time};
    if (/^Report$/i.test(j.name)){ if (j.from) bases[j.from] = (bases[j.from] || 0) + 1; if (j.s != null) calRep = wall(Y, Mo, Dd, Math.floor(j.s / 60), j.s % 60, j.from || j.to); continue; }
    if (/^Release$/i.test(j.name)){ const lf = ev[ev.length - 1]; if (lf && (lf.kind === "flight" || lf.kind === "ground") && j.e != null) lf.rel = wall(Y, Mo, Dd, Math.floor(j.e / 60) % 24, j.e % 60, j.from || j.to, plus + Math.floor(j.e / 1440)); continue; }
    const takeRep = e => { if (calRep && (!e.start || (e.start - calRep >= 0 && e.start - calRep < 5 * 36e5))) e.rep = calRep; calRep = null; };
    if (FNUM.test(j.name) && j.from && j.to){
      const e = Object.assign(base, {kind: "flight", cat: "block", mins, route: j.from + "–" + j.to, name: j.name.replace(/\s/g, "")});
      e.start = wall(Y, Mo, Dd, Math.floor(j.s / 60), j.s % 60, j.from);
      e.arr = wall(Y, Mo, Dd, Math.floor(j.e / 60), j.e % 60, j.to, plus); e.date = utcDay(e.start);
      takeRep(e); e.id = ev.length; ev.push(e); continue; }
    const at = wall(Y, Mo, Dd, Math.floor(j.s / 60), j.s % 60, j.from || j.to || "DEL"); // when it starts (a day with no station: Indian time), as the Schedule Summary gives it
    if (/^Hotel$/i.test(j.name)){ const e2 = Object.assign(base, {kind: "hotel", mins: 0, cat: "lay", start: at, date: utcDay(at)}); e2.id = ev.length; ev.push(e2); continue; }
    const offWord = /^(PL|SL|CL|EL|UCL|ML|LWP|LEAVE)$/i.test(j.name) ? "Leave" : /SBY|STBY|STANDBY|RESERVE|^RES/i.test(j.name) ? "Standby" : OFFW.test(j.name) || /OFF$/i.test(j.name) ? "Off" : null;
    if (offWord){ const o = Object.assign(base, offItem(offWord, j.name), {date: j.day, mins, time, start: at});
      for (const x of offDays(o, j.s, mins, j.day)) ev.push(x); continue; }
    if (j.s != null && mins > 0){ const g = Object.assign(base, {kind: "ground", name: "Ground (" + j.name + ")", mins, cat: "none", start: at, date: utcDay(at)}); takeRep(g); g.id = ev.length; ev.push(g); continue; } // SIM_DUTY, classroom and other timed duties
    unread.push(j.raw);
  }
  const b = Object.entries(bases).sort((a, c) => c[1] - a[1])[0]?.[0];
  for (const e of ev) if (e.kind === "hotel" && e.stn === b) e.cat = "none";
  ev.sort((a, c) => +a.date - +c.date); ev.forEach((e, i) => e.id = i);
  if (b) ev.base = b;
  if (unread.length) ev.unread = unread;
  ev.source = "cacal";
  return ev;
}
// Crew Access's own data (read in the test app's sign-in browser): every activity with its type, airports,
// scheduled and actual times, seat and trainings, and for each flight its cockpit crew (name, rank, staff number,
// pilot in command). Only that is passed here: no other personal details. Cabin crew are dropped before this.
function parseCAE(d){
  const ev = [], unread = [], loc = s => { const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return m ? {y: +m[1], mo: +m[2] - 1, d: +m[3], h: +m[4], mi: +m[5]} : null; };
  const T = s => { const t = s ? new Date(s) : null; return t && !isNaN(t) ? t : null; };
  const two = n => String(n).padStart(2, "0"), clock = L => L ? two(L.h) + ":" + two(L.mi) : "";
  for (const a of d.acts || []){
    const s = T(a.s), e = T(a.e); if (!s || !e){ unread.push((a.type || "?") + " | no times"); continue; }
    const Ls = loc(a.sl), Le = loc(a.el), day = Ls ? new Date(Ls.y, Ls.mo, Ls.d) : utcDay(s);
    const plus = Ls && Le ? Math.round((new Date(Le.y, Le.mo, Le.d) - day) / 864e5) : 0;
    const time = Ls && Le ? clock(Ls) + "–" + clock(Le) + (plus ? " +" + plus : "") : "";
    const tr = a.tr || [], codes = [...new Set(tr.map(t => t.code).filter(Boolean))];
    const instr = tr.some(t => /instruct|examin|trainer|evaluat|check.?pilot/i.test(t.role || ""));
    const type = String(a.type || "").toUpperCase(), all = [a.type, a.act, a.sub, a.desc].join(" ").toUpperCase();
    const mins = Math.max(0, Math.round((e - s) / 60000));
    if (a.fn){ // a flight: actual times once flown, else scheduled
      const as = T(a.as), ae = T(a.ae), flown = as && ae && ae <= Date.now() && ae > as;
      const st = flown ? as : s, en = flown ? ae : e;
      const dh = /\b(DH|DHD|DHP|DEADHEAD|PAX|POSITIONING)\b|DEADHEAD/.test(all);
      const f = {kind: "flight", name: String(a.al || "IX") + String(a.fn).replace(/^0+/, ""), route: a.from + "–" + a.to, stn: a.from, start: st, arr: en,
        date: utcDay(st), mins: Math.round((en - st) / 60000), role: dh ? "DHP" : roleOf(a.pos), instr, trn: codes.length > 0, codes, cat: "block", time};
      if (a.ac || a.reg){ const ai = acInfo(`Aircraft: ${a.ac || ""} Reg: ${a.reg || ""}`); if (ai.ac || a.ac) f.ac = ai.ac || String(a.ac); if (ai.reg || a.reg) f.reg = ai.reg || String(a.reg).toUpperCase(); }
      if (a.crew && a.crew.length) f.crew = {cockpit: a.crew.map(c => Object.assign({pos: (c.rank || "") + (c.pic ? " · PIC" : ""), name: c.name || "", staff: c.staff || ""}, c.pic ? {pic: true} : {}, c.me ? {me: true} : {}, c.dh ? {dh: true} : {}))};
      ev.push(f); continue; }
    if (!type && /CHECK/.test(all)) continue;
    const offWord = /^(PL|SL|CL|EL|UCL|ML|LWP|LEAVE|PRIV)\b|LEAVE/.test(type) ? "Leave" : /SBY|STBY|STANDBY|RESERVE|^RES$|^RSV/.test(type) ? "Standby" : /OFF\b|^OFF|^DO$|W-?OFF/.test(type) ? "Off" : null;
    if (offWord){ const o = Object.assign(offItem(offWord, /^W-?OFF$|^OFF$/.test(type) ? "" : a.type), {date: day, start: Ls ? new Date(Ls.y, Ls.mo, Ls.d, Ls.h, Ls.mi) : s, stn: a.from || "", mins, time}); // starts at its own time (a standby from 18:45), not at midnight
      for (const x of offDays(o, Ls ? Ls.h * 60 + Ls.mi : 0, mins, day)) ev.push(x); continue; }
    if (/HOTEL|HTL|LAYOVER/.test(all)){ ev.push({kind: "hotel", name: "Hotel", stn: a.from || a.to || "", mins: 0, cat: "lay", date: day, time, codes: [], instr: false, role: "", route: ""}); continue; }
    if (/REPORT|RELEASE|CHECK|^REST$/.test(type) || /^(CHECK|REST)\b/.test(String(a.act || "").toUpperCase())) continue; // check-in, release and rest periods aren't items
    if (mins > 0){ ev.push({kind: "ground", name: a.type || a.desc || "Duty", stn: a.from || "", mins, cat: "none", date: day, time, codes, instr, role: "", route: "", trn: codes.length > 0}); continue; }
    unread.push(type + " | " + time);
  }
  for (const e of ev) if (e.kind === "hotel" && e.stn === d.base) e.cat = "none";
  ev.sort((a, b) => +a.date - +b.date || +(a.start || a.date) - +(b.start || b.date)); ev.forEach((e, i) => e.id = i);
  if (d.base) ev.base = d.base;
  if (unread.length) ev.unread = unread;
  ev.source = "crewaccess";
  return ev;
}
function loadCAE(d){ try { events = rules(parseCAE(d)); } catch(err){ events = []; $("rmsg").textContent = "Couldn't read Crew Access's data: " + (err.message || err); render(); return; } finish([], "crew access"); }
const isCA2 = lines => /All activities times are in their local time/i.test(lines.join(" ")) && /Check-In|Position:/.test(lines.join(" "));
function parseCA2(rows){
  const col = (r, a, b) => r ? r.items.filter(i => i.x >= a && i.x < b).map(i => i.s).join(" ").replace(/\s+/g, " ").trim() : "";
  const T2 = /(\d{1,2}):(\d{2})(?:\s*\/\s*\+\s*(\d))?\s*-\s*(\d{1,2}):(\d{2})(?:\s*\/\s*\+\s*(\d))?/;
  const HDR = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+(\d{1,2})(?:st|nd|rd|th)?\s+([A-Z][a-z]{2})[a-z]*\s+(\d{4})\s*(?:\(([A-Z]{3})\))?/;
  const ROLEW = /^([A-Z0-9][A-Z0-9_]*)\s+-\s+([A-Za-z]+)$/;
  rows = rows.filter(r => !/^(https?:|Page \d+ of)/.test(col(r, 0, 999)) && !/^Page \d+ of/.test(col(r, 400, 999)));
  const ev = [], bases = {}; let day = null, dayStn = "", last = null, table = null;
  const span = (r, ref) => { const t = col(r, 170, 300).match(T2); if (!t) return null;
    const Y = ref.getFullYear(), M = ref.getMonth(), D = ref.getDate();
    const s0 = +t[1]*60 + +t[2] + (+t[3] || 0) * 1440; let e0 = +t[4]*60 + +t[5] + (+t[6] || 0) * 1440; if (e0 < s0) e0 += 1440;
    return {t, s0, mins: e0 - s0, Y, M, D, plusS: +t[3] || 0, plusE: Math.floor(e0 / 1440)}; };
  const codeNear = i => { for (let j = i; j <= i + 2 && j < rows.length; j++){ const t = col(rows[j], 490, 999);
    if (/Code:/.test(t)){ const v = t.replace(/.*Code:\s*/, "").trim(); return v || col(rows[j + 1], 490, 999).split(" ")[0]; } } return ""; };
  for (let i = 0; i < rows.length; i++){
    const r = rows[i], lab = col(r, 0, 170), all = col(r, 0, 999);
    const h = col(r, 0, 300).match(HDR);
    if (h && r.items[0].x < 50){ day = new Date(+h[3], MON3[h[2]], +h[1]); dayStn = h[4] || ""; table = null; continue; }
    if (r.items[0].x < 50) { table = null; continue; } // the duty period line, page heading and the like
    if (!day) continue;
    // crew lists
    const tb = col(r, 170, 300).match(/^(COCKPIT|CABIN) CREW/);
    if (tb && last && last.kind === "flight"){ // only the pilots are kept; the cabin crew list is read past and dropped
      last.crew = last.crew || {cockpit: []}; table = {list: tb[1] === "COCKPIT" ? last.crew.cockpit : [], pilots: tb[1] === "COCKPIT", frags: [], members: []};
      if (table.pilots) last._tables = (last._tables || []).concat(table); continue; }
    if (table && (!lab || /^Crew On Flight/.test(lab)) && !T2.test(col(r, 170, 300))){
      const num = r.items.find(x => x.x >= 170 && x.x < 200 && /^\d+$/.test(x.s)), pos = col(r, 200, 285), nm = col(r, 285, 425);
      if (/^#/.test(col(r, 170, 200))) continue; // column headings
      const sid = table.pilots ? (col(r, 425, 510).match(/^\d{5,10}$/) || [""])[0] : ""; // pilots' staff number, to match a phone directory later
      if (num && /^[A-Z]{1,4}$/.test(pos)) table.members.push({p: r.p, y: r.y, pos, sid, parts: nm ? [{p: r.p, y: r.y, s: nm}] : []});
      else if (nm && !col(r, 170, 285)) table.frags.push({p: r.p, y: r.y, s: nm});
      continue;
    }
    table = null;
    // training codes: "SLF - Instructor", "3_LDGS737 - instructor"
    const cw = col(r, 395, 490).match(ROLEW);
    if (cw && last && (last.kind === "flight" || last.kind === "ground")){ if (!last.codes.includes(cw[1])) last.codes.push(cw[1]);
      if (/^instructor$/i.test(cw[2])) last.instr = true; else if (/^(trainee|student|check|training)$/i.test(cw[2])) last.trn = true; continue; }
    if (!lab || /^(Training\(S\)|Crew On Flight|Activity)/.test(lab)) continue;
    const name = lab.replace(/^([A-Z0-9]{2})\s+(\d{1,4}[A-Z]?)$/, "$1$2");
    const route = col(r, 300, 395).match(/^([A-Z]{3})\s*>\s*([A-Z]{3})$/);
    if (/^Check-In$/i.test(name)){ const st = col(r, 300, 395); if (/^[A-Z]{3}$/.test(st)) bases[st] = (bases[st] || 0) + 1; last = null; continue; }
    if (/^Release$/i.test(name)){ last = null; continue; }
    if (FNUM.test(name) && route){
      // scheduled times are on this row or the row above; actual times in brackets on the row below
      const near = [rows[i - 1], r, rows[i + 1]].filter(x => x && x.p === r.p);
      const act = near.find(x => /^\(/.test(col(x, 170, 300)) && T2.test(col(x, 170, 300)));
      const tRow = act || (T2.test(col(r, 170, 300)) ? r : near.find(x => x !== r && T2.test(col(x, 170, 300)) && !col(x, 0, 170)));
      const sp = tRow && span(tRow, day); if (!sp) continue;
      const ftm = near.map(x => col(x, 490, 999).match(/(\d+)\s*h\s*(\d+)\s*m/)).find(Boolean);
      const role = roleOf((col(r, 395, 490).match(/Position:\s*([A-Z]+)/) || [])[1]);
      const start = wall(sp.Y, sp.M, sp.D, +sp.t[1], +sp.t[2], route[1], sp.plusS);
      const mins = ftm ? +ftm[1]*60 + +ftm[2] : sp.mins;
      last = {kind:"flight", name, route: route[1] + "–" + route[2], role, start, arr: new Date(+start + sp.mins * 60000), date: utcDay(start), mins, cat:"block", instr:false, codes:[], stn: route[1]};
      Object.assign(last, acInfo(near.map(x => col(x, 395, 999)).join("  ")));
      ev.push(last); continue;
    }
    const sp = span(r, day); if (!sp){ last = null; continue; }
    const st = col(r, 300, 395).match(/^[A-Z]{3}$/), stn = st ? st[0] : dayStn;
    const start = wall(sp.Y, sp.M, sp.D, +sp.t[1], +sp.t[2], stn, sp.plusS);
    if (/^Ground$/i.test(name)){ const code = codeNear(i) || "GROUND";
      last = {kind:"ground", name: "Ground (" + code + ")", start, date: utcDay(start), mins: sp.mins, cat:"none", instr:false, codes:[], route:"", role:"", stn}; ev.push(last); continue; }
    if (/^Hotel$/i.test(name)){ last = null; ev.push({kind:"hotel", name:"Hotel", start, date: utcDay(start), mins:0, cat:"lay", instr:false, codes:[], route:"", role:"", stn: dayStn || stn}); continue; }
    if (OFFW.test(name)){ last = null; const e = Object.assign(offItem(name, codeNear(i)), {mins: sp.mins, start, date: new Date(sp.Y, sp.M, sp.D + sp.plusS)});
      for (const o of offDays(e, +sp.t[1]*60 + +sp.t[2], sp.mins, e.date)) ev.push(o); continue; }
    last = null;
  }
  // put each crew member's name together (a long name wraps onto the lines above and below its number)
  for (const e of ev) if (e._tables){
    for (const t of e._tables){
      for (const f of t.frags){ const m = t.members.filter(m => m.p === f.p).sort((a, b) => Math.abs(a.y - f.y) - Math.abs(b.y - f.y))[0]; if (m && Math.abs(m.y - f.y) < 24) m.parts.push(f); }
      for (const m of t.members){ const txt = m.parts.sort((a, b) => a.p - b.p || b.y - a.y).map(x => x.s).join(" ").replace(/\s+/g, " ").trim();
        t.list.push(Object.assign(m.sid ? {sid: m.sid} : {}, {pos: m.pos, name: txt.replace(/\s*\(DH[A-Z]*\)\s*/i, " ").replace(/^[.,\s]+/, "").trim(), dh: /\(DH[A-Z]*\)/i.test(txt)})); } // (DHP), (DHUP): travelling as deadhead
    }
    delete e._tables;
  }
  for (const e of ev) if (e.kind === "ground"){ e.cat = e.instr ? "trg" : "none"; }
  const base = Object.entries(bases).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const e of ev) if (e.kind === "hotel" && e.stn === base) e.cat = "none";
  ev.sort((a, b) => (a.start || a.date) - (b.start || b.date) || +a.date - +b.date); ev.forEach((e, k) => e.id = k);
  if (base) ev.base = base;
  ev.source = "summary";
  return ev;
}

// Crew Access calendar export (.ics). Times inside are UTC; dates shown are local.
const MON3 = {Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
function parseICS(text){
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const ev = [], unread = [], raw = [], checkin = {};
  // A flight line: optional airline code, number, times (with optional A/E marks or +days), route, role.
  const FL = /^(?:([A-Z][A-Z0-9]|\d[A-Z])\s?)?(\d{1,4}[A-Z]?)\s+(\d{1,2}):(\d{2})[A-Z]?\s+(\d{1,2}):(\d{2})[A-Z]?(?:\s*\/?\+(\d))?\s+([A-Z]{3})\s*(?:-|–|→)\s*([A-Z]{3})\b\s*([A-Z]{2,})?/;
  for (const block of unfolded.split("BEGIN:VEVENT").slice(1)){
    const before = ev.length;
    const sum = ((block.match(/^SUMMARY:(.*)$/m) || [])[1] || "").trim();
    const desc = ((block.match(/^DESCRIPTION:(.*)$/m) || [])[1] || "")
      .replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
    let day = null, last = null;
    const at = (h, m) => new Date(Date.UTC(day[0], day[1], day[2], h, m));
    for (const raw of desc.split("\n")){
      const l = raw.trim();
      const d = l.match(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+(\d{1,2})\s+([A-Z][a-z]{2})\s+(\d{4})$/);
      if (d){ day = [+d[3], MON3[d[2]], +d[1]]; continue; }
      if (!day) continue;
      const ci = l.match(/^Check-in\s+\d{1,2}:\d{2}\s+([A-Z]{3})\b/); if (ci) checkin[ci[1]] = (checkin[ci[1]] || 0) + 1;
      const tr = l.match(/^trainings:\s*(?:\d{1,2}:\d{2}\s+\d{1,2}:\d{2}\s+)?([A-Z0-9_\-]+)(?:\s+(instructor)\b)?/i);
      const extra = !tr && last && l.match(/^\d{1,2}:\d{2}\s+\d{1,2}:\d{2}\s+([A-Z0-9_\-]+)(?:\s+(instructor)\b)?/i);
      if ((tr || extra) && last){ const m = tr || extra; if (m[2]) last.instr = true; if (!last.codes.includes(m[1])) last.codes.push(m[1]); continue; }
      const f = l.match(FL);
      if (!f && last && last.kind === "flight"){ const a = acInfo(l, true); if (a.ac || a.reg){ Object.assign(last, a); continue; } }
      if (!f && /\b[A-Z]{3}\s*(?:-|–|→)\s*[A-Z]{3}\b/.test(l) && /\d{1,2}:\d{2}/.test(l)) unread.push(sum + " | " + l);
      if (f){
        let mins = (+f[5]*60 + +f[6]) - (+f[3]*60 + +f[4]) + (f[7] ? 1440 * +f[7] : 0);
        if (mins < 0) mins += 1440;
        last = {start: at(+f[3], +f[4]), arr: new Date(+at(+f[3], +f[4]) + mins * 60000), kind:"flight", name:(f[1] || "IX") + f[2], route: f[8] + "–" + f[9], role: roleOf(f[10]), mins, instr:false, codes:[], stn: f[8], cat:"block"};
        Object.assign(last, acInfo(l.replace(/^.*?[A-Z]{3}\s*(?:-|–|→)\s*[A-Z]{3}\b/, "")));
        if (f[10] === "VT") last.role = ""; // that was the start of a registration, not a role
        ev.push(last); continue;
      }
      const t = l.match(/^(\S+)\s+(\d{1,2}):(\d{2})\s+(\d{1,2}):(\d{2})(?:\/\+(\d))?\s*(.*)$/);
      if (!t) continue;
      const start = at(+t[2], +t[3]);
      let mins = (+t[4]*60 + +t[5]) - (+t[2]*60 + +t[3]) + (t[6] ? 1440 * +t[6] : 0);
      if (mins < 0) mins += 1440;
      const rest = t[7], route = rest.match(/^([A-Z]{3})\s*-\s*([A-Z]{3})\s*([A-Z]{2,})?/);
      last = null;
      if (/^\d{2,4}[A-Z]?$/.test(t[1]) && route){
        last = {start, arr: new Date(+start + mins * 60000), kind:"flight", name:"IX" + t[1], route: route[1] + "–" + route[2], role: roleOf(route[3]), mins, instr:false, codes:[], stn: route[1]};
        last.cat = "block";
      } else if (/^Ground$/i.test(t[1])){
        last = {start, kind:"ground", name:"Ground (" + (((rest.match(/\b([A-Z][A-Z0-9_]*DUTY|[A-Z][A-Z0-9_]{2,})\s*$/) || [])[1]) || "GROUND") + ")", route:"", role:"", mins, instr:false, codes:[], stn:(rest.match(/^[A-Z]{3}/) || [""])[0]};
      } else if (/^Hotel$/i.test(t[1])){
        last = {start, kind:"hotel", name:"Hotel", route:"", role:"", mins:0, instr:false, codes:[], stn:(sum.match(/\(([A-Z]{3})\)/) || [, ""])[1], cat:"lay"};
      } else if (OFFW.test(t[1])){ // dated by the local day it starts
        last = Object.assign(offItem(t[1], (rest.match(/([A-Z][A-Z0-9_\-]*)\s*$/) || [])[1]), {start, mins, utc:false});
      }
      if (last && last.kind === "off"){ const s = last.start, d0 = new Date(s.getFullYear(), s.getMonth(), s.getDate());
        // the "/+1" after an off time counts local days, so use the calendar entry's own end where it is just this off
        const end = /^(OFF|LEAVE|STANDBY|RESERVE)\b/i.test(sum) && icsTime((block.match(/^DTEND[^:]*:(.*)$/m) || [])[1]);
        const len = end && end > s ? Math.round((end - s) / 60000) : mins;
        for (const o of offDays(last, s.getHours() * 60 + s.getMinutes(), len, d0)) ev.push(o); last = null; continue; }
      if (last) ev.push(last);
    }
    // A flying duty where no flight could be read: keep its text so the pilot can send it for support.
    // An entry the CAE reader didn't understand (for example a flight written as its own event):
    // read it with the general calendar reader instead.
    const dtype = (desc.match(/Duty Type:\s*([A-Z0-9_\-]+)/i) || [, ""])[1];
    if (ev.length === before && !/\b(OFF|W-OFF|LEAVE|PL|STANDBY|T?SBY\d*|RESERVE|check.?in|check.?out|day off|report|release)\b/i.test(sum + " " + dtype)){
      const g = parseGenericICS("BEGIN:VEVENT" + block);
      for (const e of g) ev.push(e);
      const dt = ((block.match(/^DTSTART[^:]*:(.*)$/m) || [])[1] || "") + " to " + ((block.match(/^DTEND[^:]*:(.*)$/m) || [])[1] || "");
      raw.push((g.length ? "[read] " : "[NOT READ] ") + sum + " | " + dt + "\n" + desc.trim());
      if (!g.length) unread.push(sum + " | " + dt);
      continue;
    }
    if (/^FLY\b/i.test(sum)){
      raw.push(sum + "\n" + desc.trim());
      if (!ev.slice(before).some(e => e.kind === "flight") && !unread.some(u => u.startsWith(sum + " | "))) unread.push(sum + "\n" + desc.trim());
    }
  }
  ev.sort((a, b) => a.start - b.start);
  ev.unread = unread; ev.raw = raw;
  const cb = Object.entries(checkin).sort((a, b) => b[1] - a[1])[0]; if (cb) ev.base = cb[0];
  ev.forEach((e, i) => { e.id = i; e.date = e.utc === false ? new Date(e.start.getFullYear(), e.start.getMonth(), e.start.getDate()) : utcDay(e.start); if (e.kind === "ground") e.cat = e.instr ? "trg" : "none"; });
  return ev;
}

// Any other calendar (for example AirRoster events synced to iCloud): one event per duty.
function icsTime(v){
  const m = (v || "").match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  return m[7] ? new Date(Date.UTC(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0)))
              : new Date(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0));
}
function parseGenericICS(text){
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const ev = [];
  const field = (b, k) => { const m = b.match(new RegExp("^" + k + "(?:;[^:\\n]*)?:(.*)$", "m")); return m ? m[1].replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim() : ""; };
  for (const b of unfolded.split("BEGIN:VEVENT").slice(1)){
    const sum = field(b, "SUMMARY"), desc = field(b, "DESCRIPTION"), all = sum + " " + desc;
    const st = icsTime(field(b, "DTSTART")), en = icsTime(field(b, "DTEND"));
    if (!st) continue;
    const mins = en ? Math.max(0, Math.round((en - st) / 60000)) : 0;
    const utc = /Z$/.test(field(b, "DTSTART"));
    const date = utc ? utcDay(st) : new Date(st.getFullYear(), st.getMonth(), st.getDate());
    const instr = /\binstructor\b/i.test(all);
    const pos = (desc.match(/Position:\s*([A-Z]{2,4})\b/i) || [])[1] || "";
    const dh = /^DH/i.test(pos) || /\b(DHP|DH|DEADHEAD|POSITIONING)\b/i.test(sum);
    const sby = /\b(T?SBY\d*|STANDBY|RESERVE)\b/i.test(all);
    const RT = /\b([A-Z]{3})\s*(?:-|–|→|to)\s*([A-Z]{3})\b/;
    const rt = sum.match(RT) || all.match(RT);
    const fnum = ((desc.match(/Flight Number:\s*([A-Z0-9]{2}\s?\d{1,4}[A-Z]?)/i) || [])[1] || (sum.match(/\b((?:[A-Z][A-Z0-9]|\d[A-Z])\s?\d{2,4}[A-Z]?|\d{3,4})\b/) || [])[1] || "").replace(/\s/g, "");
    const codes = [...desc.matchAll(/Training Code:\s*([A-Z0-9_\-]+)/gi)].map(m => m[1]);
    let e = null;
    if (/\b(hotel|layover)\b/i.test(sum)) e = {kind:"hotel", name:"Hotel", mins:0, cat:"lay", stn:(sum.match(/\(([A-Z]{3})\)/) || [, ""])[1]};
    else if (sby) e = offItem("Standby", (all.match(/\b(T?SBY\d*)\b/i) || [])[1]);
    else if (/\bleave\b/i.test(sum)) e = offItem("Leave", (sum.match(/\(([A-Z]{1,4})\)/) || [])[1]);
    else if (/\b(day off|off|w-off|goff)\b/i.test(sum)) e = offItem("Off", (sum.match(/\b(W-OFF|GOFF)\b/i) || [])[1]);
    else if (/\b(check.?in|check.?out|report|release)\b/i.test(sum)) e = null;
    else if (rt && (fnum || /\bflight\b/i.test(sum)) && !/\b(SIM|TRAINING|GROUND)\b/i.test(sum))
      e = Object.assign({kind:"flight", name: fnum || "Flight", route:rt[1] + "–" + rt[2], stn:rt[1], arr: en || new Date(+st + mins * 60000), role: dh ? (pos || "DHP") : pos, mins, cat:"block", instr: instr && !dh}, acInfo(desc));
    else if (/\b(SIM|SIM_DUTY|TRAINING|FFS)\b/i.test(sum)) e = {kind:"ground", name:"Ground (SIM_DUTY)", mins, instr: instr || /SIM/i.test(sum), assumed: !instr};
    if (!e) continue;
    ev.push(Object.assign({date, start: st, route:"", role:"", instr:false, codes, stn:""}, e));
  }
  ev.sort((a, b) => a.start - b.start);
  ev.forEach((e, i) => e.id = i);
  if (ev.some(e => e.assumed)) ev.source = "airroster";
  return ev;
}
const readICS = text => { const a = parseICS(text); return a.length ? a : parseGenericICS(text); };

// AirRoster roster PDF (an unofficial reader of CAE Crew Access). Times are local (LT).
// It doesn't say which duties were instructed, so simulator duties are assumed to be instructor duties.
function parseAR(lines){
  const ev = []; let day = null, dutyStart = null, last = null;
  for (const l of lines){
    const h = l.match(/^([A-Z][A-Z ]*?)\s*·\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2})\s+([A-Z][a-z]{2})\s+(\d{4})\s+(\d{1,2}):(\d{2})/);
    if (h){ day = [+h[4], MON3[h[3]], +h[2]]; dutyStart = +h[5]*60 + +h[6]; last = null; continue; }
    if (!day) continue;
    const c = l.match(/^◦\s*(.+?)(?:\s+—\s+Venue.*)?$/);
    if (c && last && last.kind !== "hotel"){ const n = c[1].trim(); if (n && !last.codes.includes(n)) last.codes.push(n); continue; }
    const t = l.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})\s+(?!UTC\b)(?:LT\s+)?(\S.*)$/);
    if (!t) continue;
    const s0 = +t[1]*60 + +t[2]; let mins = (+t[3]*60 + +t[4]) - s0; if (mins < 0) mins += 1440;
    const date = new Date(day[0], day[1], day[2] + (s0 < dutyStart ? 1 : 0));
    const rest = t[5]; last = null;
    const f = rest.match(/^([A-Z0-9]{2}\d{1,4}[A-Z]?)\b.*?([A-Z]{3})\s*→\s*([A-Z]{3})\b(.*?)(?:(\d{1,2}):(\d{2}):\d{2})?\s*$/);
    if (f){
      const dh = /\b(DHP|DH|DEADHEAD|POSITIONING)\b/i.test(rest);
      const e0 = +t[3]*60 + +t[4], Y = date.getFullYear(), M = date.getMonth(), D = date.getDate(), start = wall(Y, M, D, +t[1], +t[2], f[2]);
      last = {date: utcDay(start), start, arr: wall(Y, M, D, +t[3], +t[4], f[3], e0 < s0 ? 1 : 0), kind:"flight", name:f[1], route:f[2] + "–" + f[3], role: dh ? "DHP" : "", mins: f[5] != null ? +f[5]*60 + +f[6] : mins, instr:false, codes:[], stn:f[2], cat:"block"};
      Object.assign(last, acInfo(rest));
    } else if (/^TRAINING\b/i.test(rest)){
      const code = (rest.match(/·\s*([A-Z][A-Z0-9_]+)\s*·/) || [, "TRAINING"])[1];
      last = {date, kind:"ground", name:"Ground (" + code + ")", route:"", role:"", mins, instr: /SIM/i.test(code), assumed:true, codes:[], stn:""};
    } else if (/^(OFF|DAY OFF|STANDBY|RESERVE|LEAVE)\b/i.test(rest)){
      const w = rest.match(/^(OFF|DAY OFF|STANDBY|RESERVE|LEAVE)\b/i)[1];
      last = Object.assign(offItem(/OFF/i.test(w) ? "Off" : w, (rest.match(/·\s*([A-Z][A-Z0-9_\-]*)/) || [])[1]), {date, mins});
    } else if (/^HOTEL\b/i.test(rest)){
      last = {date, kind:"hotel", name:"Hotel", route:"", role:"", mins:0, instr:false, codes:[], stn:"", cat:"lay"};
    }
    if (last) ev.push(last);
  }
  ev.sort((a, b) => +a.date - +b.date); ev.forEach((e, i) => e.id = i);
  ev.source = "airroster";
  return ev;
}

// Other crew portals (IndiGo iCrew and similar AIMS-style pages): the page's text is read line by line.
// A flight is a line with a flight number, two stations and two times, in any of the usual layouts:
//   "13Dec 6E 2133 DEL 0545 BOM 0800", "6E2133 DEL-BOM 05:45-08:00", "Sun 13 Dec 2026  6E 2133  DEL 05:45  BOM 08:00".
// The date is taken from the line, or from the last date line above it. Times are the local clock (as wall()),
// or UTC when written with Z/UTC. Only flights are read: other duties stay as they are on the portal.
const STOPW = new Set("MON TUE WED THU FRI SAT SUN JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC UTC GMT LCL STD STA ATD ATA ETD ETA DEP ARR BLK OFF DHD POS REP RPT SBY AVL CRW FLT TBC TBA AND THE FOR VIA ACT LOC IST".split(" "));
// Clock offsets (minutes from UTC, standard time) of stations abroad that Indian airlines fly to; any other
// station is read as Indian time, the nearest guess for a flight from India.
const ABROAD = {}; [[0, "LHR MAN LGW"], [60, "AMS CDG FRA"], [120, "ATH"], [180, "DOH KWI BAH DMM JED RUH MED IST SAW NBO"],
  [240, "DXB AUH SHJ MCT RKT TBS"], [270, "KBL"], [300, "MLE TAS ALA"], [345, "KTM"], [360, "DAC"], [390, "RGN"], [420, "BKK HKT DMK CGK HAN SGN"],
  [480, "SIN KUL PEN DPS HKG"], [540, "NRT ICN"]].forEach(([m, l]) => l.split(" ").forEach(c => ABROAD[c] = m));
function parseLoose(lines){
  const ev = [], now = new Date(), M3 = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  let year = null; for (const l of lines){ const y = l.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s\-\/]*(20\d{2})\b/i); if (y){ year = +y[1]; break; } }
  const fixY = (d, m, y) => { if (y != null) return y < 100 ? 2000 + y : y;
    let Y = year || now.getFullYear(); const t = new Date(Y, m, d); if (!year && t - now > 200 * DAY) Y--; return Y; };
  const dateIn = l => { let m = l.match(/\b(\d{1,2})[\s\-\/]?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:[\s\-\/,]*(\d{4}|\d{2}(?!\d|:)))?/i);
    if (m){ const mo = M3[m[2].toLowerCase()]; return new Date(fixY(+m[1], mo, m[3] != null ? +m[3] : null), mo, +m[1]); }
    m = l.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d{2})\b/); if (m && +m[2] <= 12) return new Date(+m[3], +m[2] - 1, +m[1]);
    m = l.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    return null; };
  let date = null;
  for (const raw of lines){
    const l = raw.replace(/[–—−]/g, "-"), d = dateIn(l);
    const fm = l.match(/\b(?:DH\s*)?((?:6E|[A-Z]\d|\d[A-Z]|[A-Z]{2})\s?\d{1,4}[A-Z]?)\b/);
    if (d) date = d;
    if (!date || !fm || !/^(?:6E|[A-Z]\d|\d[A-Z]|[A-Z]{2})\s?\d/.test(fm[1])) continue;
    if (STOPW.has(fm[1].slice(0, 3).toUpperCase()) && /^[A-Z]{3}$/.test(fm[1].slice(0, 3))) continue;
    // drop the date and flight number, then read the stations and times in order
    let rest = l.slice(fm.index + fm[0].length);
    const stn = [], tm = [];
    const re = /\b([A-Z]{3})\b|\b(\d{1,2}):(\d{2})(?:\s*([zZ]|UTC))?|\b([01]\d|2[0-3])([0-5]\d)(?:\s*([zZ]|UTC))?(?!\d)/g; let m;
    while ((m = re.exec(rest))){ if (m[1]){ if (!STOPW.has(m[1])) stn.push(m[1]); }
      else if (m[2] != null){ if (+m[2] < 24) tm.push({h:+m[2], mi:+m[3], z:!!m[4]}); }
      else tm.push({h:+m[5], mi:+m[6], z:!!m[7]}); }
    if (stn.length < 2 || tm.length < 2 || stn[0] === stn[1]) continue;
    const [a, b] = tm, Y = date.getFullYear(), Mo = date.getMonth(), D = date.getDate();
    const s0 = a.h * 60 + a.mi, e0 = b.h * 60 + b.mi, utc = a.z || /\bUTC\b|\(Z\)/i.test(l);
    const at = (t, s, plus) => new Date(Date.UTC(Y, Mo, D + plus, t.h, t.mi) - (utc ? 0 : s in ABROAD ? ABROAD[s] : 330) * 60000);
    const start = at(a, stn[0], 0); let arr = at(b, stn[1], 0); if (arr <= start) arr = at(b, stn[1], 1);
    const mins = Math.round((arr - start) / 60000); if (mins < 15 || mins > 18 * 60) continue;
    const dh = /^DH/.test(fm[0]) || /\b(DHP|DHD|DH|DEADHEAD|POSITIONING|POS)\b/i.test(l);
    const name = fm[1].replace(/\s/g, "");
    if (ev.some(e => e.name === name && +e.start === +start)) continue;
    const e = {date: utcDay(start), start, arr, kind:"flight", name, route: stn[0] + "–" + stn[1], role: dh ? "DHP" : "", mins, instr:false, codes:[], stn: stn[0], cat:"block",
      time: `${String(a.h).padStart(2,"0")}:${String(a.mi).padStart(2,"0")}–${String(b.h).padStart(2,"0")}:${String(b.mi).padStart(2,"0")}`};
    Object.assign(e, acInfo(l, true)); ev.push(e);
  }
  ev.sort((a, b) => +a.date - +b.date); ev.forEach((e, i) => e.id = i);
  ev.source = "portal";
  return ev;
}

const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const hm = m => { m = Math.round(m); return `${Math.floor(m/60)}:${String(m%60).padStart(2,"0")}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtD = d => d.toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"});
const fmtT = d => d.toLocaleString("en-GB", {day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", hour12:false, timeZone:"UTC"});

// Calendar feeds only show recent and upcoming days, so keep earlier days on this device.
// Anything newer than the start of a fresh import comes from that import.
const HIST_KEY = "srcdr-hist";
// Saves the roster on this phone, with any ticks the pilot changed (layovers are worked out again each time).
const pilotsOnly = r => r.crew ? Object.assign(r, {crew: {cockpit: r.crew.cockpit || []}}) : r; // cabin crew names are not kept
function saveHist(list){ try { localStorage.setItem(HIST_KEY, JSON.stringify(list.filter(e => e.kind !== "stay").map(({f, id, ...r}) => pilotsOnly(r)))); } catch(e){} }
try { const h = localStorage.getItem(HIST_KEY); if (h && h.includes('"cabin"')) localStorage.setItem(HIST_KEY, JSON.stringify(JSON.parse(h).map(pilotsOnly))); } catch(e){} // rosters saved by v41
// The same duty in an earlier import: same kind, name and route, within a day.
const sameDuty = (a, b) => a.kind === b.kind && a.name === b.name && (a.route || "") === (b.route || "") && Math.abs(+new Date(a.date) - +new Date(b.date)) <= DAY;
function mergeHistory(fresh){
  const props = {unread: fresh.unread, raw: fresh.raw, source: fresh.source, base: fresh.base};
  fresh = Object.assign(fresh.filter(e => e.kind !== "stay"), props); // layovers are worked out again from the flights
  if (!fresh.length) return fresh;
  const first = Math.min(...fresh.map(e => +e.date)), lastD = Math.max(...fresh.map(e => +e.date));
  let old = [];
  try { old = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  old = old.map(o => Object.assign(o, {date: new Date(o.date), start: o.start ? new Date(o.start) : undefined, arr: o.arr ? new Date(o.arr) : undefined}))
           .filter(o => o.kind !== "stay" && (+o.date < first || +o.date > lastD)); // other months are kept
  let prev = []; try { prev = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  for (const e of fresh){ const o = prev.find(o => (o.fu || o.basisUser) && sameDuty(o, e)); // keep the pilot's ticks when the roster is imported again
    if (o){ if (o.fu) e.fu = o.fu; if (o.basisUser){ e.basisUser = true; e.basis = o.basis; } }
    if (e.kind === "flight" && !e.crew){ const c = prev.find(o => o.crew && sameDuty(o, e)); if (c) e.crew = c.crew; }
    if ((e.kind === "flight" || e.kind === "ground") && !e.role && !(e.codes || []).length && !e.instr){ // the month calendar has no seat or training codes
      const c = prev.find(o => (o.role || (o.codes || []).length || o.instr) && sameDuty(o, e)); if (c){ e.role = c.role || ""; e.codes = c.codes || []; e.instr = !!c.instr; e.trn = !!c.trn; } }
    if (e.kind === "flight" && !(e.ac && e.reg)){ const c = prev.find(o => (o.ac || o.reg) && sameDuty(o, e)); if (c){ e.ac = e.ac || c.ac; e.reg = e.reg || c.reg; } } } // crew from an earlier Schedule Summary
  const all = [...old, ...fresh].sort((a, b) => (a.start || a.date) - (b.start || b.date));
  saveHist(all);
  all.forEach((e, i) => e.id = i);
  all.first = new Date(first); all.last = new Date(Math.max(...fresh.map(e => +e.date)));
  all.kept = old.length; setTimeout(() => { if (location.hash === "#roster") view(); }); all.unread = fresh.unread; all.raw = fresh.raw; all.source = fresh.source; all.base = fresh.base;
  return all;
}
const keptNote = () => events.kept ? " Other months saved on this phone are kept: see the Roster tab." : "";

// If some flying duties couldn't be read, offer to copy their text for support.
function diag(){
  // Only when flight lines couldn't be read: a calm note. Those lines are already sent in the automatic error report
  // (their layout only), so there is nothing for the pilot to copy or send.
  const u = (events && events.unread) || [];
  hid("rdiag", !u.length);
  txt("rdiagmsg", u.length ? `${u.length} flight ${u.length === 1 ? "line" : "lines"} couldn't be read, so some flights may be missing. This has been reported automatically and will be fixed in an update.` : "");
}
let RANGE = null; // [from, to] while the Roster tab works out a month's totals; otherwise the import screen's dates
const inR = d => { const f = RANGE ? RANGE[0] : $("rfrom").value, t = RANGE ? RANGE[1] : $("rto").value, k = ymd(d); return (!f || k >= f) && (!t || k <= t); };
// Each domestic night is dated by the day it falls on, so a stay over the month end is split between the months.
const nightDates = e => Array.from({length: e.nights}, (_, i) => new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate() + i));
const nightsIn = e => nightDates(e).filter(inR).length;
function inRange(list = events){
  return list.filter(e => e.kind === "stay" && !e.intl ? nightsIn(e) > 0 : inR(e.date));
}
const trgOn = () => !window.isTrainer || window.isTrainer(); // Training counts only for a Trainer
function totals(list){
  const s = {block:0, fly:0, sod:0, trg:0, lay:0, intl:0, sim:0, flights:0, fixedN:0};
  for (const e of list){
    if (e.kind === "stay"){
      if (e.f.lay) s.lay += e.intl ? Math.max(1, Math.ceil((e.mins - 75) / 1440)) : nightsIn(e);
      if (e.f.intl) s.intl += e.intl ? e.days : intlDays(e.mins);
      continue;
    }
    if (e.f.lay) s.lay++;
    if (e.f.intl) s.intl += 1;
    for (const k of ["block", "sod", "trg"]) if (e.f[k] && (k !== "trg" || trgOn())) s[k] += paid(e);
    if (e.kind === "flight" && e.f.block) s.fly += paid(e); // flying only, without simulator duties
    if (e.kind === "flight"){ s.flights++; if (e.fixed != null && e.basis === "fixed") s.fixedN++; }
    if (e.kind === "ground" && e.f.block) s.sim += e.mins; // simulator duties counted as block
  }
  s.intl = Math.round(s.intl * 10) / 10;
  return s;
}
const daysTxt = d => `${d} ${d === 1 ? "day" : "days"}`, nightsTxt = n => `${n} ${n === 1 ? "night" : "nights"}`;
function amountTxt(e){
  if (e.kind === "stay"){
    if (e.intl) return daysTxt(e.days);
    const n = nightsIn(e); return n === e.nights ? nightsTxt(n) : `${n} of ${nightsTxt(e.nights)}`;
  }
  return e.kind === "hotel" ? (e.intl ? "1 day" : "1 night") : hm(e.mins);
}
// Both block times for a flight, with a tick on the one that counts for pay.
function basisCell(e){
  const opt = (b, label, m) => `<label class="chk basis"><input type="radio" name="basis-${e.id}" data-id="${e.id}" data-basis="${b}"${e.basis === b ? " checked" : ""}${m == null ? " disabled" : ""}>${label} ${m != null ? hm(m) : listedFor(e) != null ? "from " + fmtD(new Date(FB.from + "T00:00")) : "not listed"}</label>`;
  return `<div class="chks bases">${opt("actual", "Actual block", e.mins)}${opt("fixed", "Fixed block", e.fixed)}</div>`;
}
const totsHTML = s => [["Block hours", hm(s.block)], ["Flight hours", hm(s.fly)], ["Sim hours", hm(s.sim)]].concat(trgOn() ? [["Training hours", hm(s.trg)]] : [], [["SOD hours", hm(s.sod)], ["Layover nights", s.lay], ["International days", s.intl]]).concat(s.flights ? [["Flights on fixed block", `${s.fixedN} of ${s.flights}`]] : [])
    .map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join("");
function render(){
  const list = inRange();
  $("rout").hidden = $("rroster").hidden = !events.length;
  if (!events.length) return;
  const s = totals(list);
  $("rtot").innerHTML = totsHTML(s);
  // Grouped by day, as on the Roster tab: each duty with its times, then what it counts towards
  const ctl = e => {
    if (e.kind === "off") return "";
    const ks = e.kind === "hotel" || e.kind === "stay" ? ["lay", "intl"] : trgOn() ? ["block", "sod", "trg"] : ["block", "sod"];
    let h = ks.map(k => `<label class="chk"><input type="checkbox" data-id="${e.id}" data-k="${k}"${e.f[k] ? " checked" : ""}>${CATS[k]}</label>`).join("");
    if (e.kind === "flight" && e.fixed != null)
      h = ["actual", "fixed"].map(b => `<label class="chk basis"><input type="radio" name="basis-${e.id}" data-id="${e.id}" data-basis="${b}"${e.basis === b ? " checked" : ""}>${b === "actual" ? "Actual" : "Fixed"} ${hm(b === "actual" ? e.mins : e.fixed)}</label>`).join("") + h;
    return `<div class="chks rv-ctl">${h}</div>`; };
  const item = e => {
    const times = e.start && e.arr ? `${clock(e.start)}–${clock(e.arr)}` : e.start && e.mins ? `${clock(e.start)}–${clock(new Date(+e.start + e.mins * 60000))}` : "";
    if (e.kind === "flight") return `<button type="button" class="rv-it k-flight" data-fd="${e.id}"><b>${esc(e.name)} ${esc(e.route)}</b> <small>${esc([times, roleShort(e), e.instr ? "Instructor" : (e.trn || (e.codes && e.codes.length)) ? "Training" : ""].filter(Boolean).join(" · "))}</small><span class="chev" aria-hidden="true"></span></button>${ctl(e)}`;
    if (e.kind === "ground") return `<button type="button" class="rv-it k-ground" data-fd="${e.id}"><b>${esc(e.name.replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " "))}</b> <small>${esc([times, e.instr ? (e.assumed ? "instructor?" : "Instructor") : "", (e.codes || []).slice(0, 3).join(", ")].filter(Boolean).join(" · "))}</small><span class="chev" aria-hidden="true"></span></button>${ctl(e)}`;
    if (e.kind === "stay") return `<span class="rv-it k-stay"><b>${e.intl ? "International layover" : "Layover"} ${esc(e.stn)}</b> <small>${esc(amountTxt(e))} · ${hm(e.mins)} away</small></span>${ctl(e)}`;
    if (e.kind === "hotel") return `<span class="rv-it k-stay"><b>Hotel ${esc(e.stn || "")}</b> <small>${esc(amountTxt(e))}</small></span>${ctl(e)}`;
    return `<span class="rv-it k-off"><b>${esc(e.name)}</b> <small>Not paid</small></span>`; };
  const days = []; for (const e of list){ const d = new Date(e.date.getFullYear(), e.date.getMonth(), e.date.getDate()); let g = days.find(x => +x.d === +d); if (!g) days.push(g = {d, its: []}); g.its.push(e); }
  days.sort((a, b) => a.d - b.d);
  $("rtb").innerHTML = days.length ? days.map(g => `<div class="row rv-day"><span class="rv-date"><b>${g.d.getDate()}</b><small>${g.d.toLocaleDateString("en-IN", {weekday: "short"})}</small></span><span class="row-main">${g.its.sort((a, b) => (a.start || a.date) - (b.start || b.date)).map(item).join("")}</span></div>`).join("")
    : '<p class="foot">Nothing on the roster between these dates.</p>';
}

const R = (p, i) => { try { window.AppReport && window.AppReport.roster(p, i); } catch(e){} };
function finish(lines, what){
    if (events.length) events = rules(mergeHistory(events));
    const src = what + (events.source ? " " + events.source : "") + (lines.length ? " pdf/text" : " ics");
    if (!events.length) R("Nothing recognised in the roster", {source: src, unread: lines.filter(l => /\d{1,2}:\d{2}/.test(l)).slice(0, 6)});
    else if (events.unread && events.unread.length) R("Some flight lines couldn't be read", {source: src, unread: events.unread, items: events.length});
    if (!events.length && /\bMonday\b[\s\S]*\bSunday\b/.test(lines.join("\n"))){ $("rmsg").textContent = "No duties could be read from this month calendar. In Crew Access, try the Schedule Summary PDF or the calendar (.ics) file instead."; render(); return; }
    if (!events.length){ $("rmsg").textContent = what === "paste" ? "No flights, simulator duties or hotels were found in what you pasted. Open the Schedule Summary in Crew Access, select all of it, copy, and try again." : "No flights, simulator duties or hotels were found. Is this the Schedule Summary PDF, the month calendar PDF or the calendar (.ics) file from Crew Access?"; render(); return; }
    newRange();
    $("rmsg").textContent = `Found ${newCount()} items from ${fmtD(events.first || events[0].date)} to ${fmtD(events.last || events[events.length-1].date)}. Check what each one counts as, then tap the button.` + keptNote() +
      (events.source === "cacal" ? " The month calendar doesn't show the crew, your seat or which duties you instructed. Any you had from an earlier Schedule Summary are kept; tick Training on any duty you instructed." : "") +
      (events.source === "airroster" ? " AirRoster doesn't show which duties you instructed: simulator duties are ticked as Training, so untick any you didn't instruct, and tick Training on any flight with training planned on it." : "");
  render(); diag();
}
async function load(file){
  $("rmsg").textContent = "Reading your roster…";
  try{
    const head = await file.slice(0, 64).text();
    let lines = [];
    if (/BEGIN:VCALENDAR/.test(head) || /\.ics$/i.test(file.name)) events = rules(readICS(await file.text()));
    else { lines = await pdfLines(await file.arrayBuffer()); events = rules(isCAcal(lines) ? parseCAcal(lines.rows) : isCA2(lines) ? parseCA2(lines.rows) : /AirRoster/.test(lines.join(" ")) ? parseAR(lines) : parse(lines)); }
    finish(lines, "file");
  } catch(err){ events = []; R("Could not read the file: " + (err && err.message || err), {source: /\.ics$/i.test(file.name) ? "ics" : /\.pdf$/i.test(file.name) ? "pdf" : (file.type || "unknown")});
    $("rmsg").textContent = "Could not read this file. " + (err.message || ""); render(); }
}
// Calendar subscription link (from Crew Access "Apple Calendar" or another roster app).
// The link is kept on this device only.
const LINK_KEY = "srcdr-callink";
const RELAY_KEY = "srcdr-relay";
const AUTO_KEY = "srcdr-autosync", AUTO_GAP = 3 * 3600 * 1000;
const lastAuto = () => { try { return +localStorage.getItem(AUTO_KEY) || 0; } catch(e){ return 0; } };
const getLink = () => { try { return localStorage.getItem(LINK_KEY) || ""; } catch(e){ return ""; } };
// Calendar links are read through the app's relay, because roster sites don't let other websites read them directly.
const RELAY = "https://roster-relay.sanjay7dudi.workers.dev";
try { localStorage.removeItem(RELAY_KEY); } catch(e){} // relay addresses saved by earlier versions are no longer used
const linkMsg = m => window.toast ? toast(m) : alert(m);
function showLink(edit){
  const l = getLink();
  hid("rsync", false); // always shown; with no link saved it opens the Calendar link box
  const saved = !!l && !edit; // once saved, only Remove is offered
  const at = lastAuto();
  txt("rlinkstate", saved ? "✓ Your calendar link is saved on this device. Your roster updates from it by itself each time you open the app" +
    (at ? ` (last ${new Date(at).toLocaleString("en-IN", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"})}).` : ".") : "No calendar link saved yet.");
  hid("rlinkdel", !saved); hid("rlinksave", saved); hid("rlinkhelp", saved);
  const box = $("rlink") && $("rlink").closest(".list"); if (box) box.hidden = saved;
}
// After each import the dates are set to the new roster, not to earlier items kept on the phone.
// A roster within one month gets that whole month (1st to last day).
const newCount = () => events.first ? events.filter(e => +e.date >= +events.first && +e.date <= +events.last).length : events.length;
function newRange(){
  let a = events.first || events[0].date, b = events.last || events[events.length-1].date;
  if (events.source === "cacal"){ // the month calendar also shows a few days of the months either side: use the month it is for
    const n = {}; for (const e of events) if (e.date >= a && e.date <= b){ const k = e.date.getFullYear() * 12 + e.date.getMonth(); n[k] = (n[k] || 0) + 1; }
    const k = +Object.entries(n).sort((x, y) => y[1] - x[1])[0][0]; a = b = new Date(Math.floor(k / 12), k % 12, 1); }
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()){
    $("rfrom").value = ymd(new Date(a.getFullYear(), a.getMonth(), 1)); $("rto").value = ymd(new Date(a.getFullYear(), a.getMonth() + 1, 0));
  } else { $("rfrom").value = ymd(a); $("rto").value = ymd(b); }
}
function monthDefaults(force){
  if (!force && $("rfrom").value && $("rto").value) return;
  const n = new Date(), a = new Date(n.getFullYear(), n.getMonth(), 1), b = new Date(n.getFullYear(), n.getMonth() + 1, 0);
  $("rfrom").value = ymd(a); $("rto").value = ymd(b);
}
async function sync(){
  const link = getLink();
  if (!link){ // the link is saved in Settings
    $("imp-close").click(); location.hash = "settings";
    setTimeout(() => { $("set-link").open = true; $("set-link").scrollIntoView({block: "start", behavior: "smooth"}); $("rlink").focus({preventScroll: true}); }, 350);
    if (window.toast) toast("Save your calendar link here first, then tap Update from calendar on Import Roster."); return; }
  $("rmsg").textContent = "Fetching your roster…";
  let text;
  try {
    const direct = link.replace(/^webcals?:\/\//i, "https://");
    const url = RELAY + "/?url=" + encodeURIComponent(direct);
    const r = await fetch(url, {cache: "no-store"});
    if (!r.ok) throw new Error((await r.text().catch(() => "")) || "HTTP " + r.status);
    text = await r.text();
  } catch(err){
    const host = (() => { try { return new URL(link.replace(/^webcals?:\/\//i, "https://")).hostname.toLowerCase(); } catch(e){ return "?"; } })();
    const blocked = /isn't allowed/.test(err && err.message || "");
    if (navigator.onLine !== false) R("Calendar link fetch failed: " + (err && err.message || err), {source: "link " + host.replace(/[^a-z0-9.-]/g, "")});
    if (blocked){ $("rmsg").textContent = `CrewVault can't fetch calendars from ${host} yet. The developer has been told. Meanwhile, use Paste roster or Choose file with the Schedule Summary PDF or calendar (.ics) file from Crew Access.`; return; }
    $("rmsg").textContent = navigator.onLine === false ? "You're offline. Connect to the internet and try again."
      : "The app couldn't fetch your calendar. " + (err && err.message && !/fetch|network|load/i.test(err.message) ? err.message + ". " : "") + "Check the calendar link (copy it again from Crew Access or AirRoster), or use Paste roster or Choose file instead.";
    return;
  }
  if (!/BEGIN:VCALENDAR/.test(text)){ $("rmsg").textContent = "That link didn't return a calendar. Check it's the calendar subscription link, not a web page."; return; }
  events = rules(readICS(text));
  if (!events.length){ R("Nothing recognised in the calendar link", {source: "link"}); $("rmsg").textContent = "The calendar was read, but no flights, simulator duties or hotels were recognised in it."; render(); diag(); return; }
  events = rules(mergeHistory(events));
  try { localStorage.setItem(AUTO_KEY, String(Date.now())); } catch(e){} showLink();
  if (events.unread && events.unread.length) R("Some flight lines couldn't be read", {source: "link", unread: events.unread, items: events.length});
  // A calendar link covers several months: keep the chosen dates if the calendar has items in them, otherwise show this month
  const f = $("rfrom").value, t = $("rto").value, a = ymd(events.first || events[0].date), b = ymd(events.last || events[events.length-1].date);
  monthDefaults(!f || !t || t < a || f > b);
  const n = inRange().length;
  $("rmsg").textContent = `Updated from your calendar link: ${newCount()} items from ${fmtD(events.first || events[0].date)} to ${fmtD(events.last || events[events.length-1].date)}, ${n} between your dates. Check the ticks, then tap the button.` + keptNote();
  render(); diag();
}

// Text copied from the Crew Access Schedule Summary page (or a whole .ics file's text).
function loadText(text){
  text = String(text || "");
  if (!text.trim()){ $("rmsg").textContent = "Nothing to read yet. Copy your roster in Crew Access first."; return; }
  if (/BEGIN:VCALENDAR/.test(text)){ events = rules(readICS(text)); finish([], "paste"); return; }
  const t = text.trim();
  if (/^(webcals?|https?):\/\/\S+$/i.test(t)){ // a link was copied, not a roster
    hid("rpbox", true);
    $("rmsg").innerHTML = 'What you copied is a link, not a roster. If it is your calendar link, <button type="button" class="mini" id="rlinkuse">Save it as my calendar link</button>';
    $("rlinkuse").onclick = () => { $("imp-close").click(); location.hash = "settings"; showLink(true);
      setTimeout(() => { $("rlink").value = t; $("set-link").open = true; $("set-link").scrollIntoView({block: "start", behavior: "smooth"}); if (window.toast) toast("Check the link, then tap Save link."); }, 350); };
    return; }
  const loose = () => parseLoose(text.replace(/\u00a0/g, " ").split(/\r?\n/).map(l => l.replace(/[\t ]+/g, " ").trim()).filter(Boolean)).length;
  if (!/\d{1,2}:\d{2}/.test(t) && !loose()){ // no times at all: something else was on the clipboard
    hid("rpbox", false);
    $("rmsg").textContent = "What you copied doesn't look like a roster: it has no flight or duty times. Open the Schedule Summary in Crew Access, select all of it, copy, and paste it in the box above.";
    return; }
  const lines = text.replace(/\u00a0/g, " ").split(/\r?\n/).map(l => l.replace(/[\t ]+/g, " ").replace(/[–—−]/g, "-").trim()).filter(Boolean);
  let ev = /AirRoster/.test(text) ? parseAR(lines) : parse(lines);
  if (!ev.some(e => e.kind === "flight")){ const lo = parseLoose(lines); if (lo.length) ev = lo; } // another portal's layout (IndiGo iCrew…)
  events = rules(ev); finish(lines, "paste");
}

function toCalc(s){
  const set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event("input", {bubbles:true})); };
  const t = m => m ? hm(m) : "0"; // hours:minutes, exactly as on the roster
  set("bh", t(s.block)); set("sod", t(s.sod)); set("trh", t(trgOn() ? s.trg : 0)); set("lay", s.lay); set("intl", String(s.intl));
}
function apply(){
  if (window.__contract && window.__contract.on()){ // other airlines: hours go to My contract
    window.__contract.fromRoster(totals(inRange()));
    $("rmsg").textContent = "Done. The calculator now uses these hours.";
    const c = $("c-bh"); if (c) c.scrollIntoView({behavior: "smooth", block: "center"}); return; }
  toCalc(totals(inRange()));
  $("rmsg").textContent = "Done. The calculator now uses these hours.";
  $("bh").scrollIntoView({behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center"});
}

$("rf").addEventListener("change", e => { const f = e.target.files[0]; if (f) load(f); e.target.value = ""; });
$("rfrom").addEventListener("change", render);
$("rto").addEventListener("change", render);
$("rtb").addEventListener("click", e => { const b = e.target.closest("[data-fd]"); if (b) flightDetail(events[+b.dataset.fd]); });
$("rtb").addEventListener("change", e => { const id = e.target.dataset.id;
  if (id != null && e.target.dataset.basis){ events[+id].basis = e.target.dataset.basis; events[+id].basisUser = true; saveHist(events); render(); return; } // picked by hand
  if (id != null){ const ev = events[+id], k = e.target.dataset.k; ev.f[k] = e.target.checked;
  if (e.target.checked && (k === "lay" || k === "intl")) ev.f[k === "lay" ? "intl" : "lay"] = false; // a stay is either domestic or international
  if (ev.kind !== "stay"){ ev.fu = Object.assign({}, ev.f); saveHist(events); }
  render(); } });
$("rapply").addEventListener("click", apply);
$("rroster").addEventListener("click", () => {
  const f = $("rfrom").value; const d = f ? new Date(f + "T00:00") : (events.first || new Date());
  rvMonth = new Date(d.getFullYear(), d.getMonth(), 1);
  $("imp-close").click(); if (location.hash === "#roster") view(); else location.hash = "roster";
});
// Paste roster was removed from the import sheet: only Update from calendar and Choose file remain.
$("rsync").addEventListener("click", sync);
// (Copy details was removed: unread lines are reported automatically.)
$("rlinksave").addEventListener("click", () => {
  const v = $("rlink").value.trim();
  if (!/^(webcals?|https?):\/\/\S+$/i.test(v)){ linkMsg("That doesn't look like a link. It should start with webcal:// or https://"); return; }
  try { localStorage.setItem(LINK_KEY, v); } catch(e){ linkMsg("This phone wouldn't save the link."); return; }
  $("rlink").value = ""; showLink(); linkMsg("Calendar link saved. Your roster will now update by itself each time you open the app.");
  autoSync(true);
});
$("rlinkdel").addEventListener("click", () => { try { localStorage.removeItem(LINK_KEY); localStorage.removeItem(AUTO_KEY); } catch(e){} showLink(); linkMsg("Calendar link removed from this device."); });

// Automatic update: with a calendar link saved, the roster is fetched by itself when the app is opened or brought back,
// at most once every 3 hours. It is quiet: if it can't fetch, nothing is shown (Update from calendar still works by hand).
let autoBusy = false;
async function autoSync(force){
  const link = getLink();
  if (!link || autoBusy || navigator.onLine === false) return;
  if (!force && Date.now() - lastAuto() < AUTO_GAP) return;
  const imp = $("imp"); if (imp && !imp.hidden) return; // not while the pilot is importing by hand
  autoBusy = true;
  try {
    const r = await fetch(RELAY + "/?url=" + encodeURIComponent(link.replace(/^webcals?:\/\//i, "https://")), {cache: "no-store"});
    if (!r.ok) return;
    const text = await r.text();
    if (!/BEGIN:VCALENDAR/.test(text)) return;
    const fresh = rules(readICS(text)); if (!fresh.length) return;
    const before = localStorage.getItem(HIST_KEY) || "";
    events = rules(mergeHistory(fresh));
    if (events.unread && events.unread.length) R("Some flight lines couldn't be read", {source: "link auto", unread: events.unread, items: events.length});
    try { localStorage.setItem(AUTO_KEY, String(Date.now())); } catch(e){}
    showLink();
    if (location.hash === "#roster") view();
    if ((localStorage.getItem(HIST_KEY) || "") !== before && window.toast) toast("Roster updated from your calendar link.");
  } catch(e){ /* quiet: offline or the link failed */ }
  finally { autoBusy = false; }
}
showLink();
setTimeout(() => autoSync(false), 1500);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") autoSync(false); });

// ---------- Roster tab: every saved roster, month by month ----------
let rvMonth = null;
const two = n => String(n).padStart(2, "0"), clock = d => `${two(d.getHours())}:${two(d.getMinutes())}`;
function saved(){
  let a = []; try { a = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  a = a.map(o => Object.assign(o, {date: new Date(o.date), start: o.start ? new Date(o.start) : undefined, arr: o.arr ? new Date(o.arr) : undefined, dep: o.dep ? new Date(o.dep) : undefined, rep: o.rep ? new Date(o.rep) : undefined, rel: o.rel ? new Date(o.rel) : undefined}));
  // Duties saved by an earlier reader of the month calendar PDF had no start: take it from their time ("23:00–03:00 +1")
  // and standbys saved by an earlier Crew Access reader started at midnight instead of their own time
  for (const o of a) if ((!o.start || (o.kind === "off" && !o.start.getHours() && !o.start.getMinutes() && !/^00:00/.test(o.time || ""))) && (o.kind === "ground" || (o.kind === "off" && o.mins > 0)) && /^\d{1,2}:\d{2}/.test(o.time || "")){ const [h, m] = o.time.split(/[:–-]/).map(Number); o.start = new Date(o.date.getFullYear(), o.date.getMonth(), o.date.getDate(), h, m); }
  return a.length ? rules(a) : a; // ticks and fixed block as on the import screen
}
let rvAll = [];
const dayOf = e => { const t = e.start || e.date; return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
let rvItems = [];
// The same choices as the import screen: what a duty counts towards, and actual or fixed block for a flight.
function ctlHTML(e){
  if (e.kind !== "flight" && e.kind !== "ground") return "";
  const i = rvAll.indexOf(e);
  const ks = trgOn() ? ["block", "sod", "trg"] : ["block", "sod"];
  let h = ks.map(k => `<label class="chk"><input type="checkbox" data-ri="${i}" data-k="${k}"${e.f[k] ? " checked" : ""}>${CATS[k]}</label>`).join("");
  if (e.kind === "flight" && e.fixed != null)
    h = ["actual", "fixed"].map(b => `<label class="chk basis"><input type="radio" name="rvb-${i}" data-ri="${i}" data-basis="${b}"${e.basis === b ? " checked" : ""}>${b === "actual" ? "Actual" : "Fixed"} ${hm(b === "actual" ? e.mins : e.fixed)}</label>`).join("") + h;
  return `<div class="chks rv-ctl">${h}</div>`;
}
function itemHTML(e){
  const span = (k, main, sub) => k === "flight"
    ? `<button type="button" class="rv-it k-flight" data-rv="${rvItems.push(e) - 1}"><b>${esc(main)}</b>${sub ? ` <small>${esc(sub)}</small>` : ""}<span class="chev" aria-hidden="true"></span></button>${ctlHTML(e)}`
    : `<span class="rv-it k-${k}"><b>${esc(main)}</b>${sub ? ` <small>${esc(sub)}</small>` : ""}</span>${ctlHTML(e)}`;
  const times = e.start && e.arr ? `${clock(e.start)}–${clock(e.arr)}` : e.start && e.mins ? `${clock(e.start)}–${clock(new Date(+e.start + e.mins * 60000))}` : "";
  if (e.kind === "flight") return span("flight", `${e.name} ${e.route}`, [times, roleShort(e), e.instr ? "Instructor" : ""].filter(Boolean).join(" · "));
  if (e.kind === "ground") return span("ground", e.name.replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " "), [times, e.instr ? "Instructor" : "", (e.codes || []).slice(0, 3).join(", ")].filter(Boolean).join(" · "));
  if (e.kind === "stay") return span("stay", `${e.intl ? "International layover" : "Layover"} ${e.stn}`, "");
  if (e.kind === "hotel") return span("stay", `Hotel ${e.stn || ""}`.trim(), "");
  if (e.kind === "off") return span("off", e.name, /^Standby/.test(e.name) && e.mins && e.mins < 1440 ? times : "");
  return "";
}
function view(){
  const all = rvAll = saved(), today = new Date();
  if (!rvMonth){ const has = m => all.some(e => { const d = dayOf(e); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); });
    const cur = new Date(today.getFullYear(), today.getMonth(), 1);
    rvMonth = has(cur) || !all.length ? cur : (d => new Date(d.getFullYear(), d.getMonth(), 1))(dayOf(all[all.length - 1])); }
  const Y = rvMonth.getFullYear(), M = rvMonth.getMonth(), n = new Date(Y, M + 1, 0).getDate();
  $("rv-mon").textContent = rvMonth.toLocaleDateString("en-IN", {month:"long", year:"numeric"});
  const mine = all.filter(e => { const d = dayOf(e); return d.getFullYear() === Y && d.getMonth() === M; });
  const empty = !mine.length;
  $("rv-list").hidden = empty; $("rv-sum").hidden = empty; $("rv-tot").hidden = empty; $("rv-calc").hidden = empty; if ($("rv-stmt")) $("rv-stmt").hidden = $("rv-sfam").hidden = empty; $("rv-empty").hidden = !empty; $("rv-clear").closest(".list").hidden = empty;
  $("rv-clear").querySelector(".row-main").textContent = `Delete ${$("rv-mon").textContent} roster`;
  if (window.__fatigue) window.__fatigue.month(empty ? null : rvMonth);
  if (window.__fcalc) window.__fcalc.month(empty ? null : rvMonth); // distance, fuel and CO2 for the month (flightcalc.js) // the month's fatigue calendar (fatigue.js)
  if (empty){ $("rv-emptymsg").textContent = all.length ? `No roster saved for ${$("rv-mon").textContent}. Import that month's roster and it's kept here.` : "No roster saved yet. Import your roster (calendar file, calendar link or Schedule Summary PDF) and it's kept here, month by month."; $("rv-list").innerHTML = ""; return; }
  const fl = mine.filter(e => e.kind === "flight"), dh = fl.filter(e => /^DH/.test(e.role || "")).length;
  const offDays = new Set(mine.filter(e => e.kind === "off" && /^Off/.test(e.name)).map(e => +dayOf(e))).size;
  const sims = mine.filter(e => e.kind === "ground" && /SIM/i.test(e.name + (e.codes || []).join(" "))).length;
  // Totals for the month, worked out as on the import screen (flights count on their UTC date)
  $("rv-tot").innerHTML = totsHTML(monthTotals());
  $("rv-sum").textContent = [`${fl.length - dh} ${fl.length - dh === 1 ? "sector" : "sectors"}`, dh ? `${dh} deadhead` : "", sims ? `${sims} simulator` : "", `${offDays} ${offDays === 1 ? "day" : "days"} off`].filter(Boolean).join(" · ");
  let h = ""; rvItems = [];
  for (let d = 1; d <= n; d++){
    const day = new Date(Y, M, d), its = mine.filter(e => +dayOf(e) === +day).sort((a, b) => (a.start || a.date) - (b.start || b.date));
    const isToday = +day === +new Date(today.getFullYear(), today.getMonth(), today.getDate());
    h += `<div class="row rv-day${isToday ? " today" : ""}"${isToday ? ' aria-current="date"' : ""}><span class="rv-date"><b>${d}</b><small>${day.toLocaleDateString("en-IN", {weekday:"short"})}</small></span><span class="row-main">${its.length ? its.map(itemHTML).join("") : '<span class="rv-it k-none">Nothing listed</span>'}</span></div>`;
  }
  $("rv-list").innerHTML = h;
}
const utc = d => `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
// Flightradar24 for a flight: always the aircraft's registration (its page shows where that aircraft is now and whether it has landed);
// the flight number only when the roster has no registration. Opens the Flightradar24 app instead where it's installed.
const normReg = s => { const t = String(s || "").toUpperCase().replace(/\s+/g, ""); return /^[A-Z]{3}$/.test(t) ? "VT-" + t : t.replace(/^VT-?/, "VT-"); };
function fr24(e){
  const reg = normReg(e.reg), fn = String(e.name || "").replace(/\s+/g, "").toLowerCase();
  if (reg && /^[A-Z0-9]{1,2}-?[A-Z0-9]{2,5}$/.test(reg)) return {url: "https://www.flightradar24.com/data/aircraft/" + reg.toLowerCase(), what: reg, reg: true};
  if (/^[a-z0-9]{2}\d{1,4}[a-z]?$/.test(fn)) return {url: "https://www.flightradar24.com/data/flights/" + fn, what: fn.toUpperCase()};
  return null;
}
// Saves a registration the pilot typed on that flight in the saved roster (Family View gets it too with the next sync).
function setReg(e, reg){
  const same = x => x && x.kind === "flight" && x.route === e.route && +new Date(x.start) === +new Date(e.start);
  try { const L = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); L.forEach(x => { if (same(x)) x.reg = reg; }); localStorage.setItem(HIST_KEY, JSON.stringify(L)); } catch(err){}
  e.reg = reg; [events, typeof rvAll !== "undefined" ? rvAll : []].forEach(l => (l || []).forEach(x => { if (same(x)) x.reg = reg; }));
}
function flightDetail(e){
  const fd = $("fd"), row = (k, v) => v ? `<div class="fd-row"><span>${esc(k)}</span><b>${v}</b></div>` : "";
  const dh = /^DH/.test(e.role || ""), arr = e.arr || (e.start ? new Date(+e.start + e.mins * 60000) : null);
  const fl = e.kind === "flight", gnm = String(e.name || "").replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ");
  $("fd-t").textContent = fl ? `${e.name} ${e.route}` : e.kind === "ground" ? `${gnm}${e.stn ? " " + e.stn : ""}` : e.kind === "stay" ? `Layover ${e.stn || ""}` : e.name;
  let h = row("Date", esc(dayOf(e).toLocaleDateString("en-IN", {weekday:"long", day:"numeric", month:"long", year:"numeric"})));
  if (e.rep) h += row("Report", `${clock(e.rep)}${e.stn || (e.route || "").split("–")[0] ? " · " + esc(e.stn || (e.route || "").split("–")[0]) : ""}`);
  const dt = d => esc(d.toLocaleString("en-GB", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false}));
  if (e.kind === "off" && e.start && e.mins){ h += row("From", dt(e.start)) + row("Until", dt(new Date(+e.start + e.mins * 6e4))); }
  else if (e.start && arr && e.mins){ h += row("Local time", `${clock(e.start)} – ${clock(arr)}`) + row("UTC", `${utc(e.start)} – ${utc(arr)}`); }
  if (e.rel) h += row("Release", clock(e.rel));
  if (e.kind === "ground" && e.stn) h += row("Station", esc(e.stn));
  if (e.kind === "stay" && e.dep) h += row("Until", dt(e.dep));
  h += row("Aircraft", esc([e.ac, e.reg].filter(Boolean).join(" · "))) + row(fl ? "Block time" : e.kind === "ground" ? "Duration" : "", e.kind === "off" || e.kind === "stay" ? "" : hm(e.mins)) + row("Role", esc(dh ? "Deadhead" : fromFOseat(e) ? "Captain, flying from the FO seat (training flight)" : e.role || "")) + row("Instructor", e.instr ? "Yes" : "");
  if (e.codes && e.codes.length) h += row("Training", esc(e.codes.join(", ")));
  if ((fl || e.kind === "ground") && window.__fatigue) h += window.__fatigue.cardHTML(e); // Fatigue row next to Training; opens to the sleep plan (fatigue.js)
  if (fl && window.__fcalc) h += window.__fcalc.cardHTML(e); // distance, estimated fuel and CO2 (flightcalc.js)
  // Crew Access lists "LAST, FIRST": show "First Last"
  const crew = (list, title) => list && list.length ? `<h3 class="fd-h">${title}</h3>` + list.map((c, i) => `<div class="fd-row fd-crew"><span>${esc(c.pos)}</span><b>${esc(person(c.name))}${c.dh ? " <small>(Deadhead)</small>" : ""}${c.sid || c.staff ? ` <small class="fd-sid">SAP ${esc(c.sid || c.staff)}</small>` : ""}<span class="fd-ph" id="fd-ph-${i}"></span></b></div>`).join("") : "";
  if (e.crew) h += crew(e.crew.cockpit, "Cockpit crew");
  const pilots = (e.crew && e.crew.cockpit) || [];
  if (PHONES_ON && pilots.length) h += `<p class="foot fd-note" id="fd-note">${getCode() ? "Looking up phone numbers…" : "Add the crew code in Settings to see the pilots' phone numbers."}</p>`;
  if (pilots.length) h += `<p class="foot fd-note" id="fd-acct-note" hidden></p>`;
  // Weather for this sector (weather.js): METAR and TAF for the airports at each end, around them and along the way.
  const wxOk = fl && window.__cvWx && /^[A-Z]{3}[–-][A-Z]{3}/.test(e.route || ""), tr = fl ? fr24(e) : null;
  if (fl) h += `<div class="fd-acts">${wxOk ? `<button type="button" class="btn-tinted fd-wx" id="fd-wx">Check weather</button>` : ""}${tr && tr.reg ? `<a class="btn-tinted fd-tr" href="${esc(tr.url)}" target="_blank" rel="noopener">Track flight</a>` : `<button type="button" class="btn-tinted fd-tr" id="fd-tr-add">Track flight</button>`}</div>`
    + (tr && tr.reg ? `<p class="fd-trn">Tracks aircraft ${esc(tr.what)} on Flightradar24: where it is now and when it lands. <button type="button" class="fd-trc" id="fd-tr-edit">Change</button></p>` : "")
    + `<form class="fd-trf" id="fd-trf"${tr && tr.reg ? " hidden" : " hidden"}><label for="fd-trr">Aircraft registration${e.reg ? "" : " (not on your roster yet)"}</label><div><input id="fd-trr" maxlength="7" placeholder="VT-BXT" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${esc(normReg(e.reg))}"><button type="submit" class="btn-tinted">Track</button></div>${tr && !tr.reg ? `<p class="fd-trn">Or <a href="${esc(tr.url)}" target="_blank" rel="noopener">track by flight number ${esc(tr.what)}</a>.</p>` : ""}</form>`
    + (wxOk && window.__cvNotam ? `<div class="fd-acts fd-acts2"><button type="button" class="btn-tinted fd-nt" id="fd-nt">NOTAMs</button></div>` : ""); // departure, destination and alternate (notam.js)
  $("fd-body").innerHTML = h; fd.showModal();
  const trf = $("fd-trf"), showForm = () => { trf.hidden = false; $("fd-trr").focus(); };
  if ($("fd-tr-add")) $("fd-tr-add").onclick = showForm;
  if ($("fd-tr-edit")) $("fd-tr-edit").onclick = showForm;
  if (trf) trf.onsubmit = ev => { ev.preventDefault(); const reg = normReg($("fd-trr").value);
    if (!/^[A-Z0-9]{1,2}-[A-Z0-9]{2,5}$/.test(reg)){ $("fd-trr").setCustomValidity("Type the registration, e.g. VT-BXT or just BXT"); $("fd-trr").reportValidity(); $("fd-trr").setCustomValidity(""); return; }
    window.open("https://www.flightradar24.com/data/aircraft/" + reg.toLowerCase(), "_blank", "noopener"); setReg(e, reg); flightDetail(e); };
  if ($("fd-nt")) $("fd-nt").onclick = () => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); window.__cvNotam.open(e); }; // NOTAMs for the departure, destination and alternate (notam.js)
  if ($("fd-wx")) $("fd-wx").onclick = () => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); window.__cvWx.open(e); }; // closes the day card too, if the flight was opened from it
  if (PHONES_ON && pilots.length && getCode()) phones(pilots);
  // Pilots on this flight who shared their number with CrewVault (only when both rostered on it, and you shared yours too).
  const title = $("fd-t").textContent;
  if (pilots.length && window.__cvAccount) window.__cvAccount.crewPhones(e).then(r => {
    if ($("fd-t").textContent !== title) return;
    r.matches.forEach(m => { const el = $("fd-ph-" + m.i); if (el && !el.innerHTML) el.innerHTML = tel({phone: /^\+91\d{10}$/.test(m.phone) ? "+91 " + m.phone.slice(3, 8) + " " + m.phone.slice(8) : m.phone}); });
    const n = $("fd-acct-note"); if (n && r.note){ n.textContent = r.note; n.hidden = false; }
  }).catch(() => {});
}
$("rv-list").addEventListener("click", e => { const b = e.target.closest("[data-rv]"); if (b) flightDetail(rvItems[+b.dataset.rv]); });
// Crew Access lists "LAST, FIRST": names are shown "First Last"
const cap = w => w.toLowerCase().replace(/(^|[\s\-'.])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const person = n => { const i = n.indexOf(","); return cap(i < 0 ? n : (n.slice(i + 1) + " " + n.slice(0, i)).replace(/\s+/g, " ").trim()); };
// Pilots' phone numbers, from the crew phone directory on the relay (needs the crew code).
// A match by staff number shows the number straight away; matches by name are listed when the name is tapped, with each airline.
const CODE_KEY = "srcdr-crewcode";
const PHONES_ON = false; // pilots' phone numbers are switched off for now (Settings hides the crew code too)
function getCode(){ try { return localStorage.getItem(CODE_KEY) || ""; } catch(e){ return ""; } }
const PHONES = new Map(); // answers already fetched while the app is open
// Each number has four round buttons, as on an iPhone contact card: phone call, text message,
// WhatsApp call and WhatsApp message (green). WhatsApp can't be told to start a call, so its call button opens the chat.
const ICON = {
  call: '<path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/>',
  msg: '<path d="M12 3C6.5 3 2 6.6 2 11c0 2.4 1.3 4.6 3.4 6.1L4.6 21l4.1-2.3c1 .3 2.1.4 3.3.4 5.5 0 10-3.6 10-8S17.5 3 12 3z"/>',
  wa: '<path d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2zm0 1.8a8 8 0 1 1-4.1 14.9l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 0 1 12 4z"/>',
  wacall: '<path d="M9.3 7.5c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 3 4.7 4.1 2.3.9 2.8.7 3.3.7.5-.1 1.6-.7 1.8-1.3.2-.6.2-1.2.2-1.3-.1-.1-.3-.2-.6-.3l-1.9-.9c-.3-.1-.4-.1-.6.1l-.8 1c-.2.2-.3.2-.6.1-.3-.1-1.2-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.3 0-.5z"/>',
  wamsg: '<circle cx="8.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="15.5" cy="12" r="1.2"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${k === "wacall" || k === "wamsg" ? ICON.wa + ICON[k] : ICON[k]}</svg>`;
// WhatsApp needs the number with its country code: Indian mobiles (10 digits from 6 to 9) get 91; landlines get no WhatsApp.
function waNum(p){ const d = String(p).replace(/\D/g, "");
  if (/^\+/.test(String(p).trim())) return d.length >= 11 ? d : "";
  if (/^[6-9]\d{9}$/.test(d)) return "91" + d;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return ""; }
const tel = m => (m.phones || [m.phone]).filter(Boolean).map(p => {
  const d = String(p).replace(/[^\d+]/g, ""), wa = waNum(p);
  const b = (href, k, label, cls) => `<a class="ph-b ${cls}" href="${esc(href)}" aria-label="${label} ${esc(p)}" title="${label}"${/^https/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${svg(k)}</a>`;
  return `<span class="ph-row"><span class="ph-num">${esc(p)}</span><span class="ph-ic">${b("tel:" + d, "call", "Call", "")}${b("sms:" + d, "msg", "Text message", "")}` +
    (wa ? b("https://wa.me/" + wa, "wacall", "WhatsApp call", "wa") + b("https://wa.me/" + wa, "wamsg", "WhatsApp message", "wa") : "") + "</span></span>";
}).join("");
const who = m => [m.rank, m.airline].filter(Boolean).join(" · "); // rank and airline, in small letters under the name
// WhatsApp needs the number with its country code: Indian mobiles (10 digits from 6 to 9) get 91; landlines get no WhatsApp.
function waNum(p){ const d = String(p).replace(/\D/g, "");
  if (/^\+/.test(String(p).trim())) return d.length >= 11 ? d : "";
  if (/^[6-9]\d{9}$/.test(d)) return "91" + d;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return ""; }
async function phones(pilots){
  const note = t => { const n = $("fd-note"); if (n){ n.textContent = t; n.hidden = !t; } };
  const ask = pilots.map(c => ({sid: c.sid || "", name: c.name}));
  const key = JSON.stringify(ask);
  let res = PHONES.get(key);
  if (!res){
    try {
      const r = await fetch(RELAY + "/crew", {method: "POST", headers: {"Content-Type": "text/plain"}, body: JSON.stringify({code: getCode(), pilots: ask})});
      const j = await r.json().catch(() => ({}));
      if (!r.ok){ note(r.status === 401 ? "The crew code isn't right. Check it in Settings." : j.error || "Phone numbers aren't available right now."); return; }
      res = j.pilots || []; PHONES.set(key, res);
    } catch(e){ note("Phone numbers need an internet connection."); return; }
  }
  let any = false;
  res.forEach((p, i) => {
    const el = $("fd-ph-" + i); if (!el || !p.matches.length) return; any = true;
    const byId = p.matches.filter(m => m.by === "id");
    if (byId.length) el.innerHTML = byId.map(m => `<small class="fd-air">${esc(who(m))}</small>${tel(m)}`).join("");
    else el.innerHTML = `<button type="button" class="fd-more" aria-expanded="false">${p.matches.length === 1 ? "1 match by name" : p.matches.length + " matches by name"}: tap to see</button><span class="fd-list" hidden>` +
      p.matches.map(m => `<span class="fd-pick">${esc(person(m.name))}<small class="fd-air">${esc(who(m))}</small>${tel(m)}</span>`).join("") + "</span>";
  });
  note(any ? "" : "No phone numbers found for these pilots.");
}
$("fd-body").addEventListener("click", e => {
  const row = e.target.closest(".fd-crew"); if (!row || e.target.closest("a")) return;
  const b = row.querySelector(".fd-more"), l = row.querySelector(".fd-list"); if (!b || !l) return;
  l.hidden = !l.hidden; b.setAttribute("aria-expanded", String(!l.hidden));
});
function showCode(){ const c = !!getCode(); // once saved, only Remove is offered
  txt("ccstate", c ? "✓ Your crew code is saved on this phone." : "No crew code saved yet.");
  hid("ccdel", !c); hid("ccsave", c);
  const box = $("ccode") && $("ccode").closest(".list"); if (box) box.hidden = c; }
$("ccsave").addEventListener("click", () => {
  const v = $("ccode").value.trim().toUpperCase();
  if (!v){ if (window.toast) toast("Type the crew code first."); return; }
  try { localStorage.setItem(CODE_KEY, v); } catch(e){} $("ccode").value = ""; PHONES.clear(); showCode(); if (window.toast) toast("Crew code saved.");
});
$("ccdel").addEventListener("click", () => { try { localStorage.removeItem(CODE_KEY); } catch(e){} PHONES.clear(); showCode(); if (window.toast) toast("Crew code removed."); });
showCode();
$("fd-x").addEventListener("click", () => $("fd").close());
$("fd").addEventListener("click", e => { if (e.target === $("fd")) $("fd").close(); });
// Totals for the month shown, worked out as on the import screen (flights count on their UTC date).
function monthTotals(){
  const Y = rvMonth.getFullYear(), M = rvMonth.getMonth();
  try { RANGE = [ymd(new Date(Y, M, 1)), ymd(new Date(Y, M + 1, 0))]; return totals(inRange(rvAll)); } finally { RANGE = null; }
}
$("rv-list").addEventListener("change", ev => {
  const t = ev.target, e = rvAll[+t.dataset.ri]; if (!e) return;
  if (t.dataset.basis){ e.basis = t.dataset.basis; e.basisUser = true; }
  else { e.f[t.dataset.k] = t.checked; e.fu = Object.assign({}, e.f); }
  saveHist(rvAll); $("rv-tot").innerHTML = totsHTML(monthTotals());
});
$("rv-calc").addEventListener("click", () => { toCalc(monthTotals()); location.hash = "calc"; });
const moveMonth = k => { rvMonth = new Date(rvMonth.getFullYear(), rvMonth.getMonth() + k, 1); if ($("rv-smsg")) $("rv-smsg").textContent = ""; view(); };
$("rv-prev").addEventListener("click", () => moveMonth(-1));
$("rv-next").addEventListener("click", () => moveMonth(1));
// Deletes only the month shown; other months stay.
$("rv-clear").addEventListener("click", () => {
  const name = $("rv-mon").textContent, Y = rvMonth.getFullYear(), M = rvMonth.getMonth();
  if (!confirm(`Delete the ${name} roster from this phone? Other months, your calculations and History are not affected.`)) return;
  try {
    const a = JSON.parse(localStorage.getItem(HIST_KEY) || "[]").filter(o => {
      const d = dayOf({start: o.start ? new Date(o.start) : undefined, date: new Date(o.date)});
      return !(d.getFullYear() === Y && d.getMonth() === M); });
    a.length ? localStorage.setItem(HIST_KEY, JSON.stringify(a)) : localStorage.removeItem(HIST_KEY);
  } catch(e){}
  view();
});

// One month for the Monthly statement: every saved item (for rest and rolling FDTL), the month's items, its totals,
// and each layover's nights in this month.
function monthData(Y, M){
  const all = saved();
  try {
    RANGE = [ymd(new Date(Y, M, 1)), ymd(new Date(Y, M + 1, 0))];
    const items = inRange(all), s = totals(items);
    for (const e of items){ if (e.kind === "stay") e.inMonth = e.intl ? e.days : nightsIn(e); else e.paidMins = paid(e); e.roleTxt = roleShort(e); }
    return {all, items, s, trg: trgOn()};
  } finally { RANGE = null; }
}
window.__roster = {goMonth: d => { rvMonth = new Date(d.getFullYear(), d.getMonth(), 1); if (location.hash === "#roster") view(); else location.hash = "roster"; }, monthData, month: () => rvMonth, isIndia, loadCAE, parseCAE, parse, parseCAcal, parseCA2, isCAcal, parseLoose, parseICS, parseGenericICS, parseAR, loadText, render, view, pdfLines, saved, flightDetail, fr24};
if (location.hash === "#roster") view(); // the app opened on this tab before this file loaded // for testing
})();

// "Open Crew Access" on the Roster tab: Akasa Air has its own Crew Access address, IndiGo uses iCrew;
// Air India and Air India Express keep the usual Crew Access address.
(() => {
  const a = document.getElementById("rcrew"); if (!a) return;
  const note = document.querySelector(".crew-note"), usualNote = note ? note.textContent : "";
  const usual = a.href, AKASA = "https://communityportal.flightservices.cae.com/nextgen/auth/login?goto=https%3A%2F%2Fcaw-qp.crew.flightservices.cae.com",
    ICREW = "https://icrew.goindigo.in/ecrew";
  const label = t => { a.firstChild.nodeValue = t + " "; };
  const set = () => { let al = ""; try { al = window.__contract.airline(); } catch(e){}
    if (al === "indigo") { a.href = ICREW; label("Open iCrew");
      if (note) note.textContent = "Opens iCrew in its own tab. Sign in there to see your roster. Your sign-in stays on IndiGo's site: CrewVault can't see it."; }
    else { a.href = al === "akasa" ? AKASA : usual; label("Open Crew Access"); if (note) note.textContent = usualNote; } };
  set(); document.addEventListener("click", set, true); // checked again on each tap, in case the airline was changed
  document.addEventListener("change", e => { if (e.target && e.target.id === "airline") setTimeout(set, 0); }, true); // after the app has saved the new airline
})();
