// CrewVault (test build) — read a salary annexure photo or PDF on this phone and turn it into pay items.
// The picture or PDF is read here and never uploaded or saved: only the pay items the pilot keeps are stored.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const inr = n => (n < 0 ? "−" : "") + "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
let sayTo = null; // the logbook shows the reader's progress in its own place
const status = t => { if (sayTo){ sayTo(t); return; } const el = $("ax-status"); if (el){ el.textContent = t; el.hidden = !t; } };

// ---------- Text from the file ----------
function loadScript(src){ return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("Couldn't load " + src)); document.head.appendChild(s); }); }
let worker = null;
// The English model is kept as text (base64 of the .gz file) so any web host serves it. It is put where the reader keeps
// its model on this phone (its own store, "./eng.traineddata"), so the reader finds it there and never fetches a .gz file.
const idb = (mode, fn) => new Promise((ok, no) => { const o = indexedDB.open("keyval-store"); o.onupgradeneeded = () => o.result.createObjectStore("keyval");
  o.onerror = () => no(o.error); o.onsuccess = () => { const db = o.result, t = db.transaction("keyval", mode), r = fn(t.objectStore("keyval")); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = () => no(t.error); }; });
async function putModel(){
  const KEY = "./eng.traineddata";
  try { if (await idb("readonly", st => st.get(KEY))) return; } catch(e){}
  const r = await fetch("lib/ocr/eng.traineddata.txt");
  if (!r.ok) throw new Error("Couldn't load the reading model.");
  const bin = atob((await r.text()).trim()), data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  await idb("readwrite", st => st.put(data, KEY));
}
async function ocr(canvas){
  await ready();
  const {data} = await worker.recognize(canvas);
  return data.text.split(/\r?\n/);
}
async function ready(){
  if (!window.Tesseract) await loadScript("lib/ocr/tesseract.min.js");
  if (!worker){
    status("Getting the reader ready (first time only)…");
    await putModel();
    worker = await Tesseract.createWorker("eng", 1, {workerPath: "lib/ocr/worker.min.js", corePath: "lib/ocr/", langPath: "lib/ocr/", gzip: true,
      logger: m => { if (m.status === "recognizing text") status(`Reading… ${Math.round(m.progress * 100)}%`); }});
    await worker.setParameters({preserve_interword_spaces: "1"});
  }
}
// How much a photo is tilted (radians): the angle at which its rows of text line up best.
function skew(img, w0, h0){
  const k = 700 / Math.max(w0, h0), w = Math.round(w0 * k), h = Math.round(h0 * k);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
  const p = g.getImageData(0, 0, w, h).data, pts = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1){ const i = (y * w + x) * 4; if (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] < 140) pts.push(x - w / 2, y - h / 2); }
  let best = 0, bestV = -1;
  for (let d = -6; d <= 6; d += 0.2){ const a = d * Math.PI / 180, sn = Math.sin(a), cs = Math.cos(a), bins = new Float64Array(h * 2);
    for (let i = 0; i < pts.length; i += 2){ const y = Math.round(pts[i + 1] * cs - pts[i] * sn + h); if (y >= 0 && y < bins.length) bins[y]++; }
    let v = 0; for (let i = 1; i < bins.length; i++){ const dd = bins[i] - bins[i - 1]; v += dd * dd; }
    if (v > bestV){ bestV = v; best = a; } }
  return best;
}
// A photo: straightened, scaled to a readable size, in grey with a little more contrast.
function prep(img){
  const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
  const k = Math.min(2.5, 2400 / Math.max(w0, h0)); const w = Math.round(w0 * k), h = Math.round(h0 * k);
  const ang = skew(img, w0, h0);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.translate(w / 2, h / 2); g.rotate(-ang); g.drawImage(img, -w / 2, -h / 2, w, h); g.setTransform(1, 0, 0, 1, 0, 0);
  const d = g.getImageData(0, 0, w, h), p = d.data;
  // Big strongly coloured boxes beside a table (slide panels) spill their large text into the rows: they are whitened.
  // Coloured heading rows are short, so they stay.
  { const S = 16, gw = Math.ceil(w / S), gh = Math.ceil(h / S), sat = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++){ let n = 0, t = 0;
      for (let y = gy * S; y < Math.min(h, gy * S + S); y += 2) for (let x = gx * S; x < Math.min(w, gx * S + S); x += 2){ const i = (y * w + x) * 4; t++;
        if (Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]) > 90) n++; }
      sat[gy * gw + gx] = n > t * 0.45 ? 1 : 0; }
    const seen = new Uint8Array(gw * gh);
    for (let s0 = 0; s0 < gw * gh; s0++){ if (!sat[s0] || seen[s0]) continue;
      const st = [s0]; seen[s0] = 1; let x0 = gw, x1 = 0, y0 = gh, y1 = 0, n = 0;
      while (st.length){ const c = st.pop(), cx = c % gw, cy = (c - cx) / gw; n++;
        x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
        // Neighbours within 2 cells, so the white text inside a panel doesn't split it.
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++){ const nx = cx + dx, ny = cy + dy, k = ny * gw + nx;
          if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && sat[k] && !seen[k]){ seen[k] = 1; st.push(k); } } }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (bh > gh * 0.14 && bw > gw * 0.1 && n > bw * bh * 0.5){ g.fillStyle = "#fff";
        for (let y = y0 * S; y < Math.min(h, (y1 + 1) * S); y++) for (let x = x0 * S; x < Math.min(w, (x1 + 1) * S); x++){ const i = (y * w + x) * 4; p[i] = p[i + 1] = p[i + 2] = 255; } } } }
  // Even out the light (photos of a screen or of paper under a lamp are darker at the edges): each pixel is
  // compared with the average brightness around it, so dim corners read as well as the bright middle.
  { const gr = new Float32Array(w * h); for (let i = 0, j = 0; i < p.length; i += 4, j++) gr[j] = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    const W = w + 1, I = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++){ let row = 0; for (let x = 0; x < w; x++){ row += gr[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; } }
    const R = Math.max(20, Math.round(Math.max(w, h) / 40));
    for (let y = 0; y < h; y++){ const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
      for (let x = 0; x < w; x++){ const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1);
        const mean = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((y1 - y0) * (x1 - x0));
        // Text is darker than its surroundings; the surroundings become white whatever their light.
        const bg = Math.max(mean * 1.08, 40), v = Math.max(0, Math.min(255, gr[y * w + x] / bg * 255)), i = (y * w + x) * 4;
        const c = Math.max(0, Math.min(255, (v - 128) * 1.35 + 140)); p[i] = p[i + 1] = p[i + 2] = c; } } }
  // Table borders confuse the reader: long straight dark lines are whitened (text strokes are much shorter).
  const dark = new Uint8Array(w * h); for (let i = 0, j = 0; i < p.length; i += 4, j++) dark[j] = p[i] < 175 ? 1 : 0;
  const wipe = new Uint8Array(w * h);
  const LH = Math.max(60, Math.round(w * 0.06)), LV = Math.max(70, Math.round(h * 0.035));
  for (let y = 1; y < h - 1; y++){ let run = 0;
    for (let x = 0; x <= w; x++){ const on = x < w && (dark[y * w + x] || dark[(y - 1) * w + x] || dark[(y + 1) * w + x]);
      if (on) run++; else { if (run >= LH) for (let k = x - run; k < x; k++){ wipe[(y - 1) * w + k] = wipe[y * w + k] = wipe[(y + 1) * w + k] = 1; } run = 0; } } }
  for (let x = 1; x < w - 1; x++){ let run = 0;
    for (let y = 0; y <= h; y++){ const on = y < h && (dark[y * w + x] || dark[y * w + x - 1] || dark[y * w + x + 1]);
      if (on) run++; else { if (run >= LV) for (let k = y - run; k < y; k++){ wipe[k * w + x - 1] = wipe[k * w + x] = wipe[k * w + x + 1] = 1; } run = 0; } } }
  for (let j = 0, i = 0; j < w * h; j++, i += 4) if (wipe[j] && dark[j]) p[i] = p[i + 1] = p[i + 2] = 255;
  g.putImageData(d, 0, 0); return c;
}
const fileImage = f => new Promise((ok, no) => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => no(new Error("That picture couldn't be opened.")); im.src = u; });
async function linesOf(file){
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)){
    status("Reading the PDF…");
    const buf = await file.arrayBuffer();
    const lines = await window.__roster.pdfLines(buf.slice(0));
    if (lines.filter(l => /\d/.test(l)).length >= 3) return {lines, how: "pdf"};
    // A scanned PDF has no text: read each page as a picture.
    const doc = await pdfjsLib.getDocument({data: buf}).promise; let out = [];
    for (let p = 1; p <= Math.min(doc.numPages, 6); p++){
      const page = await doc.getPage(p), vp = page.getViewport({scale: 2.2});
      const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
      await page.render({canvasContext: c.getContext("2d"), viewport: vp}).promise;
      status(`Reading page ${p}…`); out = out.concat(await ocr(prep(c)));
    }
    return {lines: out, how: "scan"};
  }
  return {lines: await ocr(prep(await fileImage(file))), how: "photo"};
}

// ---------- Lines to pay items ----------
// Indian and western amounts: 1,50,000 · 150,000 · 1.50.000 (as photos are sometimes read) · 6000 · 6,000.50
function toNum(t){
  t = t.replace(/[₹\s]/g, "");
  const seps = (t.match(/[.,]/g) || []).length;
  if (seps === 0) return +t;
  const last = t.split(/[.,]/).pop();
  if (seps === 1 && /\./.test(t) && last.length <= 2) return +t;            // 6000.50
  if (seps >= 2 && /[.,]\d{1,2}$/.test(t) && /,/.test(t)) return +t.replace(/,/g, ""); // 1,50,000.00
  return +t.replace(/[.,]/g, "");                                            // 1,50,000 · 150,000 · 1.50.000
}
const HOURS = /(above|beyond|over|exceeding|more than|after|>|from|upto|up to|till|below|under|<)?\s*(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?\s*(?:block\s*)?(?:hrs?|hours?)\b/i;
const KIND = [
  ["deduct", /provident|\bp\.?\s?f\b|deduction|professional tax|\btds\b|income tax|\besic?\b|\bnps\b|recovery/i],
  ["night", /layover|night\s*(stop|halt)?|\bhalt\b|per night|overnight/i],
  ["sector", /sector|landing|per leg|per flight/i],
  ["duty", /standby|stand-by|reserve|duty hour|per duty|\bsod\b|deadhead|positioning/i],
  ["hour", /per (block )?h(ou)?r|hourly|\/\s*hr|per hour|block hour|flying allowance|flying pay|flight pay|productivity|\bpli\b|\bfa\b/i],
  ["year", /per annum|annual|yearly|\bp\.?\s?a\.?\b|bonus|variable pay|incentive|joining|retention|\bctc\b/i],
];
const TOTAL = /^(grand\s+)?(total|gross|net|ctc|cost to (the )?company|sub\s*-?\s*total|take\s*home)\b|\btotal\b|\bgross\b|\bctc\b|cost to (the )?company|^t\W?[o0]\W?[tw]\W?[a4]?\W?[l1]/i;
// Pay tables by grade (one row a grade: hours and amounts, the newest amount on the right).
const GRADE = /^(designated examiner|type rating (instructor|examiner)|line training (captain|commander)|senior (captain|commander|first officer|co-?pilot)|trainee (captain|commander)|junior first officer|first officer|captain|commander|co-?pilot|examiner|instructor|\b(tre|tri|sfo|jfo|fo|lte|ltc|p1|p2)\b)/i;
// Pay heads named without an amount ("LTIP will continue in addition"): offered to add.
const HEAD = /reward|incentive|bonus|allowance|sector pay|longevity|\bltip\b|\besops?\b|stock option|reimbursement|insurance|perquisite|\bperks?\b|gratuity/i;
function headsOf(l){
  return l.replace(/^[^A-Za-z]+/, "").replace(/^(?:(?:[A-Za-z]|[a-z][A-Za-z]|[A-Z][a-z]|[|!\/\\\[\]{}()~*#]+)\s+)+(?=[*•]?[A-Z][a-z])/, "").split(/\s+(?:will|shall|are|is|continue[sd]?|remain|to be)\b/i)[0]
    .split(/\s*(?:,|\band\b|&)\s*/i).map(x => x.replace(/^.*\b(around|about|regarding|towards)\s+/i, "").replace(/^(the|a|an|your)\s+/i, "").replace(/[^A-Za-z0-9)\]]+$/, "").trim())
    .filter(x => HEAD.test(x) && x.length >= 4 && x.length <= 48 && x.split(" ").length <= 6)
    .map(x => x[0].toUpperCase() + x.slice(1));
}
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "";
function parse(lines){
  const items = [], totals = [], skipped = [], grades = [], heads = [], ctc = []; let annual = false, twoCols = false, section = "", pat = "", upto = "";
  for (let raw of lines){
    let l = String(raw).replace(/[|_]+/g, " ").replace(/\s+/g, " ").trim(); if (!l) continue;
    l = l.replace(/\bP[o0]y\b/g, "Pay").replace(/\bfl(ent)\b/g, "Rent").replace(/\bGr[o0]tu[il1]ty\b/gi, "Gratuity").replace(/\bD[o0]ys\b/g, "Days").replace(/\$(?=\d)/g, "5").replace(/(\d[.,]\d{2})\)/g, "$11");                        // "$5,000" and "5.29)" as photos are often read
    // Slide or page titles: "Standard Pattern — Hourly Payout by Grade".
    const pm = l.match(/\b(standard|lifestyle|domestic|international|wide-?body|narrow-?body)\b\s*(pattern|patterns|roster|scheme|fleet)?/i);
    if (pm && /grade|pattern|salary|payout|pay\b/i.test(l) && !/\d{3}/.test(l)) pat = cap1(pm[1]);
    if (/by grade|grade-?wise|\bpayout\b|fixed salary|hourly/i.test(l) && !/\d{3}/.test(l)) section = /fixed (salary|pay)/i.test(l) ? "fixed" : /hourly|per (block )?hour|payout/i.test(l) ? "hour" : /salary/i.test(l) ? "fixed" : section;
    const um = l.match(/up ?to (\d{2,3}) (?:block )?h(?:ou)?rs?/i); if (um && !/\d{3},/.test(l)) upto = um[1];
    // A grade row.
    const gl = l.replace(/^[^A-Za-z]+/, ""), gm = gl.match(GRADE);
    if (gm){ const rest = gl.slice(gm[0].length);
      const nums = [...rest.matchAll(/\d{1,3}(?:[.,]\d{2,3})+|\d+/g)].map(x => x[0]);
      const amts = nums.filter(x => toNum(x) >= 1000).map(toNum), hrs = nums.filter(x => /^\d{2}$/.test(x)).map(Number);
      if (amts.length){ const v = amts[amts.length - 1], kind = section || (v < 20000 ? "hour" : "fixed");
        grades.push({grade: gm[0].replace(/\s+/g, " ").replace(/\b\w/g, c => c.toUpperCase()), pat, kind, v, h: hrs.length ? hrs[hrs.length - 1] : "", n: amts.length});
        continue; } }
    if (!/\d{3}/.test(l) && HEAD.test(l) && !/^(grade|current|new)\b/i.test(l)) for (const x of headsOf(l)) if (!heads.some(y => y.toLowerCase() === x.toLowerCase())) heads.push(x);
    // Column headings: "Per Month  Per Annum" etc.
    const hasM = /per month|monthly|\bp\.?\s?m\.?\b/i.test(l), hasA = /per annum|annual|yearly|\bp\.?\s?a\.?\b/i.test(l);
    if (!/\d{3}/.test(l)){ if (hasM && hasA) twoCols = true; else if (hasA) annual = true; else if (hasM) annual = false; continue; }
    l = l.replace(/^(?:(?:[A-Za-z]|[a-z][A-Za-z]|[A-Z][a-z]|[|!\/\\\[\]{}()~]+)\s+)+(?=[*•]?[A-Z][a-z]|[*•]?[A-Z]{2,}\b)/, ""); // border marks read as letters: "I Basic", "J If Special"
    if (/\bleaves?\b|\bdays? (off|per)\b/i.test(l) && !/\d{4}|\d{1,3},\d{3}/.test(l)) continue;                   // leave days are not amounts
    l = l.replace(/^\s*(\(?[0-9]{1,2}[.)]|\(?[a-z][.)]|\(?[ivx]{1,4}[.)]|[0-9]{1,2}(?=\s+[A-Za-z]))\s+/i, ""); // "1." "a)" "iv." "1 Basic"
    l = l.replace(/^[^A-Za-z(]+(?=[A-Za-z(])/, "");                                       // stray marks the photo reader adds
    // Hour marks in the name ("above 70 hrs", "71-80 hrs") are not amounts.
    let from = "", to = ""; const hm = l.match(HOURS);
    if (hm){ const w = (hm[1] || "").toLowerCase(), a = hm[2], b = hm[3];
      if (b){ from = String(+a > 0 ? +a - (+a % 10 === 1 ? 1 : 0) : 0); to = b; }
      else if (/up ?to|till|below|under|</.test(w)) to = a; else from = a;
    }
    // m: the line with hour marks, percentages and codes like A320 hidden, so only amounts are left as numbers.
    let m = hm ? l.replace(hm[0], hm[0].replace(/\d/g, "#")) : l;
    m = m.replace(/\b\d{1,2}(st|nd|rd|th)?[\s.\/-]+[A-Za-z]{3,9}\.?,?[\s.\/-]+(19|20)\d{2}\b/g, x => x.replace(/\d/g, "#")); // "1 April 2025", misread or not
    if (/\b(jan|feb|mar|apr|ap[nr]l|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\bfy\b|\byear\b/i.test(m)) m = m.replace(/\b(19|20)\d{2}\b/g, "####");
    m = m.replace(/\d+(\.\d+)?\s*%/g, x => x.replace(/\d/g, "#")).replace(/[A-Za-z]\d+/g, x => x.replace(/\d/g, "#"));
    const nums = [...m.matchAll(/(?:₹|\brs\.?|\binr)?\s*(\d{1,3}(?:[.,]\d{2,3})+(?:[.,]\d{1,2})?|\d+(?:\.\d{1,2})?)/gi)]
      .map(x => ({i: x.index, v: toNum(x[1])})).filter(n => isFinite(n.v) && n.v >= 10);
    if (!nums.length){
      const lost = m.match(/^([A-Za-z][A-Za-z ()&'.\/-]{3,60}?)\s+[^A-Za-z0-9]*0{3,}\b/);
      if (lost && KIND.some(([, re]) => re.test(lost[1])) || lost && /allowance|pay\b|salary|basic/i.test(lost[1])) items.push({label: lost[1].trim(), kind: "month", amt: "0", from: "", to: "", check: true});
      continue; }
    let label = l.slice(0, nums[0].i).replace(/(₹|\brs\.?|\binr)\s*$/i, "").replace(/[^A-Za-z0-9)\]]+$/, "").replace(/\s+/g, " ").trim();
    const before = label;
    label = label.replace(/(\s+([a-z.~\-—_=:;,'"`]{1,2}|[A-Za-z]|\d))+$/, "").trim();       // stray marks after the name
    let check = label !== before;
    if ((label.match(/[a-z]/gi) || []).length < 3){ skipped.push(raw); continue; }
    const vals = nums.map(n => n.v);
    if (twoCols && vals.length === 1 && !/per (hour|night|sector|block)|hourly|annum|bonus/i.test(label)) check = true; // a column wasn't read
    if (vals.length >= 2 && Math.abs(vals[1] - vals[0] * 12) > vals[0] * 12 * 0.01 && twoCols) check = true;           // monthly × 12 ≠ yearly
    // Two amounts where the second is 12 × the first: monthly and yearly columns.
    let v = vals[0], kind = null, freqA = /\bannual(ly)?\b|\byearly\b/i.test(l);
    if (vals.length >= 2 && Math.abs(vals[1] - vals[0] * 12) <= vals[0] * 12 * 0.01) kind = "month";
    else if (twoCols && vals.length >= 2) kind = "month";
    label = label.replace(/^[*•]+\s*/, "").replace(/\s+(monthly|annual|annually|yearly|quarterly|one[- ]time)$/i, m0 => { if (/annual|yearly/i.test(m0)) freqA = true; return ""; });
    if (/gratuity|employer'?s? (nps|esi)/i.test(label)){ ctc.push({label, v}); continue; }      // part of CTC: not paid or deducted each month
    if (TOTAL.test(label)){ totals.push({label, v, annual: !twoCols && annual && vals.length === 1}); continue; }
    const kw = KIND.find(([, re]) => re.test(label)); const k2 = kw ? kw[0] : null;
    if (k2 === "deduct") kind = "deduct";                         // a deduction, monthly
    else if (kind === "month"){ from = to = ""; }                 // monthly and yearly columns: a fixed monthly amount
    else if (k2 === "hour" && /fixed|guarantee|minimum|base|@\s*\d|for \d+ (block )?h/i.test(label)){ kind = "month"; from = to = ""; }
    else if (k2 && k2 !== "year") kind = k2;                      // per hour, night, sector or duty hour
    else kind = k2 === "year" || freqA || (annual && !twoCols) ? "year" : "month";
    if (kind !== "hour"){ from = to = ""; }
    items.push({label, kind, amt: String(Math.round(v * 100) / 100), from, to, check});
  }
  // A yearly item in a "Monthly amount" column (Crew Bonus "Annual" 39,250 a month): when the totals only add up with it
  // counted each month, it is a monthly share of a yearly payment, so the item is set to 12 × that a year.
  const sum = k => items.filter(it => it.kind === k).reduce((a, it) => a + +it.amt, 0), near = (x, v) => Math.abs(x - v) <= Math.max(5, x * 0.0005);
  const m = sum("month"), y = sum("year"), d = sum("deduct"), c = ctc.reduce((a, x) => a + x.v, 0);
  // "Crew Bonus (Assumed @ 5%) Annual 39,250": 5% of the gross is a monthly share of a yearly bonus.
  const gross = (totals.find(t => /gross/i.test(t.label) && !t.annual) || {}).v || m;
  for (const it of items){ const pm = it.label.match(/(\d+(?:\.\d+)?)\s*%/);
    if (it.kind === "year" && pm && near(+it.amt, gross * pm[1] / 100)){ it.amt = String(Math.round(+it.amt * 12)); it.check = true; it.label += " (monthly share × 12)"; it.shared = true; } }
  if (y && !items.some(it => it.shared) && totals.some(t => !t.annual && [m + y + d + c, m + y + d, m + y].some(v => near(t.v, v))) && !totals.some(t => !t.annual && [m + y / 12 + d + c, m + y / 12 + d, m + y / 12].some(v => near(t.v, v))))
    for (const it of items) if (it.kind === "year"){ it.amt = String(+it.amt * 12); it.check = true; it.label += " (monthly share × 12)"; }
  return {items, totals, skipped, grades, heads, upto, ctc};
}

// ---------- Page ----------
const sumOf = (items, k) => items.filter(it => it.kind === k).reduce((a, it) => a + +it.amt, 0);
// Grade tables gathered from every picture read this visit (one slide often holds one table).
const seen = {grades: [], heads: [], upto: ""};
function remember(r){
  for (const g of r.grades){ const i = seen.grades.findIndex(x => x.grade === g.grade && x.pat === g.pat && x.kind === g.kind); if (i >= 0) seen.grades[i] = g; else seen.grades.push(g); }
  for (const x of r.heads) if (!seen.heads.some(y => y.toLowerCase() === x.toLowerCase())) seen.heads.push(x);
  if (r.upto) seen.upto = r.upto;
}
function gradeItems(pat, grade){
  const row = k => seen.grades.find(x => x.grade === grade && x.pat === pat && x.kind === k);
  const f = row("fixed"), hr = row("hour"), out = [], tag = pat ? ` (${pat})` : "";
  out.push(f ? {label: `Fixed salary${tag}${f.h ? `, ${f.h} protected hrs` : ""}`, kind: "month", amt: String(f.v)}
             : {label: `Fixed salary${tag}: not on these pages, enter yours`, kind: "month", amt: "0", check: true});
  if (hr) out.push({label: `Hourly payout above ${hr.h || (f && f.h) || 0} hrs${seen.upto ? ` up to ${seen.upto}` : ""}`, kind: "hour", amt: String(hr.v), from: String(hr.h || (f && f.h) || ""), to: seen.upto || ""});
  if (hr && seen.upto) out.push({label: `Hourly payout above ${seen.upto} hrs: rate not on these pages, enter yours`, kind: "hour", amt: "0", from: seen.upto, to: "", check: true});
  return out;
}
function gradeBox(){
  if (!seen.grades.length) return "";
  const pats = [...new Set(seen.grades.map(g => g.pat))], grades = [...new Set(seen.grades.map(g => g.grade))];
  const kinds = new Set(seen.grades.map(g => g.kind));
  return `<div class="ax-grade"><p><b>Pay table by grade found</b>${pats.filter(Boolean).length ? ` (${pats.filter(Boolean).map(esc).join(", ")})` : ""}: ${kinds.has("fixed") ? "fixed salary" : ""}${kinds.size > 1 ? " and " : ""}${kinds.has("hour") ? "hourly payout" : ""}. The newest amount in each row is used. Pick yours:</p>
    ${pats.length > 1 ? `<label class="ax-sel">Pattern <select id="ax-pat">${pats.map(x => `<option>${esc(x)}</option>`).join("")}</select></label>` : ""}
    <label class="ax-sel">Grade <select id="ax-grade">${grades.map(x => `<option>${esc(x)}</option>`).join("")}</select></label>
    <p class="foot" id="ax-gprev"></p>
    <button type="button" class="btn-tinted" id="ax-guse">Use these figures</button>
    ${kinds.has("hour") && !seen.upto ? `<p class="foot">No hour limit for the hourly payout was read (for example "up to 70 hours"). If there is one, type it in the item's "up to" box, and add the rate above it as another item.</p>` : ""}
    ${kinds.size < 2 ? `<p class="foot">Only the ${kinds.has("fixed") ? "fixed salary" : "hourly payout"} table was read. Add the picture of the ${kinds.has("fixed") ? "hourly payout" : "fixed salary"} table too, and both are used.</p>` : ""}</div>`;
}
function wireGrade(){
  const g = $("ax-grade"); if (!g) return;
  const pick = () => ({pat: $("ax-pat") ? $("ax-pat").value : seen.grades[0].pat, grade: g.value});
  const prev = () => { const {pat, grade} = pick(); $("ax-gprev").textContent = gradeItems(pat, grade).map(it => `${it.label}: ${+it.amt ? inr(+it.amt) + (it.kind === "hour" ? " an hour" : " a month") : "—"}`).join(" · "); };
  g.addEventListener("change", prev); if ($("ax-pat")) $("ax-pat").addEventListener("change", prev); prev();
  $("ax-guse").addEventListener("click", () => { const {pat, grade} = pick(), list = gradeItems(pat, grade);
    window.__contract.setItems(list, window.__contract.hasItems() ? confirm("Replace your current pay items with these? Tap Cancel to add them instead.") : true);
    $("ax-guse").textContent = "Added to My contract ✓"; });
}
function headsBox(){
  if (!seen.heads.length) return "";
  return `<div class="ax-heads"><p class="foot">Also named in the annexure, with no amount given:</p>${seen.heads.map((x, i) => `<button type="button" class="chip" data-head="${i}">+ ${esc(x)}</button>`).join(" ")}<p class="foot">Tap one to add it to My contract, then type its amount.</p></div>`;
}
function wireHeads(){
  document.querySelectorAll("[data-head]").forEach(b => b.addEventListener("click", () => {
    window.__contract.setItems([{label: seen.heads[+b.dataset.head], kind: /sector/i.test(seen.heads[+b.dataset.head]) ? "sector" : /ltip|long.?term|longevity|annual|bonus|esop|stock/i.test(seen.heads[+b.dataset.head]) ? "year" : "month", amt: "0", check: true}], false);
    b.disabled = true; b.textContent = "✓ " + seen.heads[+b.dataset.head]; }));
}
function showResult(r, how, raw){
  const box = $("ax-result"); if (!box) return;
  const m = sumOf(r.items, "month"), y = sumOf(r.items, "year") / 12, d = sumOf(r.items, "deduct");
  const near = (x, v) => Math.abs(x - v) <= Math.max(5, x * 0.0005);
  // A total on the annexure is checked against the monthly items, with or without deductions (PF is often inside CTC) and yearly items.
  const c = (r.ctc || []).reduce((a, x) => a + x.v, 0);
  const waysFor = t => /gross/i.test(t.label) ? ways.filter(w => /^your monthly( and yearly)? items$/.test(w[1])) : /ctc|cost to/i.test(t.label) ? ways.filter(w => /deduction|CTC/.test(w[1])) : ways;
  const ways = [[m, "your monthly items"], [m + d, "your monthly items and deductions"], [m + y, "your monthly and yearly items"], [m + y + d, "all your fixed items and deductions"]];
  if (c) ways.push([m + y + d + c, "all your items plus the CTC-only parts"], [m + d + c, "your monthly items, deductions and CTC-only parts"]);
  const tot = r.totals.map(t => { const tm = t.annual ? t.v / 12 : t.v, W = waysFor(t).length ? waysFor(t) : ways, hit = W.find(([v]) => near(tm, v));
    return `<li>${esc(t.label)}: ${inr(t.v)}${t.annual ? " a year" : ""} ${hit ? `✓ matches ${hit[1]}` : (() => { const [cv, cl] = W.reduce((a, w) => Math.abs(tm - w[0]) < Math.abs(tm - a[0]) ? w : a); return `· closest is ${cl}, ${inr(cv)}: ${inr(Math.abs(tm - cv))}${t.annual ? " a month" : ""} ${tm > cv ? "short" : "over"}. Check for a missing or misread amount`; })()}</li>`; }).join("");
  const src = how === "pdf" ? "PDF" : how === "scan" ? "scanned PDF" : how === "photos" ? "pictures" : "photo";
  box.innerHTML = (r.items.length || !seen.grades.length ? `<p><b>${r.items.length ? `Found ${r.items.length} pay ${r.items.length === 1 ? "item" : "items"}` : "No pay items found"}</b> from the ${src}. ${r.items.length ? "They are in My contract below: check each name, how it is paid and the amount, and correct anything that is wrong." : "Try a clearer, straight photo, or add the items by hand."}</p>` : "") +
    gradeBox() + headsBox() +
    (tot ? `<p class="foot">Totals on the annexure (not added as items):</p><ul class="ax-tot">${tot}</ul>` : "") +
    ((r.ctc || []).length ? `<p class="foot">Part of CTC but not paid or deducted each month, so not added: ${r.ctc.map(x => `${esc(x.label)} ${inr(x.v)}`).join(", ")}.</p>` : "") +
    `<details><summary>What the phone read</summary><pre class="ax-raw">${esc(raw.filter(l => l.trim()).join("\n"))}</pre></details>`;
  box.hidden = false; wireGrade(); wireHeads();
}
async function read(files){
  const btn = $("ax-btn"); btn.disabled = true; $("ax-result").hidden = true;
  try {
    let lines = [], how = "";
    for (let i = 0; i < files.length; i++){ if (files.length > 1) status(`Picture ${i + 1} of ${files.length}…`);
      // Each picture is parsed on its own (its title says which table it is), then everything is put together.
      const x = await linesOf(files[i]); remember(parse(x.lines)); lines = lines.concat(x.lines, [""]); how = files.length > 1 ? "photos" : x.how; }
    const r = parse(lines);
    status("");
    if (r.items.length) window.__contract.setItems(r.items, window.__contract.hasItems() ? confirm("Replace your current pay items with the ones read from this annexure? Tap Cancel to add them to your current items instead.") : true);
    showResult(r, how, lines);
  } catch(e){ status(""); const box = $("ax-result"); box.innerHTML = `<p>${esc(e.message || "The annexure couldn't be read.")} Try again, or add the items by hand.</p>`; box.hidden = false; }
  finally { btn.disabled = false; }
}
$("ax-btn").addEventListener("click", () => $("ax-file").click());
$("ax-file").addEventListener("change", e => { const f = [...e.target.files]; e.target.value = ""; if (f.length) read(f); });
window.__annexure = {parse, toNum, seen};
// For the logbook: the words of a photo, or of each page of a scanned PDF, with where they sit, in PDF-like units
// (about 7 to a line of text, y going up the page). Words close together on a line are kept as one phrase.
async function photoWords(file, say){
  sayTo = say || null;
  try {
    const canv = [];
    if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)){
      if (!window.pdfjsLib) await loadScript("lib/pdf.min.js");
      pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
      const doc = await pdfjsLib.getDocument({data: await file.arrayBuffer()}).promise;
      for (let p = 1; p <= Math.min(doc.numPages, 30); p++){
        const page = await doc.getPage(p), vp = page.getViewport({scale: 2.2}), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
        await page.render({canvasContext: c.getContext("2d"), viewport: vp}).promise; canv.push(c); }
    } else canv.push(await fileImage(file));
    const pages = [];
    for (let i = 0; i < canv.length; i++){
      if (canv.length > 1) status(`Reading page ${i + 1} of ${canv.length}…`);
      await ready();
      await worker.setParameters({tessedit_pageseg_mode: "6"});
      const {data} = await worker.recognize(prep(canv[i]));
      await worker.setParameters({tessedit_pageseg_mode: "3"});
      const ws = [];
      for (const l of data.lines || []){ let cur = null;
        for (const w of l.words || []){ const t = String(w.text || "").trim(), b = w.bbox; if (!t || (w.confidence < 40 && !/\d|^[A-Z]{2,}\W*$/.test(t))) continue; const h = b.y1 - b.y0; // low-confidence letters are specks
          if (cur && b.x0 - cur.x1 < Math.max(4, h * 0.7)){ cur.s += " " + t; cur.x1 = b.x1; cur.y0 = Math.min(cur.y0, b.y0); cur.y1 = Math.max(cur.y1, b.y1); }
          else { cur = {s: t, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1}; ws.push(cur); } } }
      const hs = ws.map(w => w.y1 - w.y0).sort((a, b) => a - b), k = 7 / Math.max(1, hs[hs.length >> 1] || 10);
      pages.push(ws.map(w => ({s: w.s, x0: w.x0 * k, x1: w.x1 * k, x: (w.x0 + w.x1) / 2 * k, y: -(w.y0 + w.y1) / 2 * k})));
    }
    return pages;
  } finally { sayTo = null; }
}
window.__ocr = {photoWords};
})();
