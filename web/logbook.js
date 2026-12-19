// CrewVault — Logbook: reads a logbook on this phone (the DGCA eGCA e-Log Book PDF, the Wingman "EBS" PDF, or a CSV or Excel file) and keeps
// each sector's date, aircraft, route, times, hours and the pilots' names here, month by month. The file is not
// uploaded or kept; ID numbers printed after the names are left out.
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
  return tc.items.filter(i => i.str && i.str.trim()).map(i => ({s: i.str.trim(), x: i.transform[4] + (i.width || 0) / 2, x0: i.transform[4], x1: i.transform[4] + (i.width || 0), y: i.transform[5]}));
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
  // The pilots' names, under "Pilot In Command" and "Co pilot" (a long name wraps onto two lines).
  const hP = w.find(i => /^Pilot in Command$/i.test(i.s)), hC = w.find(i => /^Co[\s-]?pilot$/i.test(i.s));
  const names = (a, k, pic) => { if (!hP || !hC || cols.reg == null || cols.from == null) return "";
    const lo = k < anchors.length - 1 ? (a.y + anchors[k + 1].y) / 2 : a.y - 11, hi = k ? (a.y + anchors[k - 1].y) / 2 : a.y + 11;
    return cleanName(body.filter(i => i.y > lo && i.y <= hi && i.x > cols.reg + 25 && i.x < cols.from - 20 && /[A-Za-z]/.test(i.s)
      && (Math.abs(i.x - hP.x) < Math.abs(i.x - hC.x)) === pic).sort((p, q) => q.y - p.y || p.x0 - q.x0).map(i => i.s).join(" ")); };
  const rows = []; let lastM = -1;
  anchors.forEach((a, k) => {
    const r = body.filter(i => near(i.y, a.y));
    const at = (c, re) => { const x = cols[c]; if (x == null) return ""; const c2 = r.filter(i => near(i.x, x, 22) && (!re || re.test(i.s))); return c2.length ? c2[0].s : ""; };
    const mo = MON.indexOf(at("month", /^[A-Z][a-z]{2}$/));
    if (mo < 0) return;
    if (lastM >= 0 && mo < lastM) year++; // the page runs over into January
    lastM = mo;
    const AP = /^[A-Z0-9]{3}(\/[A-Z0-9]{4})?$/, T = /^\d{1,2}:\d{2}$/;
    rows.push({y: a.y, d: `${year}-${pad(mo + 1)}-${pad(+a.s)}`,
      t: at("type").replace(/[`'’]/g, ""), r: at("reg").replace(/[^A-Z0-9-]/gi, ""),
      f: at("from", AP).slice(0, 3), to: at("to", AP).slice(0, 3), s: at("atd", T), e: at("ata", T), pn: names(a, k, true), cn: names(a, k, false)});
  });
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

// ---- DGCA eGCA "e-Log Book entries" PDF ----
// One table across each page: a numbered row (Sr No) per sector, the hours under columns (1)–(17):
// single-engine (1)–(6) and multi-engine (7)–(14) day and night (Dual, PIC, Co-pilot, PI(US)), instrument simulated (15)
// and actual (16), instructional (17). Airports are ICAO codes ("*" marks an unlisted one). Rows rejected on eGCA are skipped.
const isEGCA = w => find(w, /^PI\(US\)$/).length && find(w, /^Departure$/).length && find(w, /^\(16\)$/).length;
const EG = {1: ["ut", 0], 2: ["pic", 0], 3: ["sic", 0], 4: ["ut", 1], 5: ["pic", 1], 6: ["sic", 1], 7: ["ut", 0], 8: ["pic", 0], 9: ["sic", 0], 10: ["p1", 0],
            11: ["ut", 1], 12: ["pic", 1], 13: ["sic", 1], 14: ["p1", 1], 15: ["ifs", 0], 16: ["ifa", 0], 17: ["ins", 0]};
const ICAO = {};
function iata(c){
  c = String(c || "").replace(/\*$/, "").toUpperCase();
  if (!Object.keys(ICAO).length && window.__cvMap && window.__cvMap.icao) for (const p of window.__cvMap.icao.split(";")) ICAO[p.slice(0, 4)] = p.slice(4);
  return c.length === 4 ? ICAO[c] || c : c;
}
const DMY = /^(\d{2})\/(\d{2})\/(\d{4})$/, ymd = s => { const m = DMY.exec(s); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };
function readEGCA(w, prev){
  const cols = [];
  for (const i of w){ const m = /^\((\d{1,2})\)$/.exec(i.s); if (m && EG[+m[1]]) cols.push({n: +m[1], x: i.x0, y: i.y}); }
  if (cols.length < 12) return [];
  const top = Math.min(...cols.map(c => c.y)), hours0 = Math.min(...cols.map(c => c.x)) - 3;
  const head = re => w.filter(i => re.test(i.s) && i.y > top).sort((a, b) => a.x0 - b.x0);
  const xT = (head(/^Type$/)[0] || {}).x0, xR = (head(/^RegVT$|^Reg/)[0] || {}).x0, xE = (head(/^Engines$/)[0] || {}).x0, xS = (head(/^Status$/)[0] || {}).x0;
  const xF = (head(/^From$/)[0] || {}).x0, xTo = (head(/^To$/)[0] || {}).x0;
  const xP = (head(/^Pilot in Command$/i)[0] || {}).x0, xC = (head(/^Co-?pilot or student$/i)[0] || {}).x0;
  const body = w.filter(i => i.y < top - 3);
  const dates = body.filter(i => DMY.test(i.s));
  const anchors = body.filter(i => /^\d{1,5}$/.test(i.s) && dates.some(d => near(d.y, i.y, 2) && d.x0 > i.x0 && d.x0 - i.x0 < 60))
    .filter(i => !body.some(o => near(o.y, i.y, 2) && o.x0 < i.x0 - 2)).sort((a, b) => b.y - a.y);
  const out = [];
  // A row cut by the page break: the rest of its registration or type is at the top of the next page.
  if (prev && anchors.length){
    const rest = x0 => x0 == null ? "" : body.filter(i => i.y > anchors[0].y + 6 && i.x0 >= x0 - 3 && i.x0 < x0 + 20).map(i => i.s).join("");
    if (/-$/.test(prev.r)) prev.r += rest(xR).replace(/[^A-Z0-9]/gi, "").toUpperCase();
    if (/-$/.test(prev.t)) prev.t += rest(xT).replace(/\s+/g, "").toUpperCase();
  }
  anchors.forEach((a, k) => {
    const hi = k ? (anchors[k - 1].y + a.y) / 2 : a.y + 6, lo = k < anchors.length - 1 ? (anchors[k + 1].y + a.y) / 2 : a.y - 16;
    const band = body.filter(i => i.y <= hi && i.y > lo), line = band.filter(i => near(i.y, a.y, 2));
    if (xS != null && band.some(i => i.x0 >= xS - 3 && /Rejected/i.test(i.s))) return;
    const ds = line.filter(i => DMY.test(i.s)).sort((x, y) => x.x0 - y.x0);
    const apAt = x => { const i = x == null ? null : line.find(i => near(i.x0, x, 3) && /^[A-Za-z]{3,4}\*?$/.test(i.s)); return i ? i.s : ""; };
    const ap = xF != null && xTo != null ? [{s: apAt(xF)}, {s: apAt(xTo)}] : line.filter(i => /^[A-Z]{4}\*?$/.test(i.s) && i.s !== "MULTI" && i.x0 < hours0).sort((x, y) => x.x0 - y.x0);
    const tm = line.filter(i => /^\d{1,2}:\d{2}$/.test(i.s)).sort((x, y) => x.x0 - y.x0);
    // Type and registration wrap onto two lines ("VT-" / "BXK", "B 737-" / "800NG") either side of the row's line.
    const cell = (x0, x1) => { if (x0 == null) return "";
      const c = band.filter(i => i.x0 >= x0 - 3 && (x1 == null || i.x0 < x1 - 3) && Math.abs(i.y - a.y) <= 6);
      const one = c.filter(i => !/-$/.test(i.s)).sort((x, y) => Math.abs(x.y - a.y) - Math.abs(y.y - a.y));
      const head = c.filter(i => /-$/.test(i.s) && i.y >= a.y - 1).sort((x, y) => x.y - y.y)[0];
      if (!head) return one[0] ? one[0].s : "";
      const tail = one.filter(i => i.y < head.y - 2).sort((x, y) => y.y - x.y)[0];
      return head.s + (tail ? tail.s : ""); };
    const r = {d: ymd((ds[1] || ds[0] || {}).s), t: cell(xT, xR).replace(/\s+/g, "").toUpperCase().replace(/^B737-8AL$/, "B737-800"), r: cell(xR, xE).replace(/[^A-Z0-9-]/gi, "").toUpperCase(),
      f: iata(ap[0] && ap[0].s), to: iata(ap[1] && ap[1].s), s: "", e: "", m: 0, n: 0, pic: 0, sic: 0, p1: 0, ut: 0, ins: 0, ifa: 0, ifs: 0};
    const clock = tm.filter(i => i.x0 < hours0); r.s = clock[0] ? clock[0].s.padStart(5, "0") : ""; r.e = clock[1] ? clock[1].s.padStart(5, "0") : "";
    for (const i of tm.filter(i => i.x0 >= hours0)){
      const c = cols.slice().sort((p, q) => Math.abs(p.x - i.x0) - Math.abs(q.x - i.x0))[0]; if (!c || Math.abs(c.x - i.x0) > 8) continue;
      const [k2, night] = EG[c.n], v = mins(i.s);
      r[k2] += v; if (["pic", "sic", "p1", "ut"].includes(k2)){ r.m += v; if (night) r.n += v; }
    }
    if (!r.m && r.s && r.e){ r.m = mins(r.e) - mins(r.s); if (r.m < 0) r.m += 1440; }
    // The pilots' names (the co-pilot's has their eGCA ID after it, left out).
    const nm = (x0, x1) => x0 == null || x1 == null ? "" : cleanName(band.filter(i => i.x0 >= x0 - 3 && i.x0 < x1 - 3 && Math.abs(i.y - a.y) <= 7).sort((p, q) => q.y - p.y || p.x0 - q.x0).map(i => i.s).join(" "));
    r.pn = nm(xP, xC); r.cn = nm(xC, xF);
    // The co-pilot's eGCA ID (for example IPLTM2020017171), kept for the eGCA upload; it isn't shown with the name.
    if (xC != null && xF != null){ const idw = band.filter(i => i.x0 >= xC - 3 && i.x0 < xF - 3 && Math.abs(i.y - a.y) <= 7).map(i => i.s).join(" ");
      const im = /(?:^|[\s(])([A-Z]{4,6}\d{8,12})(?=$|[\s)])/.exec(idw); if (im) r.ce = im[1]; }
    if (r.d) out.push(r);
  });
  return out;
}

// ---- Any other logbook PDF laid out as a table ----
// Rows are the lines that start with a date; columns come from where the values sit, and each column's heading is
// every heading word above it (so "Departure" over "Place" and "Time" gives "Departure place", "Departure time").
// The rows then read like a spreadsheet. A page with no dates (the right-hand page of a two-page spread) is read
// on the rows of the page before it.
const DATE1 = /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-/. ][A-Za-z]{3,9}[-/. ,]+\d{2,4})$/;
function lines(w){
  const L = [];
  for (const i of w.slice().sort((a, b) => b.y - a.y)){ const l = L.find(l => Math.abs(l.y - i.y) <= 2.5); if (l) l.items.push(i); else L.push({y: i.y, items: [i]}); }
  return L;
}
function readGrid(w, prev){
  const L = lines(w);
  let anchors = L.filter(l => l.items.some(i => DATE1.test(i.s)));
  const paired = !anchors.length && prev && prev.ys && prev.ys.length;
  if (paired) anchors = prev.ys.map(y => L.find(l => Math.abs(l.y - y) <= 3) || {y, items: []});
  if (!anchors.length) return null;
  const gaps = anchors.slice(1).map((a, k) => anchors[k].y - a.y).filter(g => g > 3).sort((a, b) => a - b), gap = gaps.length ? gaps[gaps.length >> 1] : 14;
  const topY = anchors[0].y, rowOf = (a, k) => { const hi = k ? (anchors[k - 1].y + a.y) / 2 : a.y + gap / 2, lo = k < anchors.length - 1 ? (anchors[k + 1].y + a.y) / 2 : a.y - gap / 2;
    return w.filter(i => i.y <= hi && i.y > lo); };
  // Columns: the spans the values cover, joined where they overlap.
  const vals = anchors.flatMap(a => a.items);
  const spans = vals.map(i => [i.x0, Math.max(i.x1, i.x0 + 2)]).sort((a, b) => a[0] - b[0]), cols = [];
  for (const [a, b] of spans){ const c = cols[cols.length - 1]; if (c && a <= c[1] + 1) c[1] = Math.max(c[1], b); else cols.push([a, b]); }
  if (cols.length < 3) return null;
  const head = w.filter(i => i.y > topY + 3 && i.y < topY + 140 && !DATE1.test(i.s));
  // Two headings read as one ("FROM TO" over two columns): one word to each column.
  const over = i => cols.filter(([a, b]) => i.x0 <= b + 2 && i.x1 >= a - 2);
  const hw = head.flatMap(i => { const c = over(i), ws = i.s.split(/\s+/);
    return c.length > 1 && ws.length === c.length ? ws.map((s, k) => ({s, y: i.y, x0: c[k][0], x1: c[k][1]})) : [i]; });
  const heads = cols.map(([a, b]) => hw.filter(i => (i.x0 <= b + 2 && i.x1 >= a - 2)).sort((p, q) => q.y - p.y || p.x0 - q.x0).map(i => i.s).join(" "));
  const T = /^(\d{1,5}[:.]\d{2}|\d+)$/;
  const rows = anchors.map((a, k) => { const band = rowOf(a, k);
    return cols.map(([x0, x1]) => { const inCol = i => i.x0 + (i.x1 - i.x0) / 2 >= x0 - 1 && i.x0 + (i.x1 - i.x0) / 2 <= x1 + 1;
      const own = a.items.filter(inCol).sort((p, q) => p.x0 - q.x0).map(i => i.s).join(" ");
      if (own && !/-$/.test(own)) return own;
      const more = band.filter(i => inCol(i) && !a.items.includes(i) && !T.test(i.s)).sort((p, q) => q.y - p.y || p.x0 - q.x0).map(i => i.s).join("");
      return own + more; }); });
  return {heads, rows, ys: anchors.map(a => a.y), paired};
}

async function readPDF(buf){
  await loadReader();
  pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
  const doc = await pdfjsLib.getDocument({data: buf}).promise;
  const out = []; let left = null, career = null, grid = null, table = [], anyText = false;
  const flush = () => { if (table.length){ out.push(...readTable(table)); table = []; } };
  for (let p = 1; p <= doc.numPages; p++){
    const w = words(await (await doc.getPage(p)).getTextContent());
    if (w.length > 20) anyText = true;
    if (isEGCA(w)){ out.push(...readEGCA(w, out[out.length - 1])); continue; }
    if (!isLeft(w) && !(isRight(w) && left)){
      // Any other layout: a page of the table (its rows join those of the page before when the headings match),
      // or the right-hand page of a two-page spread, joined row by row to the left-hand page before it.
      const g = readGrid(w, grid);
      if (!g){ grid = null; continue; }
      if (g.paired && table.length && table.length - 1 >= g.rows.length){
        const n = g.rows.length, start = table.length - n; table[0] = table[0].concat(g.heads);
        const width = table[0].length - g.heads.length;
        for (let k = 0; k < n; k++) table[start + k] = table[start + k].concat(Array(Math.max(0, width - table[start + k].length)).fill(""), g.rows[k]);
        grid = null; continue;
      }
      const same = table.length && g.heads.join("|") === table[0].join("|");
      if (!same){ flush(); table = [g.heads]; }
      table.push(...g.rows); grid = g; continue;
    }
    flush(); grid = null;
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
  flush();
  if (left) out.push(...pageRows(left, null));
  return {flights: markSelf(out.filter(f => f.d && (f.f || f.m))), career, text: anyText};
}

// ---- CSV and Excel (.xlsx) logbooks from other apps ----
// The columns are found by their headings (Date, From, To, Out/In, Type, Registration, Total, Night, PIC, SIC…),
// so exports from most logbook apps read without setting anything up.
function csvRows(text){
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/).slice(0, 30).join("\n");
  const cnt = ch => (first.match(new RegExp(ch === "\t" ? "\\t" : "\\" + ch, "g")) || []).length;
  const sep = [",", ";", "\t", "|"].sort((a, b) => cnt(b) - cnt(a))[0];
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++){
    const c = text[i];
    if (q){ if (c === '"'){ if (text[i + 1] === '"'){ cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true; else if (c === sep){ row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r"){ if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length){ row.push(cell); rows.push(row); }
  return rows;
}
// A minimal .xlsx reader: the file is a zip of XML parts; the first sheet's cells are read, numbers kept as numbers.
async function unzip(buf, want){
  const v = new DataView(buf), u8 = new Uint8Array(buf), out = {};
  let e = -1; for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50){ e = i; break; }
  if (e < 0) throw new Error("This doesn't look like an Excel (.xlsx) file.");
  let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true), dec = new TextDecoder();
  for (let k = 0; k < n; k++){
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!want(name)) continue;
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u8.subarray(start, start + size);
    if (method === 0) out[name] = dec.decode(data);
    else if (method === 8){
      if (typeof DecompressionStream === "undefined") throw new Error("This phone can't open Excel files. Save the logbook as CSV and add that.");
      out[name] = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
  }
  return out;
}
async function xlsxRows(buf){
  const f = await unzip(buf, n => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  const X = t => new DOMParser().parseFromString(t || "<x/>", "application/xml");
  const ss = [...X(f["xl/sharedStrings.xml"]).getElementsByTagName("si")].map(si => [...si.getElementsByTagName("t")].map(t => t.textContent).join(""));
  let sheet = null;
  const wb = X(f["xl/workbook.xml"]).getElementsByTagName("sheet")[0], rels = X(f["xl/_rels/workbook.xml.rels"]).getElementsByTagName("Relationship");
  if (wb){ const id = wb.getAttribute("r:id") || [...wb.attributes].find(a => /:id$/.test(a.name))?.value;
    const r = [...rels].find(r => r.getAttribute("Id") === id); if (r) sheet = "xl/" + r.getAttribute("Target").replace(/^\/?xl\//, "").replace(/^\//, ""); }
  if (!sheet || !f[sheet]) sheet = Object.keys(f).filter(n => /worksheets\//.test(n)).sort()[0];
  if (!sheet) throw new Error("No sheet was found in this Excel file.");
  const col = r => { let c = 0; for (const ch of r.replace(/\d+$/, "")) c = c * 26 + ch.charCodeAt(0) - 64; return c - 1; };
  return [...X(f[sheet]).getElementsByTagName("row")].map(row => { const a = [];
    for (const c of row.getElementsByTagName("c")){
      const t = c.getAttribute("t"), vEl = c.getElementsByTagName("v")[0], val = vEl ? vEl.textContent : "";
      a[col(c.getAttribute("r") || "A1")] = t === "s" ? ss[+val] : t === "inlineStr" ? [...c.getElementsByTagName("t")].map(x => x.textContent).join("") : t === "str" || t === "b" || t === "e" ? val : val === "" ? "" : +val;
    }
    return Array.from(a, x => x == null ? "" : x); });
}
const COLS = [
  ["pn", /^(pic name|name of pic|name pic|pilot in command name|name of pilot in command|captain name|name of captain|commander|commander name|pic crew|pic p1 crew|pilot1 name|pilot 1 name|p1 name|name p1)$/],
  ["cn", /^(sic name|name of sic|name sic|co pilot name|name of co pilot|co pilot or student|first officer|first officer name|fo name|sic crew|sic p2 crew|pilot2 name|pilot 2 name|p2 name|name p2)$/],
  ["d", /^(date|flight date|date of flight|pilotlog date|pilot log date|dep date|departure date|day|date utc|date lt)$/],
  ["f", /^(from|af dep|dep|departure|origin|orig|dep place|departure place|dep airport|departure airport|dep icao|dep iata|from airport|dep ap|dep apt|place of departure|departure aerodrome|from icao)$/],
  ["to", /^(to|af arr|arr|arrival|dest|destination|arr place|arrival place|arr airport|arrival airport|arr icao|arr iata|to airport|arr ap|arr apt|place of arrival|arrival aerodrome|to icao)$/],
  ["s", /^(out|time out|off block|offblock|block off|block out|dep time|departure time|atd|chocks off|off blocks|dep utc|departure utc|time off block|off|time dep|departure time utc|dep time utc)$/],
  ["e", /^(in|time in|on block|onblock|block on|block in|arr time|arrival time|ata|chocks on|on blocks|arr utc|arrival utc|time on block|on|time arr|arrival time utc|arr time utc)$/],
  ["t", /^(type|aircraft type|ac type|ac model|model|type code|aircraft model|make model|ac|aircraft make model|typecode)$/],
  ["r", /^(reg|registration|aircraft reg|ac reg|tail|tail number|aircraft id|aircraftid|ident|aircraft|aircraft registration|registration no)$/],
  ["m", /^(total|total time|time total|block|block time|blocktime|total flight time|flight time|duration|total block|total duration|hours|total hours|totaltime|time block|block hours)$/],
  ["n", /^(night|night time|time night|night hours)$/],
  ["pic", /^(pic|time pic|pic time|p1|captain|pic hours)$/],
  ["sic", /^(sic|co pilot|copilot|time sic|sic time|p2|co pilot time|sic hours)$/],
  ["p1", /^(picus|pi us|p1 us|p1us|time picus|pic us|pi u s|p1 u s|time p1 us|p1 u t)$/],
  ["ut", /^(dual|dual received|time dual|dual time|dualreceived)$/],
  ["ifa", /^(actual instrument|actual|imc|time imc|actual inst|instrument actual|ifr|time ifr|actualinstrument)$/],
  ["ifs", /^(simulated instrument|simulated|hood|sim instrument|simulatedinstrument)$/],
  ["ins", /^(instructor|instructional|dual given|time instructor|instr|instruction given|dualgiven)$/],
  ["rt", /^(route|sector|route of flight|routing|sector from to)$/]];
const norm = h => String(h == null ? "" : h).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// Headings worded another way (a Jeppesen-style "Type of piloting time — Pilot in command", "Route of flight — From"):
// matched by their key words once the exact names above are taken.
const FUZZY = [
  ["cn", /\b(sic|co ?pilot|second in command|p2|pilot ?2|student)\b.*\b(name|crew)\b|\bname\b.*\b(sic|co ?pilot|second in command|p2|pilot ?2)\b/],
  ["pn", /\b(pic|pilot in command|captain|commander|p1|pilot ?1)\b.*\b(name|crew)\b|\bname\b.*\b(pic|pilot in command|captain|commander|p1|pilot ?1)\b/],
  ["p1", /\b(picus|pi us|p1 u ?s|pic u ?s|pi u s|under supervision|p1 us)\b/],
  ["ifs", /\b(simulated|hood)\b/, /simulator|ffs|fstd|synthetic/],
  ["ifa", /\b(actual|imc)\b/, /date/],
  ["ins", /\b(instruct\w*|dual given|cfi)\b/, /approach|app\b|nr\b/],
  ["ut", /\bdual\b/, /given|instruct/],
  ["sic", /\b(sic|co ?pilot|second in command|p2|copilot)\b/],
  ["pic", /\b(pic|pilot in command|p1|captain|command)\b/, /\bu ?s\b|\bus\b|super|second/],
  ["n", /\bnight\b/, /landing|ldg|ldgs/],
  ["m", /\b(total|block|duration)\b/, /landing|ldg|night|instrument|to date|forward|page|approach|distance/],
  ["d", /\bdate\b/, /entry|issue|expir|birth/],
  ["f", /\b(from|origin)\b|\bdep\w* (place|airport|aerodrome|apt|ap|point|stn|station|icao|iata)\b/],
  ["to", /\b(to|dest\w*)\b|\barr\w* (place|airport|aerodrome|apt|ap|point|stn|station|icao|iata)\b/, /date|total|time|duration/],
  ["rt", /\b(route|sector|routing)\b/, /time|total|duration|distance|nr|number|\bfrom\b|\bto\b/],
  ["s", /\b(out|off|off ?blocks?|block off|chocks off|atd|takeoff time)\b|\bdep\w* time\b|\btime dep\w*\b/],
  ["e", /(^| )(in|on|on ?blocks?|block on|chocks on|ata|landing time)$|\barr\w* time\b|\btime arr\w*\b/],
  ["t", /\b(type|model|make)\b/, /piloting|category|class|engine|flight$/],
  ["r", /\b(ident\w*|registration|reg|tail|aircraft id|marks)\b/]];
function headMap(cells){
  const map = {}, used = new Set();
  cells.forEach((h, i) => { const n = norm(h); for (const [k, re] of COLS) if (map[k] == null && re.test(n)){ map[k] = i; used.add(i); break; } });
  for (const [k, re, no] of FUZZY){ if (map[k] != null) continue;
    const i = cells.findIndex((h, j) => { const n = norm(h); return !used.has(j) && n && re.test(n) && !(no && no.test(n)); });
    if (i >= 0){ map[k] = i; used.add(i); } }
  return map;
}
const MONS = {jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12};
function tableDate(v, dmy){
  if (typeof v === "number" && v > 20000 && v < 80000){ const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  v = String(v || "").trim(); let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v))) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  if ((m = /^(\d{1,2})[-/. ]([A-Za-z]{3})[A-Za-z]*[-/. ,]+(\d{2,4})/.exec(v)) && MONS[m[2].toLowerCase()]) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${pad(MONS[m[2].toLowerCase()])}-${pad(+m[1])}`;
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(v))){ const y = m[3].length === 2 ? "20" + m[3] : m[3], a = +m[1], b = +m[2];
    const [dd, mm] = dmy ? [a, b] : [b, a]; if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return ""; return `${y}-${pad(mm)}-${pad(dd)}`; }
  return "";
}
function tableTime(v){
  if (typeof v === "number"){ const f = v % 1; const m = Math.round(f * 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
  v = String(v || "").trim(); let m;
  if ((m = /(\d{1,2}):(\d{2})/.exec(v))) return `${pad(+m[1])}:${m[2]}`;
  if ((m = /^(\d{3,4})Z?$/.exec(v))){ const t = m[1].padStart(4, "0"); return `${t.slice(0, 2)}:${t.slice(2)}`; }
  return "";
}
function tableDur(v, frac){
  if (v === "" || v == null) return 0;
  if (typeof v === "number") return Math.round(frac ? v * 1440 : v * 60);
  v = String(v).trim(); let m;
  if ((m = /^(\d{1,5}):(\d{2})(:\d{2})?$/.exec(v))) return +m[1] * 60 + +m[2];
  if ((m = /^(\d+(?:[.,]\d+)?)$/.exec(v))) return Math.round(parseFloat(m[1].replace(",", ".")) * 60);
  return 0;
}
function readTable(rows){
  // The heading row: the first one (two rows together for a two-line heading) naming a date and a route or a total.
  let hi = -1, map = null;
  const two = i => { const up = rows[i - 1] || [], low = rows[i] || []; let fill = "";
    return headMap(low.map((c, j) => { if (String(up[j] || "").trim()) fill = up[j]; return norm(c) ? (norm(fill) + " " + norm(c)).trim() : up[j] || c; })); };
  const ok = m => m.d != null && ((m.f != null && m.to != null) || m.rt != null || m.m != null), size = m => Object.keys(m).length;
  for (let i = 0; i < Math.min(rows.length, 400) && hi < 0; i++){
    for (const m of [headMap(rows[i]), two(i)]) if (ok(m)){ hi = i; map = m; break; }
    // A heading over two lines (Departure → Place, Time): the second line names more columns.
    if (hi === i && i + 1 < rows.length){ const m2 = two(i + 1); if (ok(m2) && size(m2) > size(map)){ hi = i + 1; map = m2; } }
  }
  if (hi < 0) return [];
  const body = [];
  for (let i = hi + 1; i < rows.length; i++){ const r = rows[i]; if (!r.some(c => String(c).trim())){ if (body.length) break; continue; } body.push(r); }
  // A "Pilot in command" or "Co-pilot" column holding names, not hours.
  for (const [k, nk] of [["pic", "pn"], ["sic", "cn"]]) if (map[k] != null && map[nk] == null){
    const v = body.map(r => String(r[map[k]] == null ? "" : r[map[k]]).trim()).filter(Boolean);
    if (v.length && v.filter(x => /[A-Za-z]{2}/.test(x)).length > v.length / 2){ map[nk] = map[k]; delete map[k]; } }
  // A name column holding hours instead ("First Officer" 2:35): read as hours.
  for (const [k, nk] of [["pic", "pn"], ["sic", "cn"]]) if (map[nk] != null && map[k] == null){
    const v = body.map(r => r[map[nk]]).filter(x => String(x == null ? "" : x).trim());
    if (v.length && v.every(x => typeof x === "number" || /^\d{1,5}([:.,]\d{1,2})?$/.test(String(x).trim()))){ map[k] = map[nk]; delete map[nk]; } }
  // Day and month order: day first unless a date only makes sense month first (like 12/31/2026).
  let dmy = true;
  for (const r of body){ const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(String(r[map.d] || "").trim()); if (m){ if (+m[1] > 12){ dmy = true; break; } if (+m[2] > 12){ dmy = false; break; } } }
  // Hours given as fractions of a day (Excel time cells) rather than decimal hours.
  // and hours given as whole minutes (some apps export 165 for 2:45).
  const frac = {}, inMin = {};
  for (const k of ["m", "n", "pic", "sic", "p1", "ut", "ifa", "ifs", "ins"]) if (map[k] != null){
    const nums = body.map(r => r[map[k]]).filter(v => typeof v === "number" && v > 0); frac[k] = nums.length > 0 && nums.every(v => v < 1);
    const txt = body.map(r => String(r[map[k]] == null ? "" : r[map[k]]).trim()).filter(v => v && v !== "0");
    inMin[k] = txt.length > 0 && txt.every(v => /^\d+$/.test(v)) && txt.some(v => +v > 24); }
  const out = [];
  for (const r of body){
    const get = k => map[k] == null ? "" : r[map[k]];
    const d = tableDate(get("d"), dmy); if (!d) continue;
    const f = {d, t: String(get("t") || "").trim().toUpperCase(), r: String(get("r") || "").trim().toUpperCase(), f: iata(String(get("f") || "").trim()), to: iata(String(get("to") || "").trim()),
      s: tableTime(get("s")), e: tableTime(get("e")), src: "table", pn: cleanName(get("pn")), cn: cleanName(get("cn"))};
    if ((!f.f || !f.to) && map.rt != null){ const c = String(get("rt") || "").toUpperCase().match(/\b[A-Z]{3,4}\b/g) || []; if (c.length >= 2){ f.f = iata(c[0]); f.to = iata(c[c.length - 1]); } }
    for (const k of ["m", "n", "pic", "sic", "p1", "ut", "ifa", "ifs", "ins"]) f[k] = inMin[k] ? Math.round(+get(k) || 0) : tableDur(get(k), frac[k]);
    if (!f.m) f.m = f.pic + f.sic + f.p1 + f.ut;
    if (!f.m && f.s && f.e){ f.m = mins(f.e) - mins(f.s); if (f.m < 0) f.m += 1440; }
    if (!f.m && !(f.f && f.to)) continue;
    if (map.n == null && f.s && f.m){ const [y, mo, da] = d.split("-").map(Number), [h, mi] = f.s.split(":").map(Number); f.n = nightMins(f.f, f.to, Date.UTC(y, mo - 1, da, h, mi), f.m); }
    out.push(f);
  }
  return out;
}
// A photo or scan of a printed logbook: the words are read on this phone (text recognition), then read as a table.
// Reading a picture can get a figure wrong, so these sectors are shown to check before they're saved.
async function readPhoto(file){
  if (!window.__ocr) throw new Error("The photo reader isn't available. Open the app once with internet, then try again.");
  const say = t => { const m = $("lb-msg"); if (m) m.textContent = t; };
  const pages = await window.__ocr.photoWords(file, say);
  const out = []; let table = [], grid = null;
  for (const w of pages){ const g = readGrid(w, grid); if (!g) continue;
    if (g.paired && table.length){ const n = g.rows.length, start = Math.max(1, table.length - n); table[0] = table[0].concat(g.heads);
      for (let k = 0; k < n && start + k < table.length; k++) table[start + k] = table[start + k].concat(g.rows[k]); grid = null; continue; }
    if (table.length) out.push(...readTable(table)); table = [g.heads, ...g.rows]; grid = g; }
  if (table.length) out.push(...readTable(table));
  return {flights: out, career: null, review: true};
}
async function readFile(file){ const got = await readAny(file); markSelf(got.flights); return got; }
async function readAny(file){
  const name = (file.name || "").toLowerCase(), buf = await file.arrayBuffer(), u8 = new Uint8Array(buf.slice(0, 8));
  const isPDF = u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46, isZip = u8[0] === 0x50 && u8[1] === 0x4b;
  const isImg = /^image\//.test(file.type || "") || /\.(jpe?g|png|heic|heif|webp|gif|bmp|tiff?)$/.test(name);
  if (isPDF){ const got = await readPDF(buf); if (got.flights.length || got.text) return got; return readPhoto(file); } // no text in it: a scan
  if (isImg) return readPhoto(file);
  if (/\.xls$/.test(name) || (u8[0] === 0xd0 && u8[1] === 0xcf)) throw new Error("This is an older Excel file (.xls). Open it in Excel or Numbers, save it as .xlsx or CSV, and add that.");
  if (isZip) return {flights: readTable(await xlsxRows(buf)), career: null};
  return {flights: readTable(csvRows(new TextDecoder().decode(buf))), career: null};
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
// A name as a logbook prints it, without the ID number in brackets after it.
const cleanName = s => String(s == null ? "" : s).replace(/\([^)]*\)?/g, " ").replace(/[\d()\[\]#]/g, " ").replace(/\s+/g, " ").trim().replace(/^[-.,\s]+|[-.,\s]+$/g, "");
// The pilot's own name is on every sector of their logbook: the commonest name in the file (with or without a middle
// name) is shown as "Self", like on sectors from the roster.
function markSelf(list){
  const words = n => n.toLowerCase().split(/[\s,.]+/).filter(Boolean), c = new Map();
  for (const f of list) for (const n of new Set([f.pn, f.cn].filter(Boolean).map(n => words(n).join(" ")))) c.set(n, (c.get(n) || 0) + 1);
  const [top, next] = [...c].sort((a, b) => b[1] - a[1]);
  const me = top && top[0] !== "self" && top[1] >= Math.max(2, list.length * .6) && (!next || top[1] > next[1] * 1.5) ? words(top[0]) : null;
  const isMe = n => { const w = words(n); if (w.join(" ") === "self") return true; if (!me || w.length < 2) return false;
    const [a, b] = w.length <= me.length ? [w, me] : [me, w]; return a.every(x => b.includes(x)); };
  for (const f of list) for (const k of ["pn", "cn"]){
    if (!f[k] || f[k] === "Self"){ if (!f[k]) delete f[k]; continue; }
    f[k] = isMe(f[k]) ? "Self" : nameOf(f[k]); }
  return list;
}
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
// Take-off and landing ticks, one pair per flight sector, kept on this phone (for recency)
const TOL_KEY = "cv-tol";
const tol = () => { try { return JSON.parse(localStorage.getItem(TOL_KEY) || "{}"); } catch(e){ return {}; } };
const tolOf = f => tol()[sKey(f)] || {};
function tolSet(k, w){ const T = tol(), o = Object.assign({}, T[k]); if (o[w]) delete o[w]; else o[w] = 1;
  if (Object.keys(o).length) T[k] = o; else delete T[k]; try { localStorage.setItem(TOL_KEY, JSON.stringify(T)); } catch(e){} return o; }
const tks = f => { const o = tolOf(f), k = esc(sKey(f));
  return `<span class="lb-tks">${[["to", "T/O"], ["ld", "LDG"]].map(([w, n]) => `<button type="button" class="lb-tk${o[w] ? " on" : ""}" data-tk="${w}" data-tks="${k}" aria-pressed="${!!o[w]}" aria-label="${n} on this sector">${o[w] ? "✓ " : ""}${n}</button>`).join("")}</span>`; };
function fix(f, E){
  const o = E[sKey(f)]; if (!o) return f;
  f = Object.assign({}, f, {edited: true, orig: {t: f.t || "", r: f.r || "", n: f.n || 0}});
  if (o.t != null) f.t = o.t; if (o.r != null) f.r = o.r;
  if (o.n != null) f.n = Math.min(o.n, f.m);
  if (o.eg != null) f.eg = o.eg;
  if (o.ld != null) f.ld = o.ld;
  if (o.ln != null) f.ln = o.ln;
  return f;
}
// ---- eGCA IDs of the other pilots ----
// Learnt from the eGCA e-Log Book PDF (printed after the co-pilot's name) and from IDs typed in, by SAP ID and by name.
const EGID_KEY = "cv-egca-ids", EGID = /^[A-Z]{4,6}\d{8,12}$/;
const egIds = () => { try { return JSON.parse(localStorage.getItem(EGID_KEY) || "{}"); } catch(e){ return {}; } };
const nk = n => String(n || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const otherOf = f => f.pn && f.pn !== "Self" ? f.pn : f.cn && f.cn !== "Self" ? f.cn : "";
function rememberId(f, id){
  const M = egIds(), n = nk(otherOf(f)); if (!EGID.test(id)) return;
  if (f.os) M["sap:" + f.os] = id; if (n) M["n:" + n] = id;
  try { localStorage.setItem(EGID_KEY, JSON.stringify(M)); } catch(e){}
}
// The other pilot's eGCA ID for a sector: typed for this sector, read from the eGCA PDF, or known from another sector.
function egcaIdOf(f, M, lb){
  if (f.eg) return f.eg; if (f.ce) return f.ce;
  M = M || egIds(); if (f.os && M["sap:" + f.os]) return M["sap:" + f.os];
  const n = nk(otherOf(f)); if (!n) return "";
  if (M["n:" + n]) return M["n:" + n];
  const hit = (lb || (load() || {flights: []}).flights).find(l => l.ce && nk(otherOf(l)) === n);
  return hit ? hit.ce : "";
}
// Everything: the logbook added here, plus roster flights it doesn't already have (same route within three hours).
const at = f => Date.UTC(+f.d.slice(0, 4), +f.d.slice(5, 7) - 1, +f.d.slice(8, 10), +(f.s || "0:0").split(":")[0], +(f.s || "0:0").split(":")[1]);
function sectors(){
  const d = load(), lb = d ? d.flights : [];
  const R = ranges(d);
  const rs = rosterSectors(), same = (l, r) => l.f === r.f && l.to === r.to && Math.abs(at(l) - at(r)) < 3 * 36e5;
  const ro = rs.filter(r => !covered(r.d, R) && !lb.some(l => same(l, r)));
  const E = edits();
  // A logbook sector with no names: the pilots from the same flight on the roster.
  const named = lb.map(l => { if (l.pn || l.cn) return l; const r = rs.find(r => same(l, r));
    return r && (r.pn || r.cn) ? Object.assign({}, l, {pn: r.pn, cn: r.cn, os: r.os, crew: r.crew}) : l; });
  return named.concat(ro).map(f => fix(f, E)).sort((a, b) => at(a) - at(b));
}

// ---- Screen ----
// The other pilot on a sector, with their SAP ID when known.
const withWho = f => { const n = f.pn && f.pn !== "Self" ? f.pn : f.cn && f.cn !== "Self" ? f.cn : ""; return n ? "with " + n + (f.os ? ` (${f.os})` : "") : ""; };
const ymdNow = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const mLabel = k => { const [y, m] = k.split("-"); return `${MON[+m - 1]} ${y}`; };
const day = d => { const [y, m, da] = d.split("-"); return `${+da} ${MON[+m - 1]}`; };
// Totals to date: the earlier hours (a logbook's own "totals to date", or hours typed in for a paper logbook) and every
// sector saved after that date. With neither, the total of everything saved here.
function toDate(d, fl, S){
  const P = prior(), C = d.career && d.career.total ? {at: d.career.at || "", m: d.career.total, pic: d.career.pic || 0} : null;
  const base = C && (!P || C.at >= P.at) ? C : P;
  if (!base) return [["Total, all saved", hm(S(fl, "m"))], ["PIC, all saved", hm(S(fl, "pic"))]];
  const after = fl.filter(f => f.d > base.at), td = k => (base[k] || 0) + S(after, k);
  return [["Total to date", hm(td("m"))], ["PIC to date", hm(td("pic"))]].concat(base === P ? [["Night to date", td("n") ? hm(td("n")) : ""], ["Co-pilot to date", td("sic") ? hm(td("sic")) : ""]] : []).filter(t => t[1]);
}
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
    ["PIC", hm(S(last, "pic"))], ["Instructional", S(last, "ins") ? hm(S(last, "ins")) : ""]].filter(t => t[1]).concat(toDate(d, fl, S))
    .map(([k, v, c]) => `<div${c ? ` class="${c}"` : ""}><span>${k}</span><b>${esc(v)}</b></div>`).join("");
  // Three headline figures and the latest flights, each with a date block (CrewVault 2.0 look)
  const TD = toDate(d, fl, S)[0], past = fl.filter(f => f.d <= ymdNow());
  let top3 = $("lb-stat3"); if (!top3){ top3 = document.createElement("div"); top3.id = "lb-stat3"; top3.className = "lb-stat3"; body.prepend(top3); }
  top3.innerHTML = [["i-fly", TD[0].replace(", all saved", ""), TD[1]], ["i-list", "Sectors", String(fl.length)], ["i-moon", "Night", hm(S(fl, "n"))]]
    .map(([ic, k, v]) => `<div><svg aria-hidden="true"><use href="#${ic}"/></svg><span>${esc(k)}</span><b class="num">${esc(v)}</b></div>`).join("");
  const recent = past.slice(-6).reverse();
  const recentHTML = recent.length ? `<h2 class="group-h lb-hh">Flight history<small>Latest ${recent.length}</small></h2><div class="list lb-recent">` + recent.map(f => {
    const dt = new Date(f.d + "T00:00:00");
    return `<div class="lb-frw"><button type="button" class="row link lb-fr" data-k="${esc(sKey(f))}"><span class="lb-db"><b>${dt.getDate()}</b><small>${MON[dt.getMonth()]}</small></span>` +
      `<span class="row-main"><span><b>${esc(f.no || "")}</b> ${esc(f.f)} → ${esc(f.to)}</span><small>${esc([({"7M8":"B737 MAX","7MO":"B737 MAX","B38M":"B737 MAX","738":"B737-800","B738":"B737-800","73H":"B737-800","32N":"A320neo","A20N":"A320neo"})[String(f.t || "").toUpperCase()] || f.t, f.r].filter(Boolean).join(" · ") || (f.src === "roster" ? "From roster" : "Logbook"))}</small><small>Block ${hm(f.m)}${f.n ? ` · Night ${hm(f.n)}` : ""}</small></span></button>${tks(f)}</div>`; }).join("") + `</div><h2 class="group-h">All flights by month</h2>` : "";
  // Bars: the last twelve calendar months.
  const twelve = Array.from({length: 12}, (_, i) => { const t = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; });
  const tot = k => S(months.get(k) || [], "m"), max = Math.max(60, ...twelve.map(tot));
  $("lb-bars").innerHTML = twelve.map(k => { const v = tot(k); return `<div class="c${v ? "" : " none"}"><div class="b" style="height:${Math.max(2, v / max * 100)}%"></div><span class="m">${MON[+k.slice(5) - 1][0]}</span></div>`; }).join("");
  $("lb-bars").setAttribute("aria-label", "Block hours by month: " + twelve.map(k => `${mLabel(k)} ${hm(tot(k))}`).join(", "));
  let yr = "";
  $("lb-list").innerHTML = recentHTML + keys.map(k => {
    const head = k.slice(0, 4) !== yr ? `${yr ? "</div>" : ""}<h2 class="group-h">${(yr = k.slice(0, 4))}</h2><div class="list">` : "";
    const l = months.get(k), parts = [["Night", S(l, "n")], ["PIC", S(l, "pic")], ["Co-pilot", S(l, "sic")], ["P1 U/S", S(l, "p1")], ["Instructional", S(l, "ins")], ["Instrument", S(l, "ifa")]].filter(p => p[1]);
    return head + `<details class="lb-m" data-m="${k}"><summary class="row"><span class="row-main"><span>${mLabel(k)}</span><small>${l.length} ${l.length === 1 ? "sector" : "sectors"}${parts.length ? " · " + parts.map(p => `${p[0]} ${hm(p[1])}`).join(" · ") : ""}</small></span><b class="num">${hm(S(l, "m"))}</b></summary>
      <table class="lb-t"><thead><tr><th>Date</th><th>Route · UTC</th><th>Aircraft</th><th class="n">Hours</th></tr></thead><tbody>${l.map(f =>
        `<tr data-k="${esc(sKey(f))}"><td>${esc(day(f.d))}${f.edited ? `<br><small class="ed">Edited</small>` : ""}</td><td>${esc(f.f)}–${esc(f.to)}<br><small>${esc(f.s)}–${esc(f.e)}</small>${withWho(f) ? `<br><small class="lb-who">${esc(withWho(f))}</small>` : ""}</td><td>${esc(f.t || (f.src === "roster" ? f.no : ""))}<br><small>${esc(f.r || (f.src === "roster" ? (f.t ? f.no : "Roster") : ""))}</small></td><td class="n">${hm(f.m)}${f.n ? `<br><small>${hm(f.n)} night</small>` : ""}<br>${tks(f)}</td></tr>`).join("")}</tbody></table></details>`;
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
  const eg = $("lb-ed-egca"); if (eg){ eg.value = egcaIdOf(f); const w = otherOf(f); $("lb-ed-egca-l").textContent = w ? `${w}'s eGCA ID` : "Other pilot's eGCA ID"; }
  if ($("lb-ed-ldd")){ $("lb-ed-ldd").value = f.ld != null ? String(f.ld) : ""; $("lb-ed-ldn").value = f.ln != null ? String(f.ln) : ""; }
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
  const eg = $("lb-ed-egca") ? $("lb-ed-egca").value.replace(/\s+/g, "").toUpperCase() : "";
  if (eg && !EGID.test(eg)){ $("lb-ed-note").textContent = "An eGCA ID looks like IPLTM2020012345: letters, then numbers."; $("lb-ed-egca").focus(); return; }
  if (eg && eg !== (f.ce || "")){ o.eg = eg; rememberId(f, eg); }
  const ld = $("lb-ed-ldd") ? $("lb-ed-ldd").value.trim() : "", ln = $("lb-ed-ldn") ? $("lb-ed-ldn").value.trim() : "";
  if ((ld && !/^\d$/.test(ld)) || (ln && !/^\d$/.test(ln))){ $("lb-ed-note").textContent = "Type the landings as a number, for example 1 or 0."; return; }
  if (ld !== "") o.ld = +ld; if (ln !== "") o.ln = +ln;
  if (Object.keys(o).length) E[k] = o; else delete E[k];
  try { localStorage.setItem(EDIT_KEY, JSON.stringify(E)); } catch(e){}
  $("lb-ed").close(); render(); keepOpen(f.d.slice(0, 7));
  try { window.__egca && window.__egca.render(); } catch(e){}
  if (window.toast) toast("Sector updated.");
}
function keepOpen(mk){ for (const d of document.querySelectorAll("#lb-list .lb-m")) if (d.dataset.m === mk) d.open = true; }
async function onFile(file){
  const msg = $("lb-msg");
  msg.textContent = "Reading your logbook on this phone…";
  try {
    const got = await readFile(file);
    if (!got.flights.length){ msg.textContent = "No logbook entries were found in this file. CrewVault reads the DGCA e-Log Book PDF, the EBS logbook PDF from Wingman, and CSV or Excel (.xlsx) logbooks with a Date column and From / To or Total time columns."; return; }
    if (got.review){ review(got); return; }
    const r = merge(got);
    msg.textContent = `Read ${r.n} sectors from ${day(r.from)} ${r.from.slice(0, 4)} to ${day(r.to)} ${r.to.slice(0, 4)}. Saved on this phone.`;
    render(); try { window.__fdtl && window.__fdtl.render(); } catch(e){}
  } catch(err){ msg.textContent = "Could not read this file. " + (err && err.message || ""); }
}

// Sectors read from a photo, to check: each can be unticked before saving.
let REV = null;
function review(got){
  REV = got; const box = $("lb-rev"), n = got.flights.length;
  $("lb-msg").textContent = "";
  box.innerHTML = `<h2>Check what was read</h2><p class="foot">Read from a picture, so a figure may be wrong. Check each sector against your logbook and untick any that aren't right, then save. You can add them again from a clearer photo or a PDF.</p>
    <table class="lb-t lb-rt"><thead><tr><th></th><th>Date</th><th>Route</th><th class="n">Block</th><th class="n">PIC</th><th class="n">Night</th></tr></thead><tbody>${got.flights.map((f, i) =>
      `<tr><td><input type="checkbox" data-rv="${i}" checked aria-label="Keep ${esc(day(f.d))} ${esc(f.f)}–${esc(f.to)}"></td><td>${esc(day(f.d))} ${f.d.slice(2, 4)}</td><td>${esc(f.f || "?")}–${esc(f.to || "?")}${f.r ? `<br><small>${esc(f.r)}</small>` : ""}</td><td class="n">${hm(f.m)}</td><td class="n">${f.pic ? hm(f.pic) : ""}</td><td class="n">${f.n ? hm(f.n) : ""}</td></tr>`).join("")}</tbody></table>
    <div class="lb-rv-btns"><button type="button" class="btn-tinted" id="lb-rv-x">Cancel</button><button type="button" class="btn-primary" id="lb-rv-ok">Save ${n} ${n === 1 ? "sector" : "sectors"}</button></div>`;
  box.hidden = false; box.scrollIntoView({block: "start", behavior: "smooth"});
}
function reviewClick(e){
  if (!REV) return;
  const c = e.target.closest("[data-rv]");
  if (c){ const k = $("lb-rev").querySelectorAll("[data-rv]:checked").length; $("lb-rv-ok").textContent = `Save ${k} ${k === 1 ? "sector" : "sectors"}`; $("lb-rv-ok").disabled = !k; return; }
  if (e.target.closest("#lb-rv-x")){ REV = null; $("lb-rev").hidden = true; $("lb-msg").textContent = "Nothing was saved."; return; }
  if (e.target.closest("#lb-rv-ok")){
    const keep = [...$("lb-rev").querySelectorAll("[data-rv]:checked")].map(c => REV.flights[+c.dataset.rv]);
    REV = null; $("lb-rev").hidden = true; if (!keep.length) return;
    const r = merge({flights: keep, career: null});
    $("lb-msg").textContent = `Saved ${r.n} sectors from ${day(r.from)} ${r.from.slice(0, 4)} to ${day(r.to)} ${r.to.slice(0, 4)}.`;
    render(); try { window.__fdtl && window.__fdtl.render(); } catch(e){}
  }
}
// ---- Hours before this logbook (for example a handwritten paper logbook): totals up to a date ----
const PRIOR_KEY = "cv-lb-prior", PF = ["m", "pic", "sic", "p1", "n", "ifa", "ins"];
const prior = () => { try { const p = JSON.parse(localStorage.getItem(PRIOR_KEY) || "null"); return p && p.at ? p : null; } catch(e){ return null; } };
const durIn = v => { v = String(v || "").trim(); if (!v) return 0; let m; if ((m = /^(\d{1,6}):(\d{1,2})$/.exec(v))) return +m[1] * 60 + +m[2]; if ((m = /^\d+([.,]\d+)?$/.exec(v))) return Math.round(parseFloat(v.replace(",", ".")) * 60); return NaN; };
function priorShow(){
  const p = prior();
  $("lb-p-at").value = p ? p.at : ""; for (const k of PF) $("lb-p-" + k).value = p && p[k] ? hm(p[k]) : "";
  $("lb-p-del").hidden = !p; $("lb-prior-now").textContent = p ? `${hm(p.m)} up to ${day(p.at)} ${p.at.slice(0, 4)}` : "From a paper logbook, for example";
}
function priorSave(){
  const at = $("lb-p-at").value, o = {at}, bad = [];
  for (const k of PF){ const v = durIn($("lb-p-" + k).value); if (isNaN(v)) bad.push(k); else o[k] = v; }
  const note = $("lb-p-msg");
  if (!at){ note.textContent = "Enter the date of the last flight in that logbook."; return; }
  if (bad.length){ note.textContent = "Type hours as hours:minutes (1234:30) or hours (1234.5)."; return; }
  if (!o.m){ note.textContent = "Enter the total hours."; return; }
  try { localStorage.setItem(PRIOR_KEY, JSON.stringify(o)); } catch(e){}
  note.textContent = "Saved. They're added to the flights after that date."; priorShow(); render();
}
function start(){
  const inp = $("lb-file");
  if (inp) inp.addEventListener("change", () => { const f = inp.files && inp.files[0]; if (f) onFile(f); inp.value = ""; });
  $("lb-list").addEventListener("click", e => {
    const t = e.target.closest("[data-tk]");
    if (t){ e.stopPropagation(); const o = tolSet(t.dataset.tks, t.dataset.tk), w = t.dataset.tk, n = w === "to" ? "T/O" : "LDG";
      document.querySelectorAll(`[data-tk="${w}"]`).forEach(b => { if (b.dataset.tks !== t.dataset.tks) return; b.classList.toggle("on", !!o[w]); b.setAttribute("aria-pressed", !!o[w]); b.textContent = (o[w] ? "✓ " : "") + n; });
      document.dispatchEvent(new Event("cv-tol")); return; }
    const r = e.target.closest("[data-k]"); if (r) openEdit(r.dataset.k); });
  $("lb-ed-f").addEventListener("submit", e => { e.preventDefault(); saveEdit(); });
  $("lb-ed-x").addEventListener("click", () => $("lb-ed").close());
  $("lb-ed-undo").addEventListener("click", () => { const E = edits(); if (CUR) delete E[sKey(CUR)]; try { localStorage.setItem(EDIT_KEY, JSON.stringify(E)); } catch(e){}
    $("lb-ed").close(); render(); if (CUR) keepOpen(CUR.d.slice(0, 7)); });
  $("lb-type").addEventListener("change", () => { try { localStorage.setItem(TYPE_KEY, $("lb-type").value.trim().toUpperCase()); } catch(e){} render(); });
  $("lb-rev").addEventListener("click", reviewClick);
  $("lb-p-save").addEventListener("click", priorSave);
  $("lb-p-del").addEventListener("click", () => { try { localStorage.removeItem(PRIOR_KEY); } catch(e){} $("lb-p-msg").textContent = "Removed."; priorShow(); render(); });
  priorShow();
  const dl = $("lb-get");
  if (dl) dl.addEventListener("click", download);
  const del = $("lb-del");
  if (del) del.addEventListener("click", () => { if (confirm("Delete the logbook saved on this phone?")){ localStorage.removeItem(KEY); $("lb-msg").textContent = ""; render(); try { window.__fdtl && window.__fdtl.render(); } catch(e){} } });
  addEventListener("hashchange", () => { if (location.hash === "#logbook") render(); });
  addEventListener("storage", e => { if (e.key === KEY || e.key === HIST_KEY) render(); });
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
// Landings marked from the eGCA upload list (one tap), saved like the other corrections.
function setLandings(k, ld, ln){
  const E = edits(), o = E[k] || {}; o.ld = ld; o.ln = ln; E[k] = o;
  try { localStorage.setItem(EDIT_KEY, JSON.stringify(E)); } catch(e){}
}
// Sectors as eGCA asks for them: ICAO airports, the other pilot's eGCA ID, landings. Times are UTC.
const ICAO_OF = {};
function icaoOf(c){
  c = String(c || "").toUpperCase(); if (c.length === 4) return c;
  if (!Object.keys(ICAO_OF).length && window.__cvMap && window.__cvMap.icao) for (const p of window.__cvMap.icao.split(";")) ICAO_OF[p.slice(4)] = p.slice(0, 4);
  return ICAO_OF[c] || "";
}
function egcaRows(){
  const M = egIds(), lb = (load() || {flights: []}).flights;
  return sectors().map(f => ({key: sKey(f), d: f.d, fno: f.no || "", type: f.t || "", reg: f.r || "", from: f.f, to: f.to, fromI: icaoOf(f.f), toI: icaoOf(f.to),
    atd: f.s || "", ata: f.e || "", block: f.m || 0, night: Math.min(f.n || 0, f.m || 0), pic: f.pic || 0, sic: f.sic || 0, ins: f.ins || 0, ifa: f.ifa || 0,
    role: f.pic ? "PIC" : f.sic ? "Co-pilot" : f.p1 ? "PI(US)" : "", other: otherOf(f), otherId: egcaIdOf(f, M, lb),
    ld: f.ld != null ? f.ld : null, ln: f.ln != null ? f.ln : null, src: f.src || "logbook"}));
}
window.CVLog = {tol, tolOf, sKey, flights, readPDF, readFile, readTable, readGrid, csvRows, render, KEY, covered, sectors, rosterSectors, nightMins, buildPDF,
  egcaRows, setLandings, openEdit: k => { LIST = sectors(); openEdit(k); }, hm,
  learnId: (k, id) => { const f = sectors().find(x => sKey(x) === k); if (f && EGID.test(id)) rememberId(f, id); }, sameOther: (k, name) => { const f = sectors().find(x => sKey(x) === k); return !!f && nk(otherOf(f)) === nk(name); }};
})();
