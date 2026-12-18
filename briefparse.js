// CrewVault — Flight Briefing: reading a flight package (OFP, release, MET, NOTAM briefings, MEL/CDL).
// Everything here runs on the phone: the PDF is never uploaded. No screen code: brief.js shows the result.
// Every fact carries where it came from: {v, doc, page, text, conf, kind}, kind "source" (read from the PDF),
// "calc" (worked out from source values, with the sum shown) or "interp" (CrewVault's own reading).
(() => {
"use strict";

// ---------- PDF → pages of text lines, keeping the columns ----------
function loadReader(){
  if (window.pdfjsLib) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement("script"); s.src = "lib/pdf.min.js"; s.onload = ok;
    s.onerror = () => no(new Error("The PDF reader couldn't load. Open the app once with internet, then try again.")); document.head.appendChild(s); });
}
// Lines of one page: words on the same baseline joined, each put at its column (the OFP is printed in a fixed-width font)
function layout(items){
  const it = items.filter(i => i.str && i.str.trim()).map(i => ({s: i.str.replace(/\s+$/, ""), x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 8}));
  if (!it.length) return [];
  const cws = it.filter(i => i.s.length >= 3 && i.w > 0).map(i => i.w / i.s.length).sort((a, b) => a - b);
  const cw = cws.length ? cws[cws.length >> 1] : 5;
  it.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const i of it){ const r = rows.find(r => Math.abs(r.y - i.y) <= Math.max(1.5, i.h * 0.3)); if (r) r.items.push(i); else rows.push({y: i.y, items: [i]}); }
  rows.sort((a, b) => b.y - a.y);
  const minX = Math.min(...it.map(i => i.x));
  return rows.map(r => { let line = "";
    for (const i of r.items.sort((a, b) => a.x - b.x)){ const col = Math.max(0, Math.round((i.x - minX) / cw));
      if (line.length < col) line += " ".repeat(col - line.length); else if (line.length && !/\s$/.test(line)) line += " ";
      line += i.s; }
    return norm(line.replace(/\s+$/, "")); });
}
// pdf.js splits some tokens ("00 : 15", "- VILK", "IX 1392", "0123 Z", "2 / 9"): put them back together
function norm(l){
  return l.replace(/(\d{2}) : (\d{2})/g, "$1:$2").replace(/(\d) \/ (\d)/g, "$1/$2").replace(/^(\s*)- ([A-Z]{4})\b/, "$1-$2").replace(/\b(\d{4}) Z\b/g, "$1Z")
    .replace(/\b([A-Z]{2}) (\d{1,4})\b(?= \/)/g, "$1$2").replace(/\b([A-Z]{4}) \/ ([A-Z]{3})\b/g, "$1/$2").replace(/\b([A-Z]{4}) \*(?=\s)/g, "$1*").replace(/(\d{2}) \/ (\d{4}Z)/g, "$1/$2")
    .replace(/\bKG \/HR\b/, "KG/HR").replace(/^(\s*)Official\s+(Pilot|Dispatch)\s+Briefing/, "$1Official $2 Briefing");
}
async function hash(buf){
  try { const h = await crypto.subtle.digest("SHA-256", buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join(""); }
  catch(e){ let x = 0; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 97) x = (x * 31 + u[i]) >>> 0; return "w" + u.length + "-" + x; }
}
// {name, size, hash, pages: [{n, lines, ocr}]}. Pages with no text (a scan) are read with the photo reader when it's there.
async function readPdf(file, say){
  await loadReader(); pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
  const buf = await file.arrayBuffer(), h = await hash(buf.slice(0));
  const doc = await pdfjsLib.getDocument({data: buf}).promise, pages = [];
  for (let p = 1; p <= doc.numPages; p++){
    if (say) say(`Reading page ${p} of ${doc.numPages}…`);
    const page = await doc.getPage(p), tc = await page.getTextContent();
    pages.push({n: p, lines: layout(tc.items), ocr: false});
    if (p % 8 === 0) await new Promise(r => setTimeout(r, 0)); // keep the screen responsive
  }
  const blank = pages.filter(p => p.lines.join("").replace(/\s/g, "").length < 20).length;
  if (blank > pages.length * 0.6 && window.__ocr){ // mostly a scan: read the pictures
    if (say) say("This PDF is a scan: reading it as pictures (slower)…");
    const ws = await window.__ocr.photoWords(file, say);
    ws.forEach((w, i) => { if (!pages[i]) return; const rows = [];
      for (const x of w.sort((a, b) => b.y - a.y || a.x0 - b.x0)){ const r = rows.find(r => Math.abs(r.y - x.y) < 3); if (r) r.w.push(x); else rows.push({y: x.y, w: [x]}); }
      pages[i].lines = rows.map(r => r.w.sort((a, b) => a.x0 - b.x0).map(x => x.s).join("  ")); pages[i].ocr = true; });
  }
  return {name: file.name || "Flight plan.pdf", size: buf.byteLength, hash: h, pages};
}

// ---------- Small helpers ----------
const num = s => { const v = +String(s).replace(/,/g, ""); return isNaN(v) ? null : v; };
const MON = {JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11};
const fact = (v, src, conf = "high", kind = "source", extra = {}) => v == null || v === "" ? null : {v, doc: src.doc, page: src.page, text: String(src.text || "").trim().slice(0, 300), conf, kind, ...extra};
// Find the first line matching re on pages for which test(page) is true; returns {m, page, text}
function find(docs, re, test){
  for (const d of docs) for (const p of d.pages){ if (test && !test(p)) continue;
    for (const l of p.lines){ const m = l.match(re); if (m) return {m, doc: d.name, page: p.n, text: l}; } }
  return null;
}
function findAll(docs, re, test){
  const out = [];
  for (const d of docs) for (const p of d.pages){ if (test && !test(p)) continue;
    for (const l of p.lines){ const m = l.match(re); if (m) out.push({m, doc: d.name, page: p.n, text: l}); } }
  return out;
}
const pageText = p => p.lines.join("\n");

// ---------- What each page is ----------
function kindOf(p){
  const t = pageText(p).slice(0, 600);
  if (/INTENTIONALLY\s+LEFT\s+BLANK/.test(t) && p.lines.length < 8) return "blank";
  if (/FLIGHT RELEASE/.test(t)) return "release";
  if (/^\s*MEL\b/m.test(t) && /page \d+\/\d+/i.test(t)) return "mel";
  if (/OPERATIONAL FLIGHT PLAN/.test(t)){
    if (/POSN\s*\/?\s*FREQ/.test(pageText(p)) && /SR\/TROP/.test(pageText(p))) return "legs";
    if (/WIND FORECAST/.test(t)) return "winds";
    if (/FUEL CARD/.test(pageText(p))) return "fuelcard";
    return "ofp";
  }
  if (/Dispatch MET/i.test(t)) return "met";
  if (/Official Pilot Briefing/i.test(t)) return "pib";
  if (/Official Dispatch Briefing/i.test(t)) return "dib";
  if (/Route Chart/i.test(t)) return "chart";
  if (/^\s*\$B\s*$/m.test(t) && /\((FPL|CHG|DLA)-/.test(t)) return "atc";
  return "other";
}

// ---------- The flight ----------
function flight(docs){
  const F = {}, ofp = p => p.kind === "ofp" || p.kind === "legs";
  let h = find(docs, /\b([A-Z]{3}\d{1,4}[A-Z]?)\s*\/\s*(\d{2})([A-Z]{3})(\d{2})\s+([A-Z0-9]{4,6})\s+([A-Z]{4})\s*\/\s*([A-Z]{3})\s+(\d{4})\s*Z\s*\/\s*(\d{4})\s*L\s*-\s*([A-Z]{4})\s*\/\s*([A-Z]{3})\s+(\d{4})\s*Z\s*\/\s*(\d{4})\s*L/, ofp);
  if (h){ const m = h.m, y = 2000 + +m[4], mo = MON[m[3]], d = +m[2];
    F.callsign = fact(m[1], h); F.date = fact(Date.UTC(y, mo, d), h, "high", "source", {show: `${m[2]} ${m[3]} 20${m[4]}`});
    F.reg = fact(m[5].replace(/^VT(?=[A-Z]{3}$)/, "VT-"), h); F.dep = fact(m[6], h, "high", "source", {iata: m[7]}); F.dest = fact(m[10], h, "high", "source", {iata: m[11]});
    const t = (hhmm, base) => base + (+hhmm.slice(0, 2)) * 36e5 + (+hhmm.slice(2)) * 6e4;
    let etd = t(m[8], F.date.v), eta = t(m[12], F.date.v); if (eta < etd) eta += 864e5;
    F.etd = fact(etd, h, "high", "source", {show: m[8] + "Z"}); F.eta = fact(eta, h, "high", "source", {show: m[12] + "Z"});
  }
  h = find(docs, /COMMERCIAL FLIGHT NO\s+([A-Z0-9]{2}\s?\d{1,4}[A-Z]?)/, ofp); if (h) F.flt = fact(h.m[1].replace(/\s/g, ""), h);
  h = find(docs, /\b(VT[A-Z]{3}|[A-Z0-9]{2,6})\s*\/\s*([A-Z0-9]{3,4})\s*\/\s*([A-Z0-9]{3,7})\s+(?:OFFICE|FLIGHT) COPY/, ofp); if (h) F.type = fact(`${h.m[2]} (${h.m[3]})`, h, "high", "source", {icao: h.m[2]});
  h = find(docs, /^\s*DESTINATION ALTERNATE\s+([A-Z]{4}(?:\s+[A-Z]{4})*)/, ofp); if (h) F.altn = fact(h.m[1].split(/\s+/), h);
  h = find(docs, /^\s*ENROUTE INTERMEDIATE ALTERNATE\s+([A-Z]{4}(?:\s+[A-Z]{4})*)/, ofp); if (h) F.eraltn = fact(h.m[1].split(/\s+/), h);
  h = find(docs, /T\/O ALTN:\s*([A-Z]{4})/, ofp); if (h) F.toaltn = fact(h.m[1], h);
  // The route: the line with departure+runway … destination+runway, and the cruise level on the next line
  for (const d of docs) for (const p of d.pages){ if (!ofp(p)) continue;
    const i = p.lines.findIndex(l => /^\s*[A-Z]{4}R\d{2}[LRC]?\s+.*\s[A-Z]{4}R\d{2}[LRC]?\s*$/.test(l));
    if (i >= 0 && !F.route){ const l = p.lines[i].trim(), src = {doc: d.name, page: p.n, text: l};
      F.route = fact(l, src); const a = l.match(/^([A-Z]{4})R(\d{2}[LRC]?)/), b = l.match(/([A-Z]{4})R(\d{2}[LRC]?)$/);
      F.deprwy = fact(a[2], src); F.destrwy = fact(b[2], src);
      const fl = (p.lines[i + 1] || "").match(/^\s*F(\d{3})\b/); if (fl) F.fl = fact(+fl[1], {doc: d.name, page: p.n, text: p.lines[i + 1]}, "high", "source", {show: "FL" + fl[1]}); }
  }
  h = find(docs, /^\s*PIC\s+([A-Z][A-Z .'-]{2,40}?)\s{2,}/, ofp); if (h) F.pic = fact(h.m[1].trim(), h);
  h = find(docs, /^\s*COPILOT\s+([A-Z][A-Z .'-]{2,40}?)\s{2,}/, ofp); if (h) F.fo = fact(h.m[1].trim(), h);
  h = find(docs, /SCHED BLOCK TIME[\s\S]*/, ofp);
  h = find(docs, /^\s*(?:SLOT:)?\s*(\d{2}:\d{2})\s*HRS\s+(\d{2}:\d{2})\s*HRS/, ofp); if (h){ F.block = fact(h.m[1], h); F.flttime = fact(h.m[2], h); }
  h = find(docs, /\bDIST\s+(\d+)\s*NM\b/, ofp); if (h) F.dist = fact(+h.m[1], h, "high", "source", {show: h.m[1] + " NM"});
  h = find(docs, /AV\. W\/C\s+([PM]\d+)/, ofp); if (h) F.wc = fact(h.m[1], h);
  h = find(docs, /^\s*CI\s+(\d+)/, ofp); if (h) F.ci = fact(+h.m[1], h);
  h = find(docs, /PLAN\s+(\d+)\s+PRT\s+(\d{4})Z/, ofp); if (h) F.plan = fact(`Plan ${h.m[1]}, printed ${h.m[2]}Z`, h);
  h = find(docs, /MAX MSA:\s*(\d+)\s*AT\s*([A-Z0-9]+)/, ofp); if (h) F.msa = fact(`${h.m[1]} ft at ${h.m[2]}`, h);
  return F;
}

// ---------- Fuel and weights ----------
function fuel(docs){
  const F = {}, ofp = p => p.kind === "ofp" || p.kind === "legs";
  const row = (key, re) => { const h = find(docs, re, ofp); if (h) F[key] = fact(+h.m[1], h, "high", "source", {time: h.m[2] || ""}); };
  row("apu", /^\s*APU\s+(\d+)\s+(\d{2}:\d{2})/); row("taxi", /^\s*TAXI\s+(\d+)\s+(\d{2}:\d{2})/);
  row("cont", /^\s*CONT\s+(\d+)\s+(\d{2}:\d{2})/); row("fres", /^\s*FNL RESV\s+(\d+)\s+(\d{2}:\d{2})/);
  row("add", /^\s*ADD\s+(\d+)\s+(\d{2}:\d{2})/); row("min", /^\s*MIN\s+(\d+)\b/); row("arrdl", /^\s*ARRDL\s+(\d+)\s+(\d{2}:\d{2})/);
  row("tank", /^\s*TANKF\s+(\d+)\s+(\d{2}:\d{2})/); row("extra", /^\s*EXTRA\s+(\d+)\s+(\d{2}:\d{2})/); row("block", /^\s*TOTAL\s+(\d+)\s+(\d{2}:\d{2})/);
  // Trip and alternate: "-VILK 1720 00:45" (destination first, then the alternate)
  const legs = findAll(docs, /^\s*-([A-Z]{4})\s+(\d+)\s+(\d{2}:\d{2})/, ofp);
  const seen = new Set(), uniq = legs.filter(x => { const k = x.m[1] + x.m[2]; if (seen.has(k)) return false; seen.add(k); return true; });
  if (uniq[0]) F.trip = fact(+uniq[0].m[2], uniq[0], "high", "source", {time: uniq[0].m[3], to: uniq[0].m[1]});
  if (uniq[1]) F.altn = fact(+uniq[1].m[2], uniq[1], "high", "source", {time: uniq[1].m[3], to: uniq[1].m[1]});
  const w = key => { const h = find(docs, new RegExp(`\\b${key}\\s+(\\d{4,6})\\s+(\\d{4,6})\\b`), ofp); return h ? {max: fact(+h.m[1], h), plan: fact(+h.m[2], h)} : null; };
  F.zfw = w("ZFW"); F.tow = w("TOW"); F.ldw = w("LDW"); F.pl = w("PL");
  let h = find(docs, /RTOW\s*\(\s*kg\s*\)\s*:?\s*(\d{4,6})\s*(\([A-Z]\))?/i, p => p.kind === "release"); if (h) F.rtow = fact(+h.m[1], h);
  h = find(docs, /TRIP FUEL\s*\(\s*kg\s*\)\s+(\d+)/i, p => p.kind === "release"); if (h) F.tripRelease = fact(+h.m[1], h);
  h = find(docs, /FINAL BLOCK FUEL\s*-\s*(\d+)/, p => p.kind === "fuelcard"); if (h) F.blockCard = fact(+h.m[1], h);
  h = find(docs, /AV\. FUEL CONS\.\s+(\d+)\s*KG\/HR/, ofp); if (h) F.burn = fact(+h.m[1], h);
  h = find(docs, /\bFOD:\s*(\d+)/, ofp); if (h) F.fod = fact(+h.m[1], h);
  h = find(docs, /EXTRA FUEL:\s*(\d+)\s*KG/, ofp); if (h) F.extraNote = fact(+h.m[1], h);
  h = find(docs, /\bREASON:\s*(\S.{2,})$/, ofp);
  if (h) F.extraWhy = fact("Reason: " + h.m[1].replace(/[^\x20-\x7e]/g, "-").replace(/\bWX\b/, "weather").replace(/\bEN-?RTE\b/, "en route").replace(/^DUE\b/, "due to").trim().toLowerCase(), h);
  else { h = find(docs, /^\s*(EXTRA FUEL CATERED FOR .+|.*FUEL PENALTY.*)$/, ofp); if (h) F.extraWhy = fact(h.m[1].trim(), h); }
  // Alternates table: "VEBN* 174 1210 2130 00:32 F210 4010"
  F.alts = [];
  for (const x of findAll(docs, /^\s*([A-Z]{4})(\*?)\s+(\d{2,4})\s+(\d{3,5})\s+(\d{3,5})\s+(\d{2}:\d{2})\s+F?(\d{3})\s+(\d{3,5})\s*$/, ofp))
    if (!F.alts.some(a => a.icao === x.m[1])) F.alts.push({icao: x.m[1], planned: !!x.m[2], dist: +x.m[3], fuel: +x.m[4], mdf: +x.m[5], time: x.m[6], fl: +x.m[7], msf: +x.m[8], src: fact(x.m[1], x)});

  // ---- Worked out (calc), with the sum shown ----
  const C = F.calc = {}, V = k => F[k] && F[k].v;
  if (V("block") != null && V("taxi") != null){
    const tof = V("block") - V("taxi") - (V("apu") || 0);
    C.tof = {v: tof, kind: "calc", how: `Block ${V("block")} − taxi ${V("taxi")}${V("apu") ? ` − APU ${V("apu")}` : ""}`, page: F.block.page, doc: F.block.doc};
    if (V("trip") != null) C.arr = {v: tof - V("trip"), kind: "calc", how: `Take-off fuel ${tof} − trip ${V("trip")}`, page: F.block.page, doc: F.block.doc};
  }
  // Checks: the OFP's own sums. A difference is shown, never corrected.
  C.checks = [];
  const chk = (label, parts, total) => { if (total == null || parts.some(p => p[1] == null)) return;
    const s = parts.reduce((a, p) => a + p[1], 0); C.checks.push({label, ok: s === total.v, sum: s, total: total.v, how: parts.map(p => `${p[0]} ${p[1]}`).join(" + "), page: total.page, doc: total.doc}); };
  chk("Minimum fuel", [["taxi", V("taxi")], ["trip", V("trip")], ["contingency", V("cont")], ["alternate", V("altn")], ["final reserve", V("fres")], ["additional", V("add") || 0]], F.min);
  chk("Block fuel", [["minimum", V("min")], ["arrival delay", V("arrdl") || 0], ["tankering", V("tank") || 0], ["extra", V("extra") || 0], ["APU", V("apu") || 0]], F.block);
  if (F.zfw && F.tow && C.tof) C.checks.push({label: "Take-off weight", ok: F.zfw.plan.v + C.tof.v === F.tow.plan.v, sum: F.zfw.plan.v + C.tof.v, total: F.tow.plan.v, how: `ZFW ${F.zfw.plan.v} + take-off fuel ${C.tof.v}`, page: F.tow.plan.page, doc: F.tow.plan.doc});
  if (F.tow && F.ldw && V("trip") != null) C.checks.push({label: "Landing weight", ok: F.tow.plan.v - V("trip") === F.ldw.plan.v, sum: F.tow.plan.v - V("trip"), total: F.ldw.plan.v, how: `TOW ${F.tow.plan.v} − trip ${V("trip")}`, page: F.ldw.plan.page, doc: F.ldw.plan.doc});
  // Fuel you could carry: each limit on its own, then the lowest
  if (F.zfw && V("trip") != null){
    const z = F.zfw.plan.v, L = [];
    if (F.tow) L.push({k: "MTOW", note: "structural", v: F.tow.max.v - z, how: `MTOW ${F.tow.max.v} − ZFW ${z}`});
    if (F.ldw) L.push({k: "MLW", note: "structural", v: F.ldw.max.v - z + V("trip"), how: `MLW ${F.ldw.max.v} − ZFW ${z} + trip ${V("trip")}`});
    if (F.rtow) L.push({k: "RTOW", note: "runway and weather (from the release)", v: F.rtow.v - z, how: `RTOW ${F.rtow.v} − ZFW ${z}`});
    const lim = L.slice().sort((a, b) => a.v - b.v)[0];
    if (lim) C.maxFuel = {limits: L, limit: lim, tof: lim.v, block: lim.v + (V("taxi") || 0) + (V("apu") || 0), more: C.tof ? lim.v - C.tof.v : null, kind: "calc"};
  }
  if (F.zfw) C.zfwMargin = {v: F.zfw.max.v - F.zfw.plan.v, kind: "calc", how: `MZFW ${F.zfw.max.v} − ZFW ${F.zfw.plan.v}`};
  // Two places say the trip or block fuel: they must agree
  C.conflicts = [];
  if (F.tripRelease && F.trip && F.tripRelease.v !== F.trip.v) C.conflicts.push({what: "Trip fuel", a: F.trip, b: F.tripRelease});
  if (F.blockCard && F.block && F.blockCard.v !== F.block.v) C.conflicts.push({what: "Block fuel", a: F.block, b: F.blockCard});
  return F;
}

// ---------- The legs page: waypoints, winds, and the shear (SR) ----------
// Each waypoint takes three lines. The third has "G/S SHT SR/TROP": the SR is the number before the slash ("04/372").
function legs(docs){
  const out = [], alt = []; let into = out;
  for (const d of docs) for (const p of d.pages){
    if (p.kind !== "legs") continue;
    const hdr = p.lines.findIndex(l => /SR\/TROP/.test(l)); if (hdr < 0) continue;
    const sub = (p.lines.find(l => /OPERATIONAL FLIGHT PLAN.*?(\d+\/\d+)\s*$/.test(l)) || "").match(/(\d+\/\d+)\s*$/);
    for (let i = 0; i < p.lines.length; i++){
      const l = p.lines[i];
      if (/ROUTING TO ALTN/.test(l)){ into = alt; continue; } // it can come before or after the column header
      if (i <= hdr) continue;
      const m = l.match(/^([A-Z0-9]{2,7}(?:\s[A-Z]\d{2}[LRC]?)?)\s+(?:D?\d{3}\.\d{2}\s+)?(\d{3})?\s*(\d{1,4})?\s/);
      const ll = (p.lines[i + 1] || "").match(/^\s*([NS]\d{5})\s+([EW]\d{6})/);
      if (!m || !ll) continue;
      const l3 = p.lines[i + 2] || "", sr = l3.match(/\b(\d{2})\/(\d{3})\b/), wind = l.match(/\b(\d{3}\/\d{3})\b/), fl = l.match(/\s(\d{3})\s+\d{3}\/\d{3}/), oat = (p.lines[i + 1] || "").match(/\b([MP]\d{2})\/([MP]\d{2})\b/);
      const lat = (ll[1][0] === "S" ? -1 : 1) * (+ll[1].slice(1, 3) + +ll[1].slice(3) / 600), lon = (ll[2][0] === "W" ? -1 : 1) * (+ll[2].slice(1, 4) + +ll[2].slice(4) / 600);
      const name = m[1].trim(), stage = /CLIMB/.test(l + p.lines[i + 1]) ? "climb" : /DESCENT/.test(l + p.lines[i + 1]) ? "descent" : fl ? "cruise" : "";
      into.push({name, lat, lon, fl: fl ? +fl[1] : null, wind: wind ? wind[1] : "", oat: oat ? oat[1] : "", dev: oat ? oat[2] : "", stage,
        sr: sr ? +sr[1] : null, trop: sr ? +sr[2] : null, src: {doc: d.name, page: p.n, sub: sub ? sub[1] : "", text: [l, p.lines[i + 1], l3].join("\n")}});
      i += 2;
    }
  }
  // Highest SR on the route itself (not the routings to the alternates)
  const withSr = out.filter(x => x.sr != null);
  let shear = null;
  if (withSr.length){ const top = Math.max(...withSr.map(x => x.sr)), at = withSr.filter(x => x.sr === top);
    shear = {v: top, at: at.map(x => x.name), fl: at[0].fl, doc: at[0].src.doc, page: at[0].src.page, sub: at[0].src.sub, text: at[0].src.text.split("\n")[2].trim(), kind: "source", conf: "high", all: withSr.map(x => ({name: x.name, sr: x.sr}))}; }
  const altSr = alt.filter(x => x.sr != null);
  return {wpts: out, alt, shear, altShear: altSr.length ? Math.max(...altSr.map(x => x.sr)) : null, found: withSr.length > 0};
}

// ---------- MEL / CDL ----------
function mel(docs){
  const out = [];
  for (const d of docs) for (const p of d.pages){ if (p.kind !== "mel") continue;
    for (const l of p.lines){ const m = l.match(/^\s*([A-Z]{2}-?[A-Z0-9]{3,5})-{2,}(\d{2}(?:-\d{2}){1,3})-{2,}(.+?)-{2,}(MEL|CDL)\s*(.*)$/);
      if (m) out.push({reg: m[1], ref: m[2], desc: m[3].trim(), type: m[4], rest: m[5].trim(), doc: d.name, page: p.n, text: l.trim()}); }
    if (!out.length && /\bNIL\b/.test(pageText(p))) out.nil = {doc: d.name, page: p.n}; }
  return out;
}

// ---------- MET: METAR, TAF and the runways of each airport ----------
function met(docs){
  const A = {};
  let cur = null;
  for (const d of docs) for (const p of d.pages){ if (p.kind !== "met") continue;
    let last = null;
    const flush = () => { if (last && cur){ cur[last.k].push({raw: last.raw.replace(/\s+/g, " ").replace(/=$/, ""), doc: d.name, page: p.n}); } last = null; };
    for (const l of p.lines){
      const h = l.match(/^([A-Z]{4})\s+-([A-Z]{3})\s+-\s+(.+)$/);
      if (h){ flush(); cur = A[h[1]] = A[h[1]] || {icao: h[1], iata: h[2], name: h[3].trim(), rwys: "", metar: [], tafs: [], tafl: [], page: p.n, doc: d.name}; continue; }
      if (!cur) continue;
      const r = l.match(/^(SA|SP|FC|FT)\s+(\d{6}Z.*)$/);
      if (r){ flush(); last = {k: r[1] === "SA" || r[1] === "SP" ? "metar" : r[1] === "FC" ? "tafs" : "tafl", raw: r[2]}; if (/=\s*$/.test(l)) flush(); continue; }
      if (last){ last.raw += " " + l.trim(); if (/=\s*$/.test(l)) flush(); continue; }
      if (!cur.rwys && /^\s*\d{2}[LRC]?\/\d{2}[LRC]?\s+\d{4,5}/.test(l)) cur.rwys = l.trim();
    }
    flush();
  }
  return A;
}
// Read with weather.js, at the flight's own date (so an old package still reads right)
function wxAt(A, icao, T, ref){
  const w = window.__cvWx, a = A[icao]; if (!w || !a) return null;
  const m = a.metar[a.metar.length - 1], taf = a.tafl[a.tafl.length - 1] || a.tafs[a.tafs.length - 1];
  const M = m ? w.readMetar(`METAR ${icao} ${m.raw}`, ref) : null, Tf = taf ? w.readTaf(`TAF ${icao} ${taf.raw}`, ref) : null;
  const f = Tf ? w.at(Tf, T) : null;
  return {M, Tf, f, metar: m, taf, cat: f ? w.cat(f.c) : null, words: f ? w.words(f.c) : "", temp: f ? f.temp : [], nowWords: M ? w.words(M) : "", nowCat: M ? w.cat(M) : null};
}

// ---------- NOTAMs from the pilot and dispatch briefings ----------
const ABBR = {CLSD: "closed", AVBL: "available", "U/S": "unserviceable", TWY: "taxiway", TWYS: "taxiways", RWY: "runway", RWYS: "runways", BTN: "between", DUE: "due to", MAINT: "maintenance", FLW: "following",
  ACFT: "aircraft", OPS: "operations", OPR: "operating", WI: "within", EXER: "exercise", CTN: "caution", EXER_CTN: "exercise caution", PRKG: "parking", APCH: "approach", ARR: "arrival", DEP: "departure",
  LDG: "landing", TKOF: "take-off", LGT: "lights", LGTS: "lights", ACT: "activity", CONST: "construction", WIP: "work in progress", INSTL: "installation", NR: "number", ELEV: "elevation", HGT: "height",
  APRX: "approximately", AMSL: "above mean sea level", AGL: "above ground", FM: "from", ABV: "above", BLW: "below", ADDN: "addition", DRG: "during", RTE: "route", ALTN: "alternate", TEMPO: "temporarily",
  RQMNTS: "requirements", RQMN: "requirement", SKED: "scheduled", DLY: "daily", SER: "service", FREQ: "frequency", TFC: "traffic", EXP: "expected", INFO: "information", PSN: "position", REF: "refer to",
  AMDT: "amendment", AMD: "amended", EQPT: "equipment", TECR: "technical reason", AD: "aerodrome", OBST: "obstacle", BFR: "before", ABM: "abeam", SVC: "service", HR: "hours", HRS: "hours", MNM: "minimum",
  GND: "ground", TWR: "tower", SMC: "surface movement control", ATS: "ATS", CNL: "cancel", INCL: "including", EXC: "except", VCY: "vicinity", ASPH: "asphalt", PERM: "permanent", EST: "estimated", ANS: "answer"};
const PLACES = new Set(["INDIA","DELHI","MUMBAI","KOLKATA","CHENNAI","LUCKNOW","VARANASI","BHOPAL","AYODHYA","RANCHI","NAINITAL","JAIPUR","AGRA","KHAJURAHO","GAYA","PUNE","JAMNAGAR","SRINAGAR","ADAMPUR","AMRITSAR","PAKISTAN","GAGAN","BOEING"]);
function plain(t){
  let s = " " + t.replace(/\s+/g, " ").replace(/"/g, "").replace(/(?<=[A-Z]{2,}|\d)\.(?=[A-Z]{2})/g, ". ").replace(/\bAD (?=\d)/g, "AD_SEC ").trim() + " ";
  s = s.replace(/\bPILOTS? TO EXER CTN\b|\bPILOT EXER CTN\b|\bEXER CTN\b/g, "exercise caution");
  for (const [k, v] of Object.entries(ABBR)) s = s.replace(new RegExp(`(?<=[\\s.,(])${k.replace(/[/]/g, "\\/")}(?=[\\s.,)])`, "g"), v);
  s = s.trim().toLowerCase().replace(/\b(rwy|ils|loc|gp|vor|dme|ndb|rnp|rnav|gnss|papi|til|retil|als|ials|fals|avdgs|atis|lvp|iap|oca\(h\)|oca|mda|mdh|da|dh|rvr|aip|eaip|airac|sup|icao|iaf|fir|vhf|cat|ii|iii|i|lnav\/vnav|star|sid|smc|twr|ats|b-777|atr-72|code|vfr|ifr|ft|m|mhz|utc)\b/g, w => w.toUpperCase());
  s = s.replace(/\b([a-z]{4})\b/g, w => /^(vi|ve|vo|va|om|ot|ob|oe|ol|vn|vg|vc|vr|wm|ws|vt)[a-z]{2}$/.test(w) ? w.toUpperCase() : w)
    .replace(/\b(\d{2}[lrc]?)\/(\d{2}[lrc]?)\b/g, (x) => x.toUpperCase()).replace(/\b([a-z]\d{1,2}[a-z]?)\b/g, x => x.toUpperCase()).replace(/\b(rwy|twy)\b/gi, x => x.toUpperCase())
    .replace(/\btwy ([a-z]{1,2})\b/gi, (x, a) => "taxiway " + a.toUpperCase()).replace(/\b(link|taxiway|stands?|stand) ([a-z0-9]{1,4})\b/g, (x, a, b) => `${a} ${b.toUpperCase()}`);
  s = s.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/g, w => w[0].toUpperCase() + w.slice(1)).replace(/\btxl\b/g, "TXL").replace(/\bg\.p\b/g, "GP").replace(/\(h\)/g, "(H)")
    .replace(/\(roman\)\s*/g, "").replace(/\b([a-z])\b(?=[\s\/,.)]|$)/g, w => w.toUpperCase()).replace(/\b([a-z]+)\b/g, w => PLACES.has(w.toUpperCase()) ? w[0].toUpperCase() + w.slice(1) : w)
    .replace(/\b[\da-z.]*\d[\da-z.]*\b/g, w => /[a-z]/.test(w) && !/^\d+(ft|m|nm|kg|mhz)$/.test(w) ? w.toUpperCase() : w).replace(/ex-romeo/g, "ex-Romeo").replace(/AD_SEC/gi, "AD")
    .replace(/([.:]) ([a-z])/g, (x, p, c) => p + " " + c.toUpperCase());
  return s.charAt(0).toUpperCase() + s.slice(1);
}
// The airports and FIR sections of a briefing: items are "VIDPA2938/26 (07 DEC 26)" then "*07 DEC 2026 04:24-15 DEC 2026 12:30*", maybe a schedule, then the text.
function notams(docs){
  const out = [], byId = {};
  for (const d of docs){
    let section = "", where = "", whereName = "", cur = null, srcKind = "";
    const push = () => { if (!cur) return; cur.text = cur.lines.join("\n").trim(); delete cur.lines;
      const key = cur.id + "|" + (/ENROUTE/.test(cur.section) ? "ENR" : cur.where);
      if (byId[key]){ const o = byId[key]; o.also.push({doc: cur.doc, page: cur.page, from: cur.srcKind}); if (!o.firs.includes(cur.where)) o.firs.push(cur.where); } else { byId[key] = cur; cur.also = []; cur.firs = [cur.where]; out.push(cur); } cur = null; };
    for (const p of d.pages){
      if (p.kind !== "pib" && p.kind !== "dib") continue;
      srcKind = p.kind === "pib" ? "Pilot briefing" : "Dispatch briefing";
      for (const raw of p.lines){
        const l = raw.replace(/\s+$/, "");
        if (/^Official (Pilot|Dispatch) Briefing|^\s*Trans ID:|^[A-Z]{3}\d+ \d{2}[A-Z]{3}\d{2} .*Creation Time|^\s*\d+\/\d+\s*$/.test(l) || /^\s*[A-Z]{3}[A-Z0-9]{1,5} \d{2}[A-Z]{3}\d{2} VT[A-Z]{3} \S+ [A-Z]{4} \d{4} [A-Z]{4} \d{4}/.test(l)) continue;
        const sec = l.trim().replace(/\s+/g, " ");
        if (/^(AEROPLANE INFORMATION|ENROUTE INFORMATION|FLIGHT INFORMATION|GENERAL INFORMATION|FLIGHT LEG INFORMATION|AERODROME INFORMATION|ADDITIONAL INFORMATION|LOAD-INFO|SPECIAL INFO ITEMS)$/.test(sec)){ push(); section = sec; where = ""; continue; }
        const w = l.match(/^\s{0,2}([A-Z]{4})\s*\/\s*([A-Z ]{3,30})\s*$/);
        if (w && /AERODROME|ENROUTE|ADDITIONAL/.test(section)){ push(); where = w[1]; whereName = w[2].trim(); continue; }
        const id = l.match(/^\s{6,}(\*?)([A-Z]{4}[A-Z]\d{4}\/\d{2})\s+\((\d{2} [A-Z]{3} \d{2})\)\s*$/);
        const aic = l.match(/^\s{2,}(?:([A-Z]{4})\s*:\s*)?(.{3,70}?)\s{2,}(AIC \d{5}\/\d{2})\s+\((\d{2} [A-Z]{3} \d{2})\)\s*$/);
        if ((id || aic) && where){ push();
          cur = id ? {id: id[2], star: !!id[1], issued: id[3], where, whereName, section, title: "", lines: [], doc: d.name, page: p.n, srcKind}
                   : {id: aic[3], star: false, issued: aic[4], where: aic[1] || where, whereName, section, title: aic[2].trim().replace(/\s+/g, " "), lines: [], doc: d.name, page: p.n, srcKind, aic: true};
          continue; }
        if (!cur) continue;
        const v = l.match(/^\s*\*(\d{2} [A-Z]{3} \d{4} \d{2}:\d{2})\s*-\s*(\d{2} [A-Z]{3} \d{4} \d{2}:\d{2}|PERM)\*\s*$/);
        if (v && cur.from == null){ cur.from = dt(v[1]); cur.to = v[2] === "PERM" ? null : dt(v[2]); cur.validText = `${v[1]} – ${v[2]}`; continue; }
        const SCH = /^\s*"?((JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s+)?((\d{2}(-\d{2})?|MON|TUE|WED|THU|FRI|SAT|SUN|DAILY|DLY)[\s,]+)+([\d\s,-]|(MON|TUE|WED|THU|FRI|SAT|SUN)\b)*\d{4}-\d{4}[\d\s,-]*"?\s*$/;
        if (cur.from != null && !cur.lines.length && !cur.sched && SCH.test(l)){ cur.sched = l.trim(); continue; }
        if (cur.sched && !cur.lines.length && !/"\s*$/.test(cur.sched) && /^\s*[\d\s,"-]*\d{4}-\d{4}[\d\s,"-]*$|^\s*((MON|TUE|WED|THU|FRI|SAT|SUN)[\s,]+)+[\d\s,"-]*\d{4}-\d{4}[\d\s,"-]*$/.test(l)){ cur.sched += " " + l.trim(); continue; }
        if (cur.from != null && !cur.lines.length && !cur.sched){ const lead = l.match(/^\s*((?:\d{4}-\d{4}\s+)+)(?=[A-Z])/); if (lead){ cur.sched = lead[1].trim(); cur.lines.push(l.slice(lead[0].length).trim()); continue; } }
        if (/^\s*\d{2} [A-Z]{3} \d{2} \d{2}:\d{2} UNTIL .*ESTIMATED\s*$/.test(l)){ cur.est = true; continue; }
        if (/^\s*[FG]\)\s*(FL\d{3}|SFC|GND|\d+)/.test(l)){ const q = l.trim().match(/^([FG])\)\s*(.+)$/); cur[q[1] === "F" ? "lo" : "hi"] = q[2]; continue; }
        cur.lines.push(l.trim());
      }
    }
    push();
  }
  return out;
}
function dt(s){ const m = s.match(/(\d{2}) ([A-Z]{3}) (\d{4}) (\d{2}):(\d{2})/); return m ? Date.UTC(+m[3], MON[m[2]], +m[1], +m[4], +m[5]) : null; }

// Schedules ("04 07 10 1830-2330", "WED 0400-0730", "DAILY 1600-0100", "01-03 07-10 0330-0630 1400-1625, 04 11 18 0330-0630") →
// the periods they cover, within the NOTAM's own validity. null when the schedule can't be read.
const WD = {SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6};
function periods(n){
  if (!n.sched) return [[n.from == null ? -Infinity : n.from, n.to == null ? Infinity : n.to]];
  const s = n.sched.replace(/"/g, "").replace(/\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/g, "").replace(/\s+/g, " ").trim(), groups = s.split(/,\s*/), out = [];
  const from = n.from, to = n.to == null ? from + 400 * 864e5 : n.to;
  if (from == null) return null;
  for (const g of groups){
    const toks = g.split(" "), times = toks.filter(x => /^\d{4}-\d{4}$/.test(x)), dayt = toks.filter(x => !/^\d{4}-\d{4}$/.test(x));
    if (!times.length) return null;
    let test;
    if (!dayt.length || dayt.every(x => /^(DAILY|DLY)$/.test(x))) test = () => true;
    else if (dayt.every(x => WD[x] != null)) test = d => dayt.some(x => WD[x] === new Date(d).getUTCDay());
    else if (dayt.every(x => /^\d{2}(-\d{2})?$/.test(x))) test = d => { const dd = new Date(d).getUTCDate(); return dayt.some(x => { const [a, b] = x.split("-").map(Number); return b ? dd >= a && dd <= b : dd === a; }); };
    else return null;
    for (let day = Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth(), new Date(from).getUTCDate()); day <= to; day += 864e5){
      if (!test(day)) continue;
      for (const t of times){ const a = day + (+t.slice(0, 2)) * 36e5 + (+t.slice(2, 4)) * 6e4; let b = day + (+t.slice(5, 7)) * 36e5 + (+t.slice(7, 9)) * 6e4; if (b <= a) b += 864e5;
        const x = Math.max(a, from), y = Math.min(b, to); if (y > x) out.push([x, y]); }
    }
  }
  return out;
}
const overlaps = (P, a, b) => P && P.some(([x, y]) => x <= b && y >= a);
// What the NOTAM is about
const CATS = [
  ["birds", "Bird activity", /\bBIRD/],
  ["gnss", "Navigation (GNSS)", /\b(GNSS|GPS|GAGAN)\b[^.]*\b(INTERFERENCE|LOSS|JAMMING|SPOOF|OUTAGE|UNRELIABLE|DECOMMISSION|NOT AVBL)|JAMMING|SPOOFING/],
  ["hours", "Hours of service", /HOURS OF OP|HRS? OF OPS|HOURS OF OPERATION|\bOPR HR|WATCH HOURS/],
  ["separation", "ATC separation", /SEPARATION MINIMA|LONGITUDINAL SEPARATION|LATERAL SEPARATION/],
  ["minima", "Approach minima", /\bMINIMA\b|\bOCA\b|\bOCA\(H\)|\bMDA\b|\bDA\(DH\)|\bRVR\b/],
  ["approach", "Approach and landing aids", /\bILS\b|\bLOC\b|\bGP\b|GLIDE|\bIAP\b|\bAPCH\b|APPROACH|\bRNP\b|\bPAR\b|\bLOCALIZER\b|\bVOR RWY\b/],
  ["turn", "Runway turning", /TURN ?PAD|LOCK-?TURN|180 DEG TURN|BACKTRACK/],
  ["runway", "Runway", /\bRWY\s*\d{2}[LRC]?(\/\d{2}[LRC]?)?\s*(-\s*)?(NOT AVBL|CLSD|CLOSED)|\bAD CLSD\b|\b(TORA|TODA|ASDA|LDA)\b|DECLARED DIST/],
  ["obstacle", "Obstacles", /\bCRANE\b|\bOBST\b(?! LGT)|\bOBSTACLE|\bMAST\b|\bTOWER\b.*\bHGT\b/],
  ["lighting", "Lighting", /\bLGT|\bPAPI\b|\bTIL\b|\bRETIL\b|\bALS\b|\bLIGHTS?\b|APPROACH LIGHT|EDGE LIGHT/],
  ["construction", "Construction and works", /\bWIP\b|\bCONST\b|\bWORK\b|GRASS CUTTING|\bMEN AND MATERIAL/],
  ["taxiway", "Taxiway", /\bTWY\b|\bTXL\b|\bLINK\b.*\b(NOT AVBL|CLSD)|\bTAXI/],
  ["ground", "Stands and apron", /\bSTANDS?\b|\bPRKG\b|\bAPRON\b|\bAVDGS\b|\bPUSHBACK\b|\bDOCKING\b/],
  ["airspace", "Airspace", /AIRSPACE|\bEXER\b|DANGER AREA|RESTRICTED AREA|\bATS RTE\b|\bROUTE\b|\bFIR\b.*\bNOT AVBL\b/],
  ["navaid", "Navigation aids", /\bVOR\b|\bDME\b|\bNDB\b|\bTACAN\b/],
  ["comms", "Communications", /\bFREQ\b|\bMHZ\b|\bATIS\b|\bSMC\b|\bTWR\b|\bVHF\b|\bCPDLC\b|\bHF\b/],
  ["procedure", "Procedures and charts", /\bSTAR\b|\bSID\b|\bCHART\b|\bAIP\b|\bPROC/],
];
function categorize(n){
  const t = (n.title + " " + n.text).toUpperCase();
  for (const [k, label, re] of CATS) if (re.test(t)) return {k, label};
  return {k: "other", label: "Other"};
}
// Each NOTAM against the flight: where it applies, when, and how much it matters
function assess(N, flt){
  const etd = flt.etd, eta = flt.eta, H = 36e5;
  const alts = flt.alts || [], route = flt.firs || [];
  return N.map(n => {
    const c = categorize(n), t = (n.title + " " + n.text).toUpperCase(), P = periods(n);
    const role = n.where === flt.dep ? "dep" : n.where === flt.dest ? "dest" : alts.includes(n.where) ? "altn" : /ENROUTE/.test(n.section) ? "enroute" : n.where.length === 4 && /ADDITIONAL/.test(n.section) ? "altn2" : "other";
    const win = role === "dep" ? [etd - H, etd + H] : role === "dest" ? [eta - H, eta + H] : role === "altn" || role === "altn2" ? [eta, eta + 3 * H] : [etd, eta];
    let status, active = false;
    if (P && n.sched){ const d0 = Math.floor(etd / 864e5) * 864e5, f = t => { const d = new Date(t); return String(d.getUTCHours()).padStart(2, "0") + String(d.getUTCMinutes()).padStart(2, "0"); };
      const L = P.filter(p => p[1] > d0 && p[0] < d0 + 864e5).map(p => `${f(Math.max(p[0], d0))}–${f(Math.min(p[1], d0 + 864e5 - 6e4))}`); if (L.length) n.dayTimes = L.join(", ") + "Z"; }
    if (P === null) status = {k: "check", t: "Check: the schedule couldn't be read"};
    else if (n.to != null && n.to < etd - H) status = {k: "expired", t: "Expired before the flight"};
    else if (n.from != null && n.from > (role === "altn" || role === "altn2" ? win[1] : role === "dep" ? win[1] : eta + H)) status = {k: "later", t: `Starts after your ${role === "dep" ? "departure" : "arrival"}`};
    else if (overlaps(P, win[0], win[1])){ active = true;
      status = {k: "active", t: role === "dep" ? "Active at departure" : role === "dest" ? "Active at arrival" : role === "enroute" ? "Active en route" : "Active in the alternate period"}; }
    else if (n.sched) status = {k: "notnow", t: "Not active at your times (scheduled)"};
    else status = {k: "notnow", t: "Not active at your times"};
    if (active && n.est) status.t += " · end date estimated";
    // How much it matters
    const rwyIn = role === "dep" ? flt.deprwy : role === "dest" ? flt.destrwy : null;
    const mentionsRwy = rwyIn && new RegExp(`\\bRWY\\s*(?:\\d{2}[LRC]?/)?${rwyIn}\\b|\\bRWY\\s*${rwyIn}\\s*/`).test(t);
    let pri = "low";
    // Levels: an en-route NOTAM wholly above or below the cruise level
    const fl = x => { const m = String(x || "").match(/FL(\d{3})/); return m ? +m[1] : /SFC|GND|MSL/.test(x || "") ? 0 : null; };
    const lo = fl(n.lo), hi = fl(n.hi), cr = flt.fl;
    if (active && role === "enroute" && cr && lo != null && lo > cr){ active = false; status = {k: "notnow", t: `Above your cruise level (${n.lo}, you're at FL${cr})`}; }
    if (/COMMISSIONED|VISUAL CIRCLING MINIMA DELETED|CNL AIP SUP|WEBSITE/.test(t)){ /* information */ }
    else if (active){
      if (c.k === "runway" && (mentionsRwy || /AD CLSD|ALL RWY|NOT AVBL FOR LDG\/TKOF/.test(t) || (role === "altn" || role === "altn2"))) pri = "high";
      else if (c.k === "runway") pri = "medium";
      else if ((c.k === "approach" || c.k === "minima") && (role === "dest" || role === "altn" || role === "altn2" || mentionsRwy)) pri = /COMMISSIONED|VISUAL CIRCLING MINIMA DELETED/.test(t) ? "low" : "high";
      else if (c.k === "approach" || c.k === "minima") pri = "medium";
      else if (c.k === "gnss" || c.k === "birds" || (c.k === "turn" && (role === "dep" || role === "dest"))) pri = "medium";
      else if (c.k === "airspace" && role === "enroute") pri = "medium";
      else if (c.k === "lighting" && mentionsRwy) pri = "medium";
      else if (c.k === "taxiway" && /NOT AVBL|CLSD|CLOSED/.test(t) && (role === "dep" || role === "dest")) pri = "medium";
      else if (c.k === "construction" && /RWY|RCL/.test(t)) pri = "medium";
    }
    if (/STAR|SID/.test(t) && /AMEND|AMDT/.test(t) && active) pri = pri === "low" ? "low" : pri;
    return {...n, cat: c, role, status, active, pri, rwyMatch: !!mentionsRwy, plain: plain(n.text), impact: impact(c.k, t, role, mentionsRwy), periods: P};
  });
}
function impact(k, t, role, rwy){
  switch (k){
    case "runway": return rwy ? "Affects your planned runway: check the runway in use, performance and taxi routing." : "Fewer runways available: expect changes to the runway in use or routing.";
    case "approach": return "Check the current approved approach chart and your operational approval for the approach you plan.";
    case "turn": return "Plan the turn on the runway: use the turn pad only, no lock turns.";
    case "minima": return "Revised minima: use the current chart and the operator's minima, not older printed values.";
    case "lighting": return /RWY|PAPI|ALS|TIL/.test(t) ? "Runway or approach lights affected: may change the minima or the visual picture." : "Lights affected: taxi with care, especially at night or in low visibility.";
    case "taxiway": return "Taxi routing may be affected: check the taxi chart and follow ATC's clearance.";
    case "ground": return "Stand or parking affected: follow the marshaller and ATC.";
    case "birds": return "Bird strike risk on take-off and landing.";
    case "gnss": return "GNSS may be unreliable: monitor navigation performance and be ready for conventional navaids.";
    case "airspace": return "Airspace or routes restricted at times: expect re-routes or level changes.";
    case "construction": return "Works near the runway or taxiways: exercise caution.";
    case "obstacle": return "Obstacle near the aerodrome: check it against your departure and missed approach.";
    case "procedure": return "Chart or procedure amended: check you have the current version.";
    case "navaid": return "Navaid affected: check approaches and routes that use it.";
    case "comms": return "Communications changed: note the frequencies.";
    default: return "";
  }
}

// ---------- Everything ----------
async function analyse(files, say){
  const docs = [];
  for (const f of files){ const d = await readPdf(f, say); if (docs.some(x => x.hash === d.hash)) { d.duplicate = true; } docs.push(d); }
  return build(docs);
}

// ---------- Areas in NOTAMs against the route: inside, or how far away ----------
function areaOf(text){
  const pts = [], re = /(\d{2})(\d{2})(\d{2}(?:\.\d+)?)\s*N\s*0?(\d{2,3})(\d{2})(\d{2}(?:\.\d+)?)\s*E/g; let m;
  const t = text.replace(/\s+/g, "");
  while ((m = re.exec(t))) pts.push([+m[1] + m[2] / 60 + m[3] / 3600, +m[4] + m[5] / 60 + m[6] / 3600]);
  return pts.length >= 3 ? pts : null;
}
function nmBetween(a, b){ const R = 3440.1, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); }
function inPoly(p, P){ let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++){ const [yi, xi] = P[i], [yj, xj] = P[j];
  if ((yi > p[0]) !== (yj > p[0]) && p[1] < (xj - xi) * (p[0] - yi) / (yj - yi) + xi) c = !c; } return c; }
function routeVsArea(wpts, P){
  // sample the route every ~2 NM and the area edges every ~2 NM
  const pts = []; for (let i = 0; i < wpts.length - 1; i++){ const a = [wpts[i].lat, wpts[i].lon], b = [wpts[i + 1].lat, wpts[i + 1].lon], n = Math.max(1, Math.ceil(nmBetween(a, b) / 2));
    for (let k = 0; k <= n; k++) pts.push({p: [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], wp: k < n / 2 ? wpts[i].name : wpts[i + 1].name}); }
  const edge = []; for (let i = 0; i < P.length; i++){ const a = P[i], b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(nmBetween(a, b) / 2)); for (let k = 0; k < n; k++) edge.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  let best = {nm: 1e9, wp: ""}; const inside = [];
  for (const x of pts){ if (inPoly(x.p, P)){ inside.push(x.wp); continue; } for (const e of edge){ const d = nmBetween(x.p, e); if (d < best.nm) best = {nm: d, wp: x.wp}; } }
  return inside.length ? {inside: true, nm: 0, wp: [...new Set(inside)]} : {inside: false, nm: Math.round(best.nm), wp: [best.wp]};
}
function geo(N, wpts){
  if (!wpts || wpts.length < 2) return;
  for (const n of N){ const P = areaOf(n.text); if (!P) continue; n.area = P; n.geo = routeVsArea(wpts.filter(w => w.lat != null), P); }
}
function build(docs, edits = {}){
  const uniq = docs.filter(d => !d.duplicate);
  uniq.forEach(d => d.pages.forEach(p => { p.kind = kindOf(p); }));
  const F = flight(uniq), FU = fuel(uniq), L = legs(uniq), MEL = mel(uniq), MET = met(uniq);
  // Your corrections win, and are marked as such
  for (const [k, v] of Object.entries(edits || {})) if (v != null && v !== ""){
    const show = k === "etd" || k === "eta" ? (d => `${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}Z`)(new Date(v)) : k === "fl" ? "FL" + v : undefined;
    F[k] = {...(F[k] || {}), v, ...(show ? {show} : {}), kind: "edited", conf: "high"}; }
  const flt = {fl: F.fl && F.fl.v, dep: F.dep && F.dep.v, dest: F.dest && F.dest.v, etd: F.etd && F.etd.v, eta: F.eta && F.eta.v, deprwy: F.deprwy && F.deprwy.v, destrwy: F.destrwy && F.destrwy.v,
    alts: [...new Set([...(F.altn ? F.altn.v : []), ...FU.alts.map(a => a.icao)])].filter(x => x !== (F.dest && F.dest.v) || (F.altn && F.altn.v.includes(x)))};
  flt.alts = [...new Set(F.altn ? F.altn.v : [])];
  const firs = [...new Set(findAll(uniq, /^\s*([A-Z]{4}) FIR - ([A-Z ]+?) - /, p => p.kind === "legs").map(x => x.m[1]))];
  const N = flt.etd ? assess(notams(uniq), {...flt, alts: flt.alts}) : [];
  geo(N, L.wpts);
  // En-route NOTAMs for FIRs of another country that the route doesn't enter
  const home = (flt.dep || "")[0];
  for (const n of N) if (n.role === "enroute" && n.where && n.where[0] !== home && !firs.includes(n.where) && n.active){ n.active = false; n.pri = "low"; n.status = {k: "notnow", t: "Not on your route's FIRs"}; }
  for (const n of N){ let t = n.plain.split(". ")[0];
    t = t.replace(/(\b[A-Z]?\d{1,2}:\s*)?\d{6}(\.\d+)?N\s*0?\d{6,7}(\.\d+)?E(\s*[a-z]+\s+(VOR|NDB))?[\s,-]*/gi, "").replace(/\b(coord|bounded by|within area bounded by)\s*:?\s*(?=\(|$|and|not|then)/i, "$1 ").replace(/\s{2,}/g, " ").replace(/\s+([,.:;])/g, "$1").trim();
    if (n.area) t = t.replace(/(coord|bounded by)\s*(\([^)]*\))?\s*:?/i, (m, a, b) => `${b ? b + " " : ""}`).replace(/\s{2,}/g, " ").replace(/bounded within\s*/i, "").replace(/\s+(asopo|lapan|sapnu|xopox)\b/gi, "").replace(/\barea and\s*\.?$/, "area");
    if (n.area && n.dayTimes) t = t.replace(/\.?$/, `. On the day: ${n.dayTimes}`);
    n.short = t.length > 170 ? t.slice(0, 165).replace(/\s+\S*$/, "") + "…" : t; }
  const types = {}; uniq.forEach(d => d.pages.forEach(p => { types[p.kind] = (types[p.kind] || 0) + 1; }));
  const missing = [];
  if (!F.flt && !F.callsign) missing.push("Flight number");
  if (!F.etd) missing.push("ETD and ETA");
  if (!FU.block) missing.push("Block fuel");
  if (!FU.trip) missing.push("Trip fuel");
  if (!L.found) missing.push("Shear (SR) on the legs page: confirm by hand");
  if (!Object.keys(MET).length) missing.push("MET pages (METAR and TAF)");
  if (!N.length) missing.push("NOTAM briefing pages");
  return {v: 1, made: Date.now(), docs: docs.map(d => ({name: d.name, size: d.size, hash: d.hash, pages: d.pages.length, duplicate: !!d.duplicate, ocr: d.pages.some(p => p.ocr)})),
    types, F, FU, L, MEL, MET, N, firs, missing};
}
window.__briefParse = {readPdf, analyse, build, layout, kindOf, flight, fuel, legs, mel, met, wxAt, notams, assess, periods, plain, categorize};

// ---------- Weather for the flight: departure at ETD, destination at ETA, alternates after ----------
function weather(r){
  const F = r.F, out = {}, ref = F.etd ? F.etd.v : Date.now(), H = 36e5;
  const one = (icao, T, role) => { const w = wxAt(r.MET, icao, T, ref); if (!w) return null;
    const vis = w.f && w.f.c ? w.f.c.vis : null, temps = (w.temp || []).map(t => ({type: t.type, from: t.from, to: t.to, vis: t.c && t.c.vis, words: window.__cvWx.words(t.c), cat: window.__cvWx.cat(t.c)}));
    const minVis = Math.min(...[vis, ...temps.map(t => t.vis)].filter(v => v != null));
    const obsAge = w.M && w.M.at ? (T - w.M.at) / H : null;
    return {icao, role, T, ...w, vis, minVis: isFinite(minVis) ? minVis : null, temps, obsAge, stale: obsAge != null && obsAge > 3,
      tafCovers: w.Tf ? T >= w.Tf.from && T < w.Tf.to : false, name: (r.MET[icao] || {}).name || "", rwys: (r.MET[icao] || {}).rwys || ""}; };
  if (F.dep) out.dep = one(F.dep.v, F.etd && F.etd.v, "dep");
  if (F.dest) out.dest = one(F.dest.v, F.eta && F.eta.v, "dest");
  const X = window.__cvWx, around = w => { if (!w || !w.Tf || !w.T) return; const L = [];
    for (let t = w.T - H; t <= w.T + H; t += 9e5){ const f = X.at(w.Tf, t); if (!f) continue; L.push({t, c: f.c, type: "Forecast"}); f.temp.forEach(x => L.push({t, c: x.c, type: x.type}));
      w.Tf.groups.filter(g => g.type === "BECMG" && g.from <= t && t < g.to).forEach(g => { const p = X.at(w.Tf, g.from - 6e4); if (p) L.push({t, c: p.c, type: `Still possible until ${zt(g.to)} (BECMG)`}); }); }
    const v = L.filter(x => x.c && x.c.vis != null).sort((a, b) => a.c.vis - b.c.vis)[0];
    if (v){ w.win = {vis: v.c.vis, words: X.words(v.c), cat: X.cat(v.c), t: v.t, type: v.type, fog: L.some(x => /\bFG\b|fog/i.test(X.words(x.c)))};
      if (w.minVis == null || v.c.vis < w.minVis) w.minVis = v.c.vis; } };
  around(out.dep); around(out.dest);
  out.alts = (r.FU.alts.length ? r.FU.alts.map(a => a.icao) : (F.altn ? F.altn.v : [])).map(icao => { const a = r.FU.alts.find(x => x.icao === icao), mins = a ? +a.time.slice(0, 2) * 60 + +a.time.slice(3) : 30;
    return one(icao, F.eta && F.eta.v + mins * 6e4 + 15 * 6e4, "altn"); }).filter(Boolean);
  // A timeline: every 30 minutes from 2 h before ETD to 3 h after ETA, at each airport
  const t0 = F.etd ? F.etd.v - 2 * H : null, t1 = F.eta ? F.eta.v + 3 * H : null;
  out.timeline = t0 && window.__cvWx ? [...new Set([F.dep && F.dep.v, F.dest && F.dest.v, ...out.alts.map(a => a.icao)].filter(Boolean))].map(icao => {
    const a = r.MET[icao], taf = a && (a.tafl[a.tafl.length - 1] || a.tafs[a.tafs.length - 1]), Tf = taf ? window.__cvWx.readTaf(`TAF ${icao} ${taf.raw}`, ref) : null;
    const cells = []; for (let t = t0; t < t1; t += 18e5){ const f = Tf ? window.__cvWx.at(Tf, t) : null;
      const worst = f ? [f.c, ...f.temp.map(x => x.c)].map(c => window.__cvWx.cat(c)) : [];
      const rank = {LIFR: 0, IFR: 1, MVFR: 2, VFR: 3}, cat = worst.sort((a, b) => rank[a] - rank[b])[0] || null;
      cells.push({t, cat, temp: f ? f.temp.length > 0 : false}); }
    return {icao, cells}; }) : [];
  out.t0 = t0; out.t1 = t1;
  return out;
}

// ---------- Threats: only what the package supports, each with its sources ----------
function threats(r, W){
  const T = [], F = r.F, FU = r.FU, N = r.N, add = x => T.push({verify: true, ...x});
  const src = n => ({doc: n.doc, page: n.page, text: n.id + ": " + n.text.split("\n")[0]});
  const vtxt = v => v == null ? "" : v >= 9999 ? "10 km or more" : v >= 1000 ? (v / 1000).toLocaleString("en-GB", {maximumFractionDigits: 1}) + " km" : v + " m";
  // Weather
  const wxThreat = (w, group, phase, label) => { if (!w || w.minVis == null) return;
    const v = w.minVis, s = w.taf ? [{doc: w.taf.doc, page: w.taf.page, text: "TAF " + w.taf.raw.slice(0, 160)}] : [];
    const win = w.win && w.win.vis < (w.vis == null ? 1e9 : w.vis) ? ` Worst within an hour of ${zt(w.T)}: ${w.win.words} (${w.win.type.replace(/^./, c => c.toLowerCase())}, ${zt(w.win.t)}).` : "", fog = w.win && w.win.fog ? " Fog in the forecast." : "";
    if (v < 800) add({group, phase, pri: "high", title: `Low visibility at ${label}: ${vtxt(v)}`, detail: `TAF at ${zt(w.T)}: ${w.words}${w.temps.length ? "; " + w.temps.map(t => `${t.type} ${t.words}`).join("; ") : ""}.${win}${fog}`, consider: ["Low-visibility procedures and taxi routes", "RVR against your take-off or landing minima and your approval", "Alternates and fuel"], src: s});
    else if (v < 3000) add({group, phase, pri: v <= 1500 || fog ? "medium" : "low", title: `${fog ? "Fog or mist" : "Reduced visibility"} at ${label}: ${vtxt(v)}`, detail: `TAF at ${zt(w.T)}: ${w.words}${w.temps.length ? "; " + w.temps.map(t => `${t.type} ${t.words}`).join("; ") : ""}.${win}${fog}`, consider: ["The latest METAR, ATIS and RVR before you go", "Your minima for the approach or take-off you plan"], src: s});
    if (w.stale) stale.push(w);
    if (w.taf && !w.tafCovers) add({group, phase, pri: "medium", title: `No TAF covers ${w.icao} at your time`, detail: "The TAF in the package doesn't reach your time there.", consider: ["Get a current TAF"], src: [{doc: w.taf.doc, page: w.taf.page, text: w.taf.raw.slice(0, 80)}]});
  };
  const stale = [];
  if (W){ wxThreat(W.dep, "Departure", "Departure", `departure (${F.dep && F.dep.v})`); wxThreat(W.dest, "Destination", "Approach and landing", `destination (${F.dest && F.dest.v})`);
    for (const a of W.alts) wxThreat(a, "Alternate", "Diversion", `alternate ${a.icao}`); }
  if (stale.length){ const at = stale[0].M.at, u = [...new Set(stale.map(w => w.icao))];
    add({group: "Weather", phase: "Planning", pri: "medium", title: `Weather in the package is ${Math.round(stale[0].obsAge)} h old`, detail: `The METARs are from ${zt(at)}, hours before your times at ${u.join(", ")}. Forecasts are used for those times.`, consider: ["Get the latest METAR, TAF and ATIS before you go"], src: stale.filter(w => w.metar).slice(0, 3).map(w => ({doc: w.metar.doc, page: w.metar.page, text: "METAR " + w.metar.raw.slice(0, 120)}))}); }
  // NOTAMs, grouped per airport and kind so one threat stands for several NOTAMs
  const groups = {};
  // Areas with coordinates: measured against the route
  const RESTRICT = /NOT AVBL|CLSD|CLOSED|RESTRICTED|DANGER|EXER|DRONE|PROHIBITED|FIRING|ACTIVATED|ACT\b|RPAS|UAS\b/;
  for (const n of N.filter(n => n.geo && n.active && n.cat.k === "airspace" || n.geo && n.active && /DRONE|RPAS/.test(n.text.toUpperCase()))){
    if (!RESTRICT.test(n.text.toUpperCase())) continue;
    const lowArea = /^\s*(GND|SFC|MSL)?\s*[-–]?\s*\d{3,4}\s*FT/.test(n.hi || "") || /(^|\D)(0?[0-2]\d{3}|[1-9]\d{2})\s*FT/.test(n.hi || "");
    const g = n.geo, lv = n.lo || n.hi ? ` (${n.lo || "?"}–${n.hi || "?"})` : "";
    if (lowArea){ if (g.inside || g.nm <= 5) add({group: "Departure", phase: "Departure and arrival", pri: "low", title: `Low-level area near the route${lv}`, detail: `${n.id}: ${n.plain.split(". ")[0].slice(0, 160)}.`, consider: ["Below the levels you fly except close to the runway"], src: [src(n)], geo: true}); n.geoDone = true; continue; }
    if (g.inside) add({group: "ATC and airspace", phase: "En route", pri: "high", title: `Route goes through a NOTAM area${lv}`, detail: `${n.id}: ${n.short}. The route is inside it near ${g.wp.join(", ")}.`, consider: ["Expect a re-route or level change: check with dispatch and ATC"], src: [src(n)], geo: true});
    else if (g.nm <= 25) add({group: "ATC and airspace", phase: "En route", pri: "medium", title: `Route passes ${g.nm} NM from a NOTAM area${lv}`, detail: `${n.id}: ${n.short}. Closest near ${g.wp.join(", ")}.`, consider: ["Expect radar vectors or a level restriction near the area"], src: [src(n)], geo: true});
    n.geoDone = true;
  }
  for (const n of N.filter(n => n.active && n.pri !== "low" && !n.geoDone)){
    const g = n.role === "dep" ? "Departure" : n.role === "dest" ? "Destination" : n.role === "enroute" ? (n.cat.k === "gnss" ? "Navigation" : "ATC and airspace") : "Alternate";
    const key = g + "|" + n.where + "|" + n.cat.k; (groups[key] = groups[key] || {g, where: n.where, cat: n.cat, list: []}).list.push(n); }
  for (const x of Object.values(groups)){
    x.list.sort((a, b) => (a.pri === "high" ? 0 : 1) - (b.pri === "high" ? 0 : 1));
    const hi = x.list.some(n => n.pri === "high" && n.role !== "altn2"), ids = x.list.map(n => n.id).join(", ");
    const place = x.g === "ATC and airspace" || x.g === "Navigation" ? `en route (${[...new Set(x.list.flatMap(n => n.firs || [n.where]))].join(", ")})` : x.where;
    const phase = x.g === "Departure" ? "Taxi and departure" : x.g === "Destination" ? "Approach and landing" : x.g === "Alternate" ? "Diversion" : "En route";
    const title = {turn: `Runway turning restriction at ${place}`, separation: `ATC separation trials ${place}`, runway: `Runway restriction at ${place}`, approach: `Approach aids changed at ${place}`, minima: `Approach minima revised at ${place}`, taxiway: `Taxiway restrictions at ${place}`, birds: `Bird activity at ${place}`,
      gnss: `GNSS interference ${place}`, airspace: `Airspace restrictions ${place}`, construction: `Works near the runway at ${place}`, lighting: `Lights affected at ${place}`, ground: `Stand restrictions at ${place}`}[x.cat.k] || `${x.cat.label} at ${place}`;
    add({group: x.g === "Navigation" ? "Navigation" : x.g, phase, pri: hi ? "high" : "medium", title, detail: x.list.map(n => `${n.id}: ${n.plain.split(". ")[0]}.`).join(" "), consider: [x.list[0].impact].filter(Boolean), src: x.list.map(src), notams: ids});
  }
  // Aircraft
  for (const m of r.MEL) add({group: "Aircraft", phase: "All", pri: "medium", title: `${m.type} item: ${m.desc.toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/\b(rh|lh|apu|eng|fwd|aft)\b/gi, x => x.toUpperCase())}`, detail: `${m.type} ${m.ref} on ${m.reg}.${FU.extraWhy && /MEL|CDL|PENALTY/i.test(FU.extraWhy.v) ? " OFP: " + FU.extraWhy.v.toLowerCase() + "." : ""}`,
    consider: [`The ${m.type} entry in the approved ${m.type === "CDL" ? "CDL" : "MEL"}: its limits, performance and fuel penalties`, "Whether it affects the approach or runway you plan"], src: [{doc: m.doc, page: m.page, text: m.text}].concat(FU.extraWhy && /MEL|CDL|PENALTY/i.test(FU.extraWhy.v) ? [{doc: FU.extraWhy.doc, page: FU.extraWhy.page, text: FU.extraWhy.text}] : [])});
  // Fuel and performance
  for (const c of (FU.calc.checks || []).filter(c => !c.ok)) add({group: "Fuel and performance", phase: "Planning", pri: "high", title: `${c.label} doesn't add up`, detail: `${c.how} = ${c.sum}, but the OFP shows ${c.total}. The OFP hasn't been changed.`, consider: ["Check with dispatch"], src: [{doc: c.doc, page: c.page, text: `${c.label} ${c.total}`}]});
  for (const c of FU.calc.conflicts || []) add({group: "Fuel and performance", phase: "Planning", pri: "high", title: `${c.what} differs between documents`, detail: `${c.a.v} on page ${c.a.page}, ${c.b.v} on page ${c.b.page}.`, consider: ["Check which is current with dispatch"], src: [c.a, c.b]});
  const tow = FU.tow, rt = FU.rtow;
  if (tow && rt && rt.v - tow.plan.v < 1500) add({group: "Fuel and performance", phase: "Take-off", pri: rt.v < tow.plan.v ? "high" : "medium", title: `Take-off weight close to RTOW`, detail: `Planned TOW ${tow.plan.v} kg, RTOW ${rt.v} kg: ${rt.v - tow.plan.v} kg margin.`, consider: ["RTOW for the actual runway, intersection and weather"], src: [rt, tow.plan]});
  if (r.L.shear && r.L.shear.v >= 5) add({group: "En route", phase: "Cruise", pri: r.L.shear.v >= 7 ? "medium" : "low", title: `Wind shear rate ${r.L.shear.v} at ${r.L.shear.at.join(", ")}`, detail: `The highest SR on the legs page (page ${r.L.shear.sub || r.L.shear.page}).`, consider: ["Seat belt sign and cabin service timing", "Turbulence reports from traffic ahead"], src: [r.L.shear]});
  if (!r.L.found) add({group: "En route", phase: "Cruise", pri: "medium", title: "Shear (SR) not found", detail: "CrewVault couldn't find the SR column on the legs page.", consider: ["Read the SR column on the OFP legs page yourself"], src: []});
  const order = {high: 0, medium: 1, low: 2};
  return T.sort((a, b) => order[a.pri] - order[b.pri]);
}
const zt = t => { const d = new Date(t); return `${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}Z`; };

// ---------- Alternates side by side ----------
function alternates(r, W){
  return r.FU.alts.map(a => {
    const w = W && W.alts.find(x => x.icao === a.icao), N = r.N.filter(n => n.where === a.icao);
    return {icao: a.icao, planned: a.planned, isDest: (r.F.altn && r.F.altn.v || []).includes(a.icao), dist: a.dist, fuel: a.fuel, time: a.time, fl: a.fl, mdf: a.mdf, src: a.src,
      wx: w ? {T: w.T, words: w.words, cat: w.cat, temps: w.temps, minVis: w.minVis} : null, rwys: (r.MET[a.icao] || {}).rwys || "",
      runway: N.filter(n => n.cat.k === "runway"), approach: N.filter(n => (n.cat.k === "approach" || n.cat.k === "minima") && n.active), other: N.filter(n => n.active && n.pri !== "low" && !["runway", "approach", "minima"].includes(n.cat.k)),
      missing: [!w && "weather", !N.length && "NOTAMs"].filter(Boolean)};
  });
}

// ---------- The Commander's Briefing: concise, in cockpit order ----------
function briefing(r, W, TH){
  const F = r.F, FU = r.FU, C = FU.calc, v = x => x && x.v, kg = x => x == null ? "—" : Math.round(x).toLocaleString("en-GB") + " kg";
  const S = [], sec = (k, t, lines) => S.push({k, t, text: lines.filter(Boolean).join("\n")});
  const act = role => r.N.filter(n => n.role === role && n.active && n.pri !== "low");
  const first = n => (n.short || n.plain).replace(/\.+$/, "");
  const dot = t => /[….]$/.test(t) ? t : t + ".";
  const nl = list => list.map(n => `• ${n.id}: ${dot(first(n))}${n.geo ? (n.geo.inside ? " Route goes through it." : ` Route passes ${n.geo.nm} NM away.`) : ""}`);
  sec("id", "Flight", [`${v(F.flt) || v(F.callsign) || "Flight"}${F.callsign ? " / " + F.callsign.v : ""} · ${F.date ? F.date.show : ""}`, `${v(F.dep) || "?"} → ${v(F.dest) || "?"} · ETD ${F.etd ? F.etd.show : "?"} · ETA ${F.eta ? F.eta.show : "?"}${F.flttime ? " · flight time " + F.flttime.v : ""}`]);
  sec("ac", "Aircraft", [`${v(F.reg) || "?"} · ${v(F.type) || "?"}`, r.MEL.length ? `${r.MEL.length} MEL/CDL item${r.MEL.length > 1 ? "s" : ""}: ${r.MEL.map(m => `${m.type} ${m.ref} ${m.desc}`).join("; ")}` : "No MEL/CDL items listed."]);
  sec("route", "Route and cruise", [v(F.route) || "", `${F.fl ? F.fl.show : ""}${F.dist ? " · " + F.dist.show : ""}${F.wc ? " · average wind " + F.wc.v : ""}${F.ci ? " · CI " + F.ci.v : ""}`,
    r.L.shear ? `Highest shear: SR ${r.L.shear.v} at ${r.L.shear.at.join(", ")} (FL${r.L.shear.fl || "?"}).` : "Shear: not found on the legs page, check the OFP."]);
  sec("fuel", "Fuel and weights", [`Block ${kg(v(FU.block))} · take-off ${kg(C.tof && C.tof.v)} · trip ${kg(v(FU.trip))} · arrival ${kg(C.arr && C.arr.v)}`,
    `Reserve: contingency ${kg(v(FU.cont))}, alternate ${kg(v(FU.altn))}${FU.altn ? " (" + FU.altn.to + ")" : ""}, final ${kg(v(FU.fres))}${v(FU.extra) ? `, extra ${kg(v(FU.extra))}${FU.extraWhy ? " (" + FU.extraWhy.v.toLowerCase() + ")" : ""}` : ""}.`,
    FU.zfw ? `ZFW ${kg(FU.zfw.plan.v)} · TOW ${kg(FU.tow && FU.tow.plan.v)} · LDW ${kg(FU.ldw && FU.ldw.plan.v)}` : "",
    C.maxFuel ? `Most fuel you can carry: about ${kg(C.maxFuel.tof)} take-off fuel (${kg(C.maxFuel.block)} block), limited by ${C.maxFuel.limit.k}: ${kg(C.maxFuel.more)} above the plan.` : "",
    (C.checks || []).some(c => !c.ok) ? "⚠ Fuel figures don't add up: see Overview." : "OFP fuel sums check out."]);
  const wxl = w => w ? `${w.icao} at ${zt(w.T)}: ${w.words || "no forecast"}${w.temps.length ? "; " + w.temps.map(t => `${t.type} ${t.words}`).join("; ") : ""}${w.win && w.win.vis < (w.vis == null ? 1e9 : w.vis) ? `. Within an hour: ${w.win.words} (${w.win.type.replace(/^./, c => c.toLowerCase())})` : ""}${w.stale ? ` (METAR ${Math.round(w.obsAge)} h old: get the latest)` : ""}` : "";
  sec("dep", "Departure", [W && wxl(W.dep), F.deprwy ? `Runway ${F.deprwy.v} planned.` : "", ...nl(act("dep"))]);
  sec("enr", "En route", [r.firs.length ? `FIRs on the route: ${r.firs.join(", ")}` : "", ...nl(act("enroute").filter(n => !n.geo || n.geo.nm <= 50))]);
  sec("dest", "Destination", [W && wxl(W.dest), F.destrwy ? `Runway ${F.destrwy.v} planned.` : "", ...nl(act("dest"))]);
  sec("altn", "Alternates", [...(W ? W.alts.map(wxl) : []), ...FU.alts.map(a => `${a.icao}${a.planned ? " (planned)" : ""}: ${a.dist} NM, ${kg(a.fuel)}, ${a.time}, FL${a.fl}`), ...nl(act("altn"))]);
  const sig = r.N.filter(n => n.active && n.pri === "high");
  sec("notam", "Significant NOTAMs", sig.length ? nl(sig) : ["None rated high for your times."]);
  sec("mel", "MEL/CDL", r.MEL.length ? r.MEL.map(m => `• ${m.type} ${m.ref}: ${m.desc}. Check the approved ${m.type} for limits and penalties.`) : ["None listed."]);
  sec("perf", "Performance", [FU.rtow ? `RTOW ${kg(FU.rtow.v)} (release): planned TOW ${kg(FU.tow && FU.tow.plan.v)}, margin ${kg(FU.rtow.v - (FU.tow ? FU.tow.plan.v : 0))}. Check RTOW for the actual runway and weather.` : "No RTOW in the package.",
    C.maxFuel ? `Landing-weight margin: ${kg(FU.ldw ? FU.ldw.max.v - FU.ldw.plan.v : null)}.` : ""]);
  sec("threats", "Threats", TH.length ? TH.filter(t => t.pri !== "low").slice(0, 10).map(t => `• [${t.pri.toUpperCase()}] ${t.title}`) : ["None identified from the package."]);
  sec("actions", "Crew action points", [...new Set(TH.filter(t => t.pri !== "low").flatMap(t => t.consider))].slice(0, 8).map(x => "• " + x));
  sec("verify", "To verify", ["• Latest METAR, TAF and ATIS", "• NOTAMs issued after the package was printed", ...r.missing.map(m => "• " + m), ...TH.filter(t => /h old|No TAF|Shear \(SR\) not/.test(t.title)).map(t => "• " + t.title)]);
  return S;
}
window.__briefParse.weather = weather; window.__briefParse.threats = threats; window.__briefParse.alternates = alternates; window.__briefParse.briefing = briefing;
})();
