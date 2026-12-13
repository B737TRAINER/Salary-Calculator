// CrewVault — Logbook: reads an electronic logbook PDF (Wingman "EBS" layout) on this phone and keeps
// each sector's date, aircraft, route, times and hours here, month by month. The PDF is not uploaded or kept,
// and the names in it (pilot in command, co-pilot) are never saved.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const KEY = "cv-logbook";
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const hm = m => { m = Math.round(m || 0); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; };
const mins = s => { const m = /^(\d{1,5}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : 0; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2, "0");

function load(){ try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch(e){ return null; } }
function save(d){ try { localStorage.setItem(KEY, JSON.stringify(d)); } catch(e){} }

function loadReader(){
  if (window.pdfjsLib) return Promise.resolve();
  return new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "lib/pdf.min.js"; s.onload = ok;
    s.onerror = () => no(new Error("The PDF reader could not load. Open the app once with internet, then try again."));
    document.head.appendChild(s);
  });
}

// ---- Reading the PDF ----
// Every page is a list of words with their position. A logbook has a left page (date, aircraft, route, ATD/ATA)
// and a right page (hours by category) for the same twelve rows; the rows line up by height.
const near = (a, b, t = 4) => Math.abs(a - b) <= t;
function words(tc){
  return tc.items.filter(i => i.str && i.str.trim()).map(i => ({s: i.str.trim(), x: i.transform[4] + (i.width || 0) / 2, x0: i.transform[4], y: i.transform[5]}));
}
const find = (w, re) => w.filter(i => re.test(i.s));
const isLeft = w => find(w, /^ATD$/).length && find(w, /^ATA$/).length && find(w, /Registration/).length;
const isRight = w => find(w, /^PIC$/).length && find(w, /Co-?pilot/i).length && find(w, /^Actual$|Instrument/).length;

function readLeft(w){
  const h = name => { const i = w.find(i => i.s === name); return i ? i.x : null; };
  const head = w.find(i => i.s === "Month"), foot = w.find(i => /hereby certify/i.test(i.s));
  if (!head) return null;
  const yr = w.filter(i => i.y > head.y).map(i => /\b(20\d\d)\b/.exec(i.s)).find(Boolean);
  let year = yr ? +yr[1] : new Date().getFullYear();
  const cols = {month: h("Month"), date: h("Date"), type: h("Type"), reg: h("Registration"), from: h("From"), to: h("To"), atd: h("ATD"), ata: h("ATA")};
  const body = w.filter(i => i.y < head.y - 4 && (!foot || i.y > foot.y + 4));
  const anchors = body.filter(i => /^\d{1,2}$/.test(i.s) && cols.date != null && near(i.x, cols.date, 14)).sort((a, b) => b.y - a.y);
  const rows = []; let lastM = -1;
  for (const a of anchors){
    const r = body.filter(i => near(i.y, a.y));
    const at = (c, re) => { const x = cols[c]; if (x == null) return ""; const c2 = r.filter(i => near(i.x, x, 22) && (!re || re.test(i.s))); return c2.length ? c2[0].s : ""; };
    const mo = MON.indexOf(at("month", /^[A-Z][a-z]{2}$/));
    if (mo < 0) continue;
    if (lastM >= 0 && mo < lastM) year++; // the page runs over into January
    lastM = mo;
    const AP = /^[A-Z0-9]{3}(\/[A-Z0-9]{4})?$/, T = /^\d{1,2}:\d{2}$/;
    rows.push({y: a.y, d: `${year}-${pad(mo + 1)}-${pad(+a.s)}`,
      t: at("type").replace(/[`'’]/g, ""), r: at("reg").replace(/[^A-Z0-9-]/gi, ""),
      f: at("from", AP).slice(0, 3), to: at("to", AP).slice(0, 3), s: at("atd", T), e: at("ata", T)});
  }
  return rows;
}

// Column headers on the right page, each marked day or night by the nearest "Day" / "Night" heading above it.
const KINDS = [[/^PIC$/, "pic"], [/^DUAL$/, "dual"], [/^Co-?pilot$/i, "sic"], [/^P1\s*\(U\/S\)$/i, "p1"], [/^P1\s*\(U\/T\)$/i, "ut"],
               [/^Actual$/, "ifa"], [/^Simulated$/, "ifs"], [/^Instruc/i, "ins"], [/^(Remarks|Total)$/, "rem"]];
function readRight(w){
  // Day / Night headings in order across the page; each "PIC" column starts the next one.
  const groups = w.filter(i => /^(Day|Night)$/.test(i.s)).sort((a, b) => a.x - b.x);
  const cols = [];
  for (const i of w) for (const [re, k] of KINDS) if (re.test(i.s)){ cols.push({k, x: i.x, y: i.y, night: false}); break; }
  let g = -1;
  for (const c of cols.sort((a, b) => a.x - b.x)){
    if (["ifa", "ifs", "ins", "rem"].includes(c.k)) continue;
    if (c.k === "pic") g++;
    c.night = !!groups[g] && groups[g].s === "Night";
  }
  if (!cols.length) return null;
  const top = Math.min(...cols.map(c => c.y));
  const vals = w.filter(i => /^\d{1,5}:\d{2}$/.test(i.s) && i.y < top - 4).map(i => {
    const c = cols.slice().sort((a, b) => Math.abs(a.x - i.x) - Math.abs(b.x - i.x))[0];
    return {y: i.y, k: c.k, night: c.night, m: mins(i.s)};
  });
  return vals;
}

function pageRows(left, right){
  return left.map(r => {
    const v = (right || []).filter(v => near(v.y, r.y));
    const sum = f => v.filter(f).reduce((a, x) => a + x.m, 0);
    const flown = x => ["pic", "dual", "sic", "p1", "ut"].includes(x.k);
    let m = sum(flown);
    if (!m && r.s && r.e){ m = mins(r.e) - mins(r.s); if (m < 0) m += 1440; } // no hours column: ATA − ATD
    const {y, ...o} = r;
    return Object.assign(o, {m, n: sum(x => flown(x) && x.night), pic: sum(x => x.k === "pic"), sic: sum(x => x.k === "sic"),
      p1: sum(x => x.k === "p1"), ut: sum(x => x.k === "ut" || x.k === "dual"), ins: sum(x => x.k === "ins"), ifa: sum(x => x.k === "ifa"), ifs: sum(x => x.k === "ifs")});
  });
}

async function readPDF(buf){
  await loadReader();
  pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
  const doc = await pdfjsLib.getDocument({data: buf}).promise;
  const out = []; let left = null, career = null;
  for (let p = 1; p <= doc.numPages; p++){
    const w = words(await (await doc.getPage(p)).getTextContent());
    if (isLeft(w)){ if (left) out.push(...pageRows(left, null)); left = readLeft(w) || []; continue; }
    if (isRight(w) && left){
      const vals = readRight(w);
      out.push(...pageRows(left, vals));
      // "Totals To Date": the lowest line of the right page; its Remarks column holds the grand total.
      const ys = [...new Set((vals || []).map(v => Math.round(v.y)))].sort((a, b) => a - b);
      const low = ys.length ? (vals || []).filter(v => near(v.y, ys[0])) : [];
      const tot = low.find(v => v.k === "rem");
      if (tot && low.length >= 3 && !left.some(r => near(r.y, ys[0]))) career = {total: tot.m, pic: low.filter(v => v.k === "pic").reduce((a, v) => a + v.m, 0), at: left.length ? left[left.length - 1].d : ""};
      left = null;
    }
  }
  if (left) out.push(...pageRows(left, null));
  return {flights: out.filter(f => f.d && (f.f || f.m)), career};
}

// ---- Keeping it on the phone ----
const keyOf = f => `${f.d} ${f.f}-${f.to} ${f.s}`;
function merge(got){
  const old = load() || {flights: []};
  const ds = got.flights.map(f => f.d).sort(), from = ds[0], to = ds[ds.length - 1];
  const kept = old.flights.filter(f => f.d < from || f.d > to); // other dates already saved stay
  const seen = new Set(), all = [];
  for (const f of [...kept, ...got.flights]) { const k = keyOf(f); if (!seen.has(k)){ seen.add(k); all.push(f); } }
  all.sort((a, b) => (a.d + a.s).localeCompare(b.d + b.s));
  const career = got.career && (!old.career || (got.career.at || "") >= (old.career.at || "")) ? got.career : old.career;
  const d = {v: 1, flights: all, career: career || null, ranges: ranges(old).concat([[from, to]]), imported: new Date().toISOString()};
  save(d);
  return {d, n: got.flights.length, from, to};
}

// The dates each logbook added here covers (first to last sector). On those dates the logbook is the record:
// roster flights aren't added, so a flight that was rostered but cancelled or swapped doesn't show up.
function ranges(d){
  d = d || load(); if (!d || !d.flights || !d.flights.length) return [];
  if (d.ranges) return d.ranges;
  const ds = d.flights.map(f => f.d).sort(); return [[ds[0], ds[ds.length - 1]]];
}
function covered(day, R){ R = R || ranges(); return R.some(([a, b]) => day >= a && day <= b); }
// The sectors as dated flights in UTC, for FDTL. Times in the logbook are UTC.
function flights(){
  const d = load(); if (!d) return [];
  return d.flights.filter(f => f.s && f.m > 0).map(f => {
    const [y, mo, da] = f.d.split("-").map(Number), [h, mi] = f.s.split(":").map(Number);
    const start = new Date(Date.UTC(y, mo - 1, da, h, mi));
    return {kind: "flight", route: `${f.f}–${f.to}`, start: start.toISOString(), date: start.toISOString(), mins: f.m, src: "logbook"};
  });
}

// ---- Sectors from the saved roster ----
// Flights flown, from the roster saved on this phone. Not included: deadhead / positioning (SOD) sectors,
// flights the pilot ticked as SOD only, and simulator or ground duties (they aren't flights).
const HIST_KEY = "srcdr-hist";
const AP = {}; // IATA → [lat, lon], from the routes map data
function airports(){
  if (Object.keys(AP).length || !window.__cvMap) return AP;
  for (const a of window.__cvMap.airports.split(";")){ const m = a.match(/^([A-Z0-9]{3})(-?[\d.]+),(-?[\d.]+)$/); if (m) AP[m[1]] = [+m[2], +m[3]]; }
  return AP;
}
// Sun elevation in degrees at a time and place (low-precision solar formula, good to a few hundredths of a degree).
function sunEl(ms, lat, lon){
  const R = Math.PI / 180, d = ms / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * R, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * R, e = (23.439 - 0.00000036 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ha = (((18.697374558 + 24.06570982441908 * d) % 24) * 15 + lon) * R - ra;
  return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha)) / R;
}
// Night flying: the minutes when the sun is more than 6° below the horizon (end of evening to start of morning
// civil twilight) where the aircraft is, taking it along a straight line between the two airports.
function nightMins(f, t, ms, mins){
  const a = airports()[f], b = AP[t]; if (!a || !b) return 0;
  let n = 0;
  for (let i = 0; i < mins; i++){ const k = (i + .5) / mins; if (sunEl(ms + (i + .5) * 6e4, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k) < -6) n++; }
  return n;
}
const captainRank = () => { try { return /^(sc|cmdr)$/.test(localStorage.getItem("aix-rank") || "sc"); } catch(e){ return true; } };
const trainer = () => !window.isTrainer || window.isTrainer();
// Seat or rank as rosters show it: "CP", "FO", or from Crew Access's own data "SCDR · PIC", "SFO".
const CAPT = /^(CP|CA|CAPT|CMD|PIC|SC|CDR|SCDR|CMDR|TRI|TRE|LTC|SLTC|DE)\b/i, FO = /^(FO|SFO|JFO|TFO|P2|FP|COP|SO)\b/i;
const nameOf = n => { n = String(n || ""); const i = n.indexOf(","); n = i < 0 ? n : n.slice(i + 1) + " " + n.slice(0, i);
  return n.replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|[\s'-])\S/g, c => c.toUpperCase()); };
const OBS = /^(OB|OBS|OBSERVER)\b/i;
function rosterSectors(){
  let h = []; try { h = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  const now = Date.now(), out = [];
  for (const e of h){
    if (e.kind !== "flight" || /^DH/i.test(e.role || "") || !(e.mins > 0)) continue;
    if (e.fu && e.fu.sod && !e.fu.block) continue; // ticked as SOD (positioning), not flown
    const rt = /^([A-Z0-9]{3})[–-]([A-Z0-9]{3})$/.exec(e.route || ""); if (!rt) continue;
    const st = new Date(e.start || e.date); if (isNaN(st) || +st > now) continue;
    const en = new Date(+st + e.mins * 6e4), u = d => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    const ck = ((e.crew && e.crew.cockpit) || []).filter(c => !c.dh && c.name);
    const self = ck.find(c => c.me), others = self ? ck.filter(c => !c.me) : ck; // "me" is known from a Crew Access sign-in
    if (OBS.test(e.role || "") || (self && OBS.test(self.pos || ""))) continue; // observer (OB) sectors aren't logged
    const pic = ck.find(c => c.pic || /\bPIC\b/.test(c.pos || ""));
    let asPIC = CAPT.test(e.role || "") || (FO.test(e.role || "") && e.instr) || (!e.role && captainRank());
    if (pic && self) asPIC = pic === self; // Crew Access says who was pilot in command
    const other = asPIC ? others.find(c => c !== pic && FO.test(c.pos || "")) || others.find(c => c !== pic && !CAPT.test(c.pos || "")) || (self ? others.find(c => c !== pic) : null)
                        : (pic && pic !== self ? pic : null) || others.find(c => CAPT.test(c.pos || ""));
    const sidOf = c => c ? String(c.sid || c.staff || "") : "";
    const n = nightMins(rt[1], rt[2], +st, e.mins);
    out.push({d: `${st.getUTCFullYear()}-${pad(st.getUTCMonth() + 1)}-${pad(st.getUTCDate())}`, t: e.ac || defType(), r: e.reg || "", f: rt[1], to: rt[2], s: u(st), e: u(en),
      m: e.mins, n, pic: asPIC ? e.mins : 0, sic: asPIC ? 0 : e.mins, p1: 0, ut: 0, ins: e.instr && trainer() ? e.mins : 0, ifa: 0, ifs: 0,
      pn: asPIC ? "Self" : other ? nameOf(other.name) : "", cn: asPIC ? (other ? nameOf(other.name) : "") : "Self", os: sidOf(other), no: e.name || "", src: "roster",
      crew: ck.map(c => ({pos: c.pos || "", name: nameOf(c.name), sid: sidOf(c), me: !!c.me}))});
  }
  return out;
}
// The pilot's own corrections, by sector: night time, aircraft type and registration. Kept on this phone.
const EDIT_KEY = "cv-lb-edit", TYPE_KEY = "cv-lb-type";
const edits = () => { try { return JSON.parse(localStorage.getItem(EDIT_KEY) || "{}"); } catch(e){ return {}; } };
const defType = () => { try { return localStorage.getItem(TYPE_KEY) || ""; } catch(e){ return ""; } };
const sKey = f => `${f.d} ${f.f}-${f.to} ${f.s}`;
function fix(f, E){
  const o = E[sKey(f)]; if (!o) return f;
  f = Object.assign({}, f, {edited: true, orig: {t: f.t || "", r: f.r || "", n: f.n || 0}});
  if (o.t != null) f.t = o.t; if (o.r != null) f.r = o.r;
  if (o.n != null) f.n = Math.min(o.n, f.m);
  return f;
}
// Everything: the logbook added here, plus roster flights it doesn't already have (same route within three hours).
const at = f => Date.UTC(+f.d.slice(0, 4), +f.d.slice(5, 7) - 1, +f.d.slice(8, 10), +(f.s || "0:0").split(":")[0], +(f.s || "0:0").split(":")[1]);
function sectors(){
  const d = load(), lb = d ? d.flights : [];
  const R = ranges(d);
  const ro = rosterSectors().filter(r => !covered(r.d, R) && !lb.some(l => l.f === r.f && l.to === r.to && Math.abs(at(l) - at(r)) < 3 * 36e5));
  const E = edits();
  return lb.concat(ro).map(f => fix(f, E)).sort((a, b) => at(a) - at(b));
}

// ---- Screen ----
// The other pilot on a sector, with their SAP ID when known.
const withWho = f => { const n = f.pn && f.pn !== "Self" ? f.pn : f.cn && f.cn !== "Self" ? f.cn : ""; return n ? "with " + n + (f.os ? ` (${f.os})` : "") : ""; };
const ymdNow = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const mLabel = k => { const [y, m] = k.split("-"); return `${MON[+m - 1]} ${y}`; };
const day = d => { const [y, m, da] = d.split("-"); return `${+da} ${MON[+m - 1]}`; };
function render(){
  const body = $("lb-body"); if (!body) return;
  const d = load() || {}, fl = sectors(), nR = fl.filter(f => f.src === "roster").length;
  $("lb-empty").hidden = fl.length > 0; body.hidden = !fl.length; $("lb-del").hidden = !(d.flights && d.flights.length);
  $("lb-dl").hidden = !fl.length;
  if (!fl.length) return;
  if (!$("lb-from").value) $("lb-from").value = fl[0].d;
  if (!$("lb-to").value) $("lb-to").value = ymdNow();
  if (document.activeElement !== $("lb-type")) $("lb-type").value = defType();
  LIST = fl;
  const months = new Map();
  for (const f of fl){ const k = f.d.slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(f); }
  const keys = [...months.keys()].sort().reverse();
  const now = new Date(), yAgo = `${now.getFullYear() - 1}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const last = fl.filter(f => f.d > yAgo), S = (l, k) => l.reduce((a, f) => a + (f[k] || 0), 0);
  $("lb-tiles").innerHTML = [["Block hours, last 12 months", hm(S(last, "m")), "big"], ["Sectors", String(last.length)], ["Night", hm(S(last, "n"))],
    ["PIC", hm(S(last, "pic"))], ["Instructional", S(last, "ins") ? hm(S(last, "ins")) : ""]].filter(t => t[1]).concat(d.career && d.career.total ? [["Total to date", hm(d.career.total)]].concat(d.career.pic ? [["PIC to date", hm(d.career.pic)]] : []) : [])
    .map(([k, v, c]) => `<div${c ? ` class="${c}"` : ""}><span>${k}</span><b>${esc(v)}</b></div>`).join("");
  // Bars: the last twelve calendar months.
  const twelve = Array.from({length: 12}, (_, i) => { const t = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; });
  const tot = k => S(months.get(k) || [], "m"), max = Math.max(60, ...twelve.map(tot));
  $("lb-bars").innerHTML = twelve.map(k => { const v = tot(k); return `<div class="c${v ? "" : " none"}"><div class="b" style="height:${Math.max(2, v / max * 100)}%"></div><span class="m">${MON[+k.slice(5) - 1][0]}</span></div>`; }).join("");
  $("lb-bars").setAttribute("aria-label", "Block hours by month: " + twelve.map(k => `${mLabel(k)} ${hm(tot(k))}`).join(", "));
  let yr = "";
  $("lb-list").innerHTML = keys.map(k => {
    const head = k.slice(0, 4) !== yr ? `${yr ? "</div>" : ""}<h2 class="group-h">${(yr = k.slice(0, 4))}</h2><div class="list">` : "";
    const l = months.get(k), parts = [["Night", S(l, "n")], ["PIC", S(l, "pic")], ["Co-pilot", S(l, "sic")], ["P1 U/S", S(l, "p1")], ["Instructional", S(l, "ins")], ["Instrument", S(l, "ifa")]].filter(p => p[1]);
    return head + `<details class="lb-m" data-m="${k}"><summary class="row"><span class="row-main"><span>${mLabel(k)}</span><small>${l.length} ${l.length === 1 ? "sector" : "sectors"}${parts.length ? " · " + parts.map(p => `${p[0]} ${hm(p[1])}`).join(" · ") : ""}</small></span><b class="num">${hm(S(l, "m"))}</b></summary>
      <table class="lb-t"><thead><tr><th>Date</th><th>Route · UTC</th><th>Aircraft</th><th class="n">Hours</th></tr></thead><tbody>${l.map(f =>
        `<tr data-k="${esc(sKey(f))}"><td>${esc(day(f.d))}${f.edited ? `<br><small class="ed">Edited</small>` : ""}</td><td>${esc(f.f)}–${esc(f.to)}<br><small>${esc(f.s)}–${esc(f.e)}</small>${withWho(f) ? `<br><small class="lb-who">${esc(withWho(f))}</small>` : ""}</td><td>${esc(f.t || (f.src === "roster" ? f.no : ""))}<br><small>${esc(f.r || (f.src === "roster" ? (f.t ? f.no : "Roster") : ""))}</small></td><td class="n">${hm(f.m)}${f.n ? `<br><small>${hm(f.n)} night</small>` : ""}</td></tr>`).join("")}</tbody></table></details>`;
  }).join("") + "</div>";
  $("lb-when").textContent = `${fl.length} sectors from ${day(fl[0].d)} ${fl[0].d.slice(0, 4)} to ${day(fl[fl.length - 1].d)} ${fl[fl.length - 1].d.slice(0, 4)}` +
    (nR ? (nR === fl.length ? ", from your saved roster." : `, ${nR} of them from your saved roster.`) : ".");
}

// ---- Download: a logbook PDF made on this phone ----
// Left page: date, aircraft, pilots, route, ATD/ATA (UTC). Right page: hours by category for the same 12 rows,
// with page totals, amounts forwarded and totals to date. A summary page closes each month.
const HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,
  667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,
  556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584]; // Helvetica, space to ~
const ascii = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[–—·]/g, "-").replace(/[^\x20-\x7e]/g, "");
const tw = (s, sz, b) => [...s].reduce((a, c) => a + (HW[c.charCodeAt(0) - 32] || 556), 0) * sz / 1000 * (b ? 1.06 : 1);
function PDF(){
  const W = 842, H = 595, pages = []; let ops = null;
  const n = v => Math.round(v * 100) / 100;
  const api = {W, H,
    page(){ ops = []; pages.push(ops); },
    line(x1, y1, x2, y2, w = .6){ ops.push(`${w} w ${n(x1)} ${n(H - y1)} m ${n(x2)} ${n(H - y2)} l S`); },
    rect(x, y, w, h, lw = .6){ ops.push(`${lw} w ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re S`); },
    fill(x, y, w, h, g){ ops.push(`${g} g ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re f 0 g`); },
    // Text centred (or left/right) in a box, shrunk to fit its width.
    text(s, x, y, w, sz = 8, o = {}){
      s = ascii(s); if (!s) return;
      let z = sz; while (z > 4 && tw(s, z, o.b) > w - 4) z -= .5;
      const tx = o.al === "l" ? x + 3 : o.al === "r" ? x + w - 3 - tw(s, z, o.b) : x + (w - tw(s, z, o.b)) / 2;
      ops.push(`BT /${o.b ? "F2" : "F1"} ${z} Tf ${n(tx)} ${n(H - y - z * .35)} Td (${s.replace(/[\\()]/g, "\\$&")}) Tj ET`);
    },
    bytes(){
      const obj = [], kids = [];
      obj.push("<< /Type /Catalog /Pages 2 0 R >>", null,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      for (const p of pages){
        const c = p.join("\n"); obj.push(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
        obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${obj.length} 0 R >>`);
        kids.push(`${obj.length} 0 R`);
      }
      obj[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
      let out = "%PDF-1.4\n", xref = [];
      obj.forEach((o, i) => { xref.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const x = out.length;
      out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + xref.map(v => String(v).padStart(10, "0") + " 00000 n \n").join("");
      out += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
      const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255;
      return b;
    }};
  return api;
}
// Hours columns on the right page.
const RC = ["sdp","sdd","snp","snd","mdp","mds","mdu","mdt","mnp","mns","mnu","mnt","ifa","ifs","ins","tot"];
function hoursOf(f){
  const o = Object.fromEntries(RC.map(k => [k, 0]));
  let night = Math.min(f.n || 0, f.m || 0);
  for (const [k, d, nk] of [["pic","mdp","mnp"],["sic","mds","mns"],["p1","mdu","mnu"],["ut","mdt","mnt"]]){
    const v = f[k] || 0, nn = Math.min(night, v); night -= nn; o[nk] += nn; o[d] += v - nn;
  }
  o.ifa = f.ifa || 0; o.ifs = f.ifs || 0; o.ins = f.ins || 0; o.tot = f.m || 0;
  return o;
}
const hmz = m => m ? hm(m) : "";
const withSid = (n, f) => n && n !== "Self" && f.os ? `${n} (${f.os})` : n || "";
function buildPDF(list, from, to){
  const P = PDF(), X0 = 36, TW = 770, TOP = 46, R1 = 22, R2 = 30, RH = 26, FH = 24;
  const made = new Date().toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
  const nice = d => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const foot = () => P.text(`Made with CrewVault on ${made}`, X0, H0 - 20, TW, 7, {al: "r"});
  const H0 = P.H;
  // Cover
  P.page();
  P.text("Pilot logbook", X0, 210, TW, 30, {b: 1});
  P.text(`${nice(from)} to ${nice(to)}`, X0, 252, TW, 15);
  P.text(`${list.length} sectors · ${hm(list.reduce((a, f) => a + f.m, 0))} hours`, X0, 278, TW, 11);
  P.text("Times are UTC. Deadhead (DH / SOD) sectors and simulator duties are not included.", X0, 330, TW, 9);
  P.text("Made on this phone from the roster and logbook saved in CrewVault. Check it against your official records before you sign.", X0, 345, TW, 9);
  foot();
  // Left page columns
  const LC = [["Month",40],["Date",34],["Type",70],["Registration",74],["Pilot In Command",150],["Co-pilot",150],["From",60],["To",60],["ATD",66],["ATA",66]];
  const lx = []; { let x = X0; for (const c of LC){ lx.push(x); x += c[1]; } lx.push(X0 + TW); }
  const RW = [38,38,38,38,52,52,52,52,52,52,52,52,46,52,52,52];
  const rx = []; { let x = X0; for (const w of RW){ rx.push(x); x += w; } rx.push(X0 + TW); }
  const yRows = TOP + R1 + R2, yFoot = yRows + 12 * RH, yEnd = yFoot + 3 * FH;
  const cum = Object.fromEntries(RC.map(k => [k, 0]));
  const months = new Map();
  for (const f of list){ const k = f.d.slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(f); }
  for (const [mk, ml] of months){
    for (let i = 0; i < ml.length; i += 12){
      const rows = ml.slice(i, i + 12);
      // Left page
      P.page();
      P.rect(X0, TOP, TW, yEnd - TOP, 1.2);
      P.line(X0, TOP + R1, lx[4], TOP + R1); P.line(lx[6], TOP + R1, lx[10], TOP + R1);
      P.text(`Year ${mk.slice(0, 4)}`, lx[0], TOP + R1 / 2, lx[2] - lx[0], 9);
      P.text("Aircraft", lx[2], TOP + R1 / 2, lx[4] - lx[2], 9);
      P.text("Route of flight", lx[6], TOP + R1 / 2, lx[8] - lx[6], 9);
      P.text("Departure time", lx[8], TOP + R1 / 2, LC[8][1], 9); P.text("Arrival time", lx[9], TOP + R1 / 2, LC[9][1], 9);
      LC.forEach((c, j) => { const tall = j === 4 || j === 5; P.text(c[0], lx[j], tall ? TOP + (R1 + R2) / 2 : TOP + R1 + R2 / 2, c[1], 9);
        if (j) P.line(lx[j], j === 1 || j === 3 || j === 7 ? TOP + R1 : TOP, lx[j], yFoot); });
      P.line(X0, yRows, X0 + TW, yRows, 1);
      for (let r = 1; r <= 12; r++) P.line(X0, yRows + r * RH, X0 + TW, yRows + r * RH, r === 12 ? 1.2 : .5);
      rows.forEach((f, r) => { const y = yRows + r * RH + RH / 2;
        [MON[+f.d.slice(5, 7) - 1], String(+f.d.slice(8, 10)), f.t, f.r, withSid(f.pn, f) || (f.pic ? "Self" : ""), withSid(f.cn, f) || (!f.pic && f.sic ? "Self" : ""), f.f, f.to, f.s, f.e]
          .forEach((v, j) => P.text(v, lx[j], y, LC[j][1], 8)); });
      P.line(lx[6], yFoot, lx[6], yEnd);
      ["Total This Page ->", "Amount Forwarded ->", "Totals To Date ->"].forEach((t, k) => { if (k) P.line(lx[6], yFoot + k * FH, X0 + TW, yFoot + k * FH); P.text(t, lx[6], yFoot + k * FH + FH / 2, X0 + TW - lx[6], 9, {al: "l"}); });
      P.text("I hereby certify that the entries in this log are true.", X0, yFoot + FH / 2, lx[6] - X0, 9, {al: "l"});
      P.text("Pilot name : ______________________      Pilot signature : ______________________", X0, yFoot + 2.5 * FH, lx[6] - X0, 9, {al: "l"});
      foot();
      // Right page
      P.page();
      P.rect(X0, TOP, TW, yEnd - TOP, 1.2);
      const g1 = TOP + 18, g2 = TOP + 34;
      P.line(X0, g1, rx[14], g1); P.line(X0, g2, rx[12], g2);
      P.text("Single engine aircraft", rx[0], TOP + 9, rx[4] - rx[0], 9); P.text("Multi engine aircraft", rx[4], TOP + 9, rx[12] - rx[4], 9);
      P.text("Instrument flying", rx[12], TOP + 9, rx[14] - rx[12], 9);
      P.text("Instruc-", rx[14], TOP + 21, RW[14], 9); P.text("tional", rx[14], TOP + 32, RW[14], 9); P.text("Total", rx[15], TOP + 26, RW[15], 9);
      [[0,2,"Day"],[2,4,"Night"],[4,8,"Day"],[8,12,"Night"]].forEach(([a, b, t]) => P.text(t, rx[a], g1 + 8, rx[b] - rx[a], 8));
      const sub = ["PIC","DUAL","PIC","DUAL","PIC","Co-pilot","P1(U/S)","P1(U/T)","PIC","Co-pilot","P1(U/S)","P1(U/T)","Actual","Simulated"];
      sub.forEach((t, j) => P.text(t, rx[j], j >= 12 ? g1 + (yRows - g1) / 2 : g2 + (yRows - g2) / 2, RW[j], 7.5));
      for (let j = 1; j < 16; j++) P.line(rx[j], [4, 12, 14, 15].includes(j) ? TOP : [2, 8, 13].includes(j) ? g1 : g2, rx[j], yEnd);
      P.line(X0, yRows, X0 + TW, yRows, 1);
      for (let r = 1; r <= 12; r++) P.line(X0, yRows + r * RH, X0 + TW, yRows + r * RH, r === 12 ? 1.2 : .5);
      const page = Object.fromEntries(RC.map(k => [k, 0]));
      rows.forEach((f, r) => { const h = hoursOf(f), y = yRows + r * RH + RH / 2;
        RC.forEach((k, j) => { page[k] += h[k]; P.text(hmz(h[k]), rx[j], y, RW[j], 8); }); });
      const fwd = Object.assign({}, cum); RC.forEach(k => cum[k] += page[k]);
      [page, fwd, cum].forEach((t, k) => { if (k) P.line(X0, yFoot + k * FH, X0 + TW, yFoot + k * FH);
        RC.forEach((c, j) => P.text(hmz(t[c]) || (k ? "0:00" : ""), rx[j], yFoot + k * FH + FH / 2, RW[j], 7.5, {b: k === 2})); });
      foot();
    }
    // Month summary
    P.page();
    P.text(`Summary for the month of ${MON[+mk.slice(5) - 1]} ${mk.slice(0, 4)}`, X0, TOP + 10, TW, 14, {b: 1});
    const SC = [["Aircraft", f => 0], ["Day", f => f.m - Math.min(f.n || 0, f.m)], ["Night", f => Math.min(f.n || 0, f.m)], ["PIC", f => f.pic], ["Co-pilot", f => f.sic], ["P1(U/S)", f => f.p1],
      ["P1(U/T)", f => f.ut], ["Instrument", f => f.ifa], ["Instructional", f => f.ins], ["Total", f => f.m]];
    const sw = TW / SC.length, types = new Map();
    for (const f of ml){ const t = f.t || (f.src === "roster" ? "From roster" : "Not given"); if (!types.has(t)) types.set(t, []); types.get(t).push(f); }
    const lines = [...types].concat([["Grand Total", ml]]), y0 = TOP + 40;
    P.rect(X0, y0, TW, (lines.length + 1) * 24, 1.2);
    SC.forEach((c, j) => { P.text(c[0], X0 + j * sw, y0 + 12, sw, 9, {b: 1}); if (j) P.line(X0 + j * sw, y0, X0 + j * sw, y0 + (lines.length + 1) * 24); });
    lines.forEach(([t, l], r) => { const y = y0 + (r + 1) * 24; P.line(X0, y, X0 + TW, y, r === lines.length - 1 ? 1 : .5);
      SC.forEach((c, j) => P.text(j ? hmz(l.reduce((a, f) => a + (c[1](f) || 0), 0)) : t, X0 + j * sw, y + 12, sw, 9, {b: r === lines.length - 1})); });
    foot();
  }
  return P.bytes();
}
function saveFile(blob, name){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function download(){
  const msg = $("lb-dmsg");
  const from = $("lb-from").value, to = $("lb-to").value;
  const list = sectors().filter(f => (!from || f.d >= from) && (!to || f.d <= to));
  if (!list.length){ msg.textContent = "No flights saved between these dates. Import your roster or add your logbook first."; return; }
  try {
    const bytes = buildPDF(list, list[0].d, list[list.length - 1].d), name = `Logbook ${list[0].d} to ${list[list.length - 1].d}.pdf`;
    msg.textContent = `Logbook made: ${list.length} sectors, ${hm(list.reduce((a, f) => a + f.m, 0))} hours.`;
    // Android app: handed to the phone's Share menu (save to Files or Drive, WhatsApp, email).
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()){ let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      const args = {b64: btoa(s), name}, p = C.Plugins && C.Plugins.CVFiles ? C.Plugins.CVFiles.sharePdf(args) : C.nativePromise("CVFiles", "sharePdf", args);
      Promise.resolve(p).catch(err => { msg.textContent = "Could not share the logbook. " + (err && err.message || ""); }); return; }
    const blob = new Blob([bytes], {type: "application/pdf"}), file = typeof File === "function" ? new File([blob], name, {type: "application/pdf"}) : null;
    // Phones: the Share sheet (Save to Files, AirDrop, WhatsApp, Mail). Computers: an ordinary download.
    if (file && matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({files: [file]})){
      navigator.share({files: [file], title: name}).catch(err => { if (err && err.name !== "AbortError") saveFile(blob, name); }); return; }
    saveFile(blob, name);
  } catch(err){ msg.textContent = "Could not make the logbook. " + (err && err.message || ""); }
}

// Correcting a sector: night time, aircraft type, registration.
let LIST = [], CUR = null;
const parseHM = v => { v = String(v || "").trim(); if (!v) return 0; const m = /^(\d{1,2})(?:[:.h ]\s*(\d{1,2}))?$/.exec(v); return m ? +m[1] * 60 + (+m[2] || 0) : NaN; };
function openEdit(k){
  const f = LIST.find(x => sKey(x) === k); if (!f) return;
  CUR = f; const o = edits()[k] || {};
  $("lb-ed-s").textContent = `${day(f.d)} ${f.d.slice(0, 4)} · ${f.f}–${f.to} · ${f.s}–${f.e} UTC · ${hm(f.m)} block`;
  $("lb-ed-type").value = f.t || ""; $("lb-ed-reg").value = f.r || ""; $("lb-ed-night").value = hm(f.n || 0);
  const was = f.orig ? f.orig.n : f.n;
  $("lb-ed-note").textContent = (f.src === "roster" ? `Worked out from the route and times: ${hm(was)} night.` : `In your logbook: ${hm(was)} night.`) + ` Night can't be more than the block time (${hm(f.m)}).`;
  $("lb-ed-undo").hidden = !Object.keys(o).length;
  const cr = f.crew || [];
  $("lb-ed-crew").innerHTML = cr.length ? `<h3 class="fd-h">Pilots on this flight</h3>` + cr.map(c => `<div class="fd-row"><span>${esc(c.pos)}</span><b>${esc(c.me ? "You" : c.name)}${c.sid ? `<small class="lb-sid">SAP ${esc(c.sid)}</small>` : ""}</b></div>`).join("") : "";
  $("lb-ed").showModal();
}
function saveEdit(){
  const f = CUR; if (!f) return;
  const n = parseHM($("lb-ed-night").value);
  if (isNaN(n) || n > f.m){ $("lb-ed-note").textContent = `Type the night time as hours:minutes, up to ${hm(f.m)}.`; $("lb-ed-night").focus(); return; }
  const E = edits(), k = sKey(f), o = {}, t = $("lb-ed-type").value.trim().toUpperCase(), r = $("lb-ed-reg").value.trim().toUpperCase();
  const orig = f.orig || {t: f.t || "", r: f.r || "", n: f.n || 0}; // as read from the roster or logbook
  if (n !== orig.n) o.n = n;
  if (t !== orig.t) o.t = t;
  if (r !== orig.r) o.r = r;
  if (Object.keys(o).length) E[k] = o; else delete E[k];
  try { localStorage.setItem(EDIT_KEY, JSON.stringify(E)); } catch(e){}
  $("lb-ed").close(); render(); keepOpen(f.d.slice(0, 7));
  if (window.toast) toast("Sector updated.");
}
function keepOpen(mk){ for (const d of document.querySelectorAll("#lb-list .lb-m")) if (d.dataset.m === mk) d.open = true; }
async function onFile(file){
  const msg = $("lb-msg");
  msg.textContent = "Reading your logbook on this phone…";
  try {
    const got = await readPDF(await file.arrayBuffer());
    if (!got.flights.length){ msg.textContent = "No logbook entries were found. Is this the logbook PDF (for example Wingman's EBS logbook)?"; return; }
    const r = merge(got);
    msg.textContent = `Read ${r.n} sectors from ${day(r.from)} ${r.from.slice(0, 4)} to ${day(r.to)} ${r.to.slice(0, 4)}. Saved on this phone.`;
    render(); try { window.__fdtl && window.__fdtl.render(); } catch(e){}
  } catch(err){ msg.textContent = "Could not read this file. " + (err && err.message || ""); }
}

function start(){
  const inp = $("lb-file");
  if (inp) inp.addEventListener("change", () => { const f = inp.files && inp.files[0]; if (f) onFile(f); inp.value = ""; });
  $("lb-list").addEventListener("click", e => { const r = e.target.closest("tr[data-k]"); if (r) openEdit(r.dataset.k); });
  $("lb-ed-f").addEventListener("submit", e => { e.preventDefault(); saveEdit(); });
  $("lb-ed-x").addEventListener("click", () => $("lb-ed").close());
  $("lb-ed-undo").addEventListener("click", () => { const E = edits(); if (CUR) delete E[sKey(CUR)]; try { localStorage.setItem(EDIT_KEY, JSON.stringify(E)); } catch(e){}
    $("lb-ed").close(); render(); if (CUR) keepOpen(CUR.d.slice(0, 7)); });
  $("lb-type").addEventListener("change", () => { try { localStorage.setItem(TYPE_KEY, $("lb-type").value.trim().toUpperCase()); } catch(e){} render(); });
  const dl = $("lb-get");
  if (dl) dl.addEventListener("click", download);
  const del = $("lb-del");
  if (del) del.addEventListener("click", () => { if (confirm("Delete the logbook saved on this phone?")){ localStorage.removeItem(KEY); $("lb-msg").textContent = ""; render(); try { window.__fdtl && window.__fdtl.render(); } catch(e){} } });
  addEventListener("hashchange", () => { if (location.hash === "#logbook") render(); });
  addEventListener("storage", e => { if (e.key === KEY || e.key === HIST_KEY) render(); });
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.CVLog = {flights, readPDF, render, KEY, covered, sectors, rosterSectors, nightMins, buildPDF};
})();
