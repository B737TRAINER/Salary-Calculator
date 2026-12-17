// CrewVault — Monthly statement: a PDF made on this phone from the saved roster, for the month shown on the Roster tab.
// Summary, pay (estimate), flights, layovers, FDTL, rest after duty, weekly rest and a fatigue guide.
// Nothing is uploaded: the file goes to the phone's Share menu (or a download on a computer).
// A guide only: the payslip and the operator's FDTL records are what count.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const get = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const pad = n => String(n).padStart(2, "0");
const hm = m => { m = Math.max(0, Math.round(m || 0)); return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const MON = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const dd = d => `${pad(d.getDate())} ${MON[d.getMonth()].slice(0, 3)}`;
const ddd = d => `${DOW[d.getDay()]} ${dd(d)}`;
const rs = v => "Rs " + Math.round(v || 0).toLocaleString("en-IN");
const H = 36e5;

// ---- A small PDF writer: A4 portrait, Helvetica, colour fills and text ----
const HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,
  667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,
  556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const ascii = s => String(s == null ? "" : s).replace(/₹/g, "Rs ").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[–—]/g, "-").replace(/·/g, "-").replace(/[^\x20-\x7e]/g, "");
const tw = (s, sz, b) => [...ascii(s)].reduce((a, c) => a + (HW[c.charCodeAt(0) - 32] || 556), 0) * sz / 1000 * (b ? 1.06 : 1);
let ICON = null; // {w, data: JPEG bytes as a binary string}
function loadIcon(){
  const img = new Image();
  img.onload = () => { try { const w = 120, c = document.createElement("canvas"); c.width = c.height = w; const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, w); x.drawImage(img, 0, 0, w, w);
    ICON = {w, data: atob(c.toDataURL("image/jpeg", .92).split(",")[1])}; } catch(e){} };
  img.src = "stmt-icon.png";
}
const C = {ink: [0.11,0.13,0.17], mute: [0.42,0.45,0.5], line: [0.86,0.88,0.91], soft: [0.96,0.97,0.98], navy: [0.07,0.2,0.38],
  blue: [0.15,0.42,0.78], green: [0.13,0.6,0.35], amber: [0.9,0.58,0.1], red: [0.82,0.2,0.2], white: [1,1,1], tint: [0.92,0.95,0.99]};
function PDF(){
  const W = 595, Ht = 842, pages = []; let ops = null;
  const n = v => Math.round(v * 100) / 100, rgb = c => c.map(n).join(" ");
  const api = {W, H: Ht,
    page(){ ops = []; pages.push(ops); },
    fill(x, y, w, h, c){ ops.push(`${rgb(c)} rg ${n(x)} ${n(Ht - y - h)} ${n(w)} ${n(h)} re f`); },
    rect(x, y, w, h, c = C.line, lw = .6){ ops.push(`${rgb(c)} RG ${lw} w ${n(x)} ${n(Ht - y - h)} ${n(w)} ${n(h)} re S`); },
    line(x1, y1, x2, y2, c = C.line, lw = .6){ ops.push(`${rgb(c)} RG ${lw} w ${n(x1)} ${n(Ht - y1)} m ${n(x2)} ${n(Ht - y2)} l S`); },
    // Text with its baseline at y. o: {b: bold, c: colour, al: "l" | "c" | "r", w: box width (shrinks to fit)}
    text(s, x, y, sz = 9, o = {}){
      s = ascii(s); if (!s) return;
      let z = sz; if (o.w) while (z > 5 && tw(s, z, o.b) > o.w) z -= .5;
      const t = tw(s, z, o.b), tx = o.al === "r" ? x - t : o.al === "c" ? x - t / 2 : x;
      ops.push(`${rgb(o.c || C.ink)} rg BT /${o.b ? "F2" : "F1"} ${z} Tf ${n(tx)} ${n(Ht - y)} Td (${s.replace(/[\\()]/g, "\\$&")}) Tj ET`);
    },
    // Wrapped text; returns the y below it.
    para(s, x, y, w, sz = 9, o = {}){
      const words = ascii(s).split(" "); let line = "";
      for (const wd of words){ const t = line ? line + " " + wd : wd;
        if (tw(t, sz, o.b) > w && line){ api.text(line, x, y, sz, o); y += sz * 1.4; line = wd; } else line = t; }
      if (line){ api.text(line, x, y, sz, o); y += sz * 1.4; }
      return y;
    },
    // The CrewVault icon (a JPEG made when the app starts), in a rounded square
    icon(x, y, w){
      if (!ICON) return; const r = w * .22, k = r * .45, X0 = n(x), Y0 = n(Ht - y - w), X1 = n(x + w), Y1 = n(Ht - y);
      ops.push(`q ${n(X0 + r)} ${Y0} m ${n(X1 - r)} ${Y0} l ${n(X1 - k)} ${Y0} ${X1} ${n(Y0 + k)} ${X1} ${n(Y0 + r)} c ${X1} ${n(Y1 - r)} l ${X1} ${n(Y1 - k)} ${n(X1 - k)} ${Y1} ${n(X1 - r)} ${Y1} c ` +
        `${n(X0 + r)} ${Y1} l ${n(X0 + k)} ${Y1} ${X0} ${n(Y1 - k)} ${X0} ${n(Y1 - r)} c ${X0} ${n(Y0 + r)} l ${X0} ${n(Y0 + k)} ${n(X0 + k)} ${Y0} ${n(X0 + r)} ${Y0} c W n ` +
        `${n(w)} 0 0 ${n(w)} ${X0} ${Y0} cm /Im1 Do Q`);
    },
    count: () => pages.length,
    bytes(){
      const obj = [], kids = [];
      obj.push("<< /Type /Catalog /Pages 2 0 R >>", null,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const im = ICON ? (obj.push(`<< /Type /XObject /Subtype /Image /Width ${ICON.w} /Height ${ICON.w} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${ICON.data.length} >>\nstream\n${ICON.data}\nendstream`), ` /XObject << /Im1 ${obj.length} 0 R >>`) : "";
      for (const p of pages){
        const c = p.join("\n"); obj.push(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
        obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${Ht}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${im} >> /Contents ${obj.length} 0 R >>`);
        kids.push(`${obj.length} 0 R`);
      }
      obj[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
      let out = "%PDF-1.4\n"; const xref = [];
      obj.forEach((o, i) => { xref.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const x = out.length;
      out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + xref.map(v => String(v).padStart(10, "0") + " 00000 n \n").join("");
      out += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
      const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255;
      return b;
    }};
  return api;
}

// ---- Working out the month ----
const isDuty = e => (e.kind === "flight" || e.kind === "ground") && e.start;
const endOf = e => e.arr ? new Date(e.arr) : new Date(+e.start + (e.mins || 0) * 6e4);
const counts = e => e.kind === "flight" && !/^DH/i.test(e.role || "") && (e.mins || 0) > 0; // flight time for FDTL
// Duties: sectors and simulator sessions less than 5 hours apart are one duty. Report is the roster's report time,
// or 60 minutes before the first departure; release is 30 minutes after the last arrival.
function duties(all){
  const a = all.filter(isDuty).sort((x, y) => x.start - y.start), out = [];
  for (const e of a){
    const last = out[out.length - 1];
    if (last && e.start - last.lastEnd < 5 * H){ last.items.push(e); last.lastEnd = Math.max(last.lastEnd, +endOf(e)); continue; }
    out.push({items: [e], lastEnd: +endOf(e)});
  }
  for (const d of out){
    const f = d.items[0];
    d.start = f.rep && f.start - f.rep >= 0 && f.start - f.rep < 5 * H ? new Date(f.rep) : new Date(+f.start - (f.kind === "flight" ? 60 : 30) * 6e4);
    d.end = new Date(d.lastEnd + 30 * 6e4);
    d.len = (d.end - d.start) / 6e4;
    d.sectors = d.items.filter(e => e.kind === "flight").length;
    d.sim = d.items.some(e => e.kind === "ground");
    const fl = d.items.filter(e => e.kind === "flight");
    d.label = fl.length ? fl.map(e => e.route).reduce((s, r) => { const [a, b] = String(r).split("–"); return s ? s + "–" + (b || "") : a + "–" + (b || ""); }, "")
      : String(d.items[0].name || "Duty").replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ");
  }
  return out;
}
// Minutes of a rest between 22:00 and 07:00 on each night; a "local night" has 8 hours or more of it.
function localNights(a, b){
  let n = 0; const d = new Date(a); d.setHours(22, 0, 0, 0); d.setDate(d.getDate() - 1);
  for (; d < b; d.setDate(d.getDate() + 1)){
    const s = Math.max(+a, +d), e = Math.min(+b, +d + 9 * H);
    if (e - s >= 8 * H) n++;
  }
  return n;
}
// CrewVault's own fatigue guide (not a regulatory measure): points for each duty, 0 to 10.
function fatigue(d, restBefore){
  const r = [], rh = d.start.getHours() + d.start.getMinutes() / 60;
  let p = 0;
  if (rh < 6 && rh >= 2){ p += rh < 5 ? 3 : 2; r.push("early"); }
  const w0 = new Date(d.start); w0.setHours(2, 0, 0, 0); const w1 = new Date(+w0 + 4 * H), w2 = new Date(+w0 + 24 * H), w3 = new Date(+w2 + 4 * H);
  const ov = (x, y) => Math.max(0, Math.min(+d.end, +y) - Math.max(+d.start, +x));
  if (ov(w0, w1) + ov(w2, w3) >= 30 * 6e4){ p += 2; r.push("wocl"); }
  const eh = d.end.getHours();
  if (d.end.getDate() !== d.start.getDate() || eh >= 23){ p += 1; r.push("late"); }
  if (d.len > 600){ p += 2; r.push("long"); } else if (d.len > 480){ p += 1; r.push("long"); }
  if (d.sectors >= 6){ p += 2; r.push("sectors"); } else if (d.sectors >= 4){ p += 1; r.push("sectors"); }
  if (restBefore != null){ if (restBefore.short){ p += 3; r.push("rest"); } else if (restBefore.mins < 12 * 60){ p += 1; r.push("rest"); } }
  return {p: Math.min(10, p), r};
}

function work(Y, M){
  const R = window.__roster.monthData(Y, M), {all, items, s} = R;
  const m0 = new Date(Y, M, 1), m1 = new Date(Y, M + 1, 1), now = new Date();
  const inM = d => d >= m0 && d < m1;
  const D = duties(all);
  // Rest after each duty: at least as long as the duty before it, and at least 10 hours.
  const rests = [];
  for (let i = 1; i < D.length; i++){
    const a = D[i - 1], b = D[i], mins = (b.start - a.end) / 6e4, need = Math.max(600, a.len);
    const r = {from: a.end, to: b.start, mins, need, short: mins < need, after: a, before: b, nights: localNights(a.end, b.start)};
    b.restBefore = r; rests.push(r);
  }
  const mD = D.filter(d => inM(d.start));
  for (const d of mD) d.fat = fatigue(d, d.restBefore);
  const mR = rests.filter(r => inM(r.to) || inM(r.from));
  // Weekly rest: in each week of the month, a rest of 48 hours or more that includes two local nights.
  const weeks = [];
  const last = new Date(Y, M + 1, 0).getDate();
  for (let a = 1; a <= last; a += 7){
    const a0 = Math.max(1, Math.min(a, last - 6)); // the last week is the month's last 7 days
    const ws = new Date(Y, M, a0), we = new Date(Y, M, a0 + 7);
    const cand = rests.filter(r => r.to > ws && r.from < we);
    // The roster before the first or after the last saved duty is open: count it only when the week has no duty at all.
    const noDuty = !D.some(d => d.end > ws && d.start < we);
    const best = cand.reduce((b, r) => !b || r.mins > b.mins ? r : b, null);
    const ok = cand.find(r => r.mins >= 48 * 60 && r.nights >= 2);
    weeks.push({ws, we: new Date(+we - 1), best, ok: ok || null, met: !!ok || noDuty, noDuty, future: ws > now});
  }
  // FDTL: flight time in the last 7, 14, 28, 90 and 365 days at the month end (or today), and the highest 7 and 28 days in the month.
  const fl = all.filter(counts);
  const at = m1 > now && m0 <= now ? now : new Date(+m1 - 1);
  const sumTo = (end, days) => { const st = new Date(end); st.setHours(0, 0, 0, 0); st.setDate(st.getDate() - (days - 1));
    return fl.filter(e => e.start >= st && e.start <= end).reduce((a, e) => a + e.mins, 0); };
  const LIM = (window.__fdtl && window.__fdtl.LIMITS) || [[7,35],[14,65],[28,100],[90,300],[365,1000]];
  const fdtl = LIM.map(([d, h]) => ({d, h, used: sumTo(at, d)}));
  const peak = days => { let best = {used: 0, at: null};
    for (let i = 1; i <= new Date(Y, M + 1, 0).getDate(); i++){ const e = new Date(Y, M, i, 23, 59); const u = sumTo(e, days); if (u > best.used) best = {used: u, at: e}; }
    return best; };
  const first = all.length ? new Date(Math.min(...all.map(e => +(e.start || e.date)))) : null;
  // The month's items
  const flights = items.filter(e => e.kind === "flight").sort((a, b) => (a.start || a.date) - (b.start || b.date));
  const sims = items.filter(e => e.kind === "ground").sort((a, b) => (a.start || a.date) - (b.start || b.date));
  const stays = items.filter(e => e.kind === "stay").sort((a, b) => a.date - b.date);
  const dutyDays = new Set(mD.map(d => d.start.getDate())).size, nDays = new Date(Y, M + 1, 0).getDate();
  const airports = new Set(); for (const e of flights) for (const c of String(e.route || "").split("–")) if (c) airports.add(c);
  return {Y, M, s, trg: R.trg, all, items, allD: D, D: mD, rests: mR, weeks, fdtl, at, p7: peak(7), p28: peak(28), first, flights, sims, stays, dutyDays, nDays, airports, now};
}

function pay(w){
  if (window.__contract && window.__contract.on()) return {contract: true};
  const A = window.__app; if (!A || !A.calcFor) return null;
  const k = A.rank(), sub = A.sub(), s = w.s, RK = window.Engine.RANKS[k]; if (!RK) return null;
  const v = Object.assign({}, A.vals()[k], {bh: hm(s.block), sod: hm(s.sod), trh: hm(w.trg ? s.trg : 0), lay: String(s.lay), intl: String(s.intl)});
  const {r} = A.calcFor(k, v, sub);
  return {r, RK, k, sub, rank: RK.name + (RK.trainer ? (sub === "trainer" ? " - Trainer" : " - Line Captain") : "")};
}

// ---- Stage 2: next month, the year, tax, airports, records, home and away, leave, training, documents, recency ----
const CITY = {DEL:"Delhi",BOM:"Mumbai",BLR:"Bengaluru",MAA:"Chennai",CCU:"Kolkata",HYD:"Hyderabad",COK:"Kochi",TRV:"Thiruvananthapuram",CCJ:"Kozhikode",
  CNN:"Kannur",TRZ:"Tiruchirappalli",AMD:"Ahmedabad",JAI:"Jaipur",LKO:"Lucknow",GOI:"Goa",GOX:"Goa (Mopa)",PNQ:"Pune",IXJ:"Jammu",SXR:"Srinagar",IXL:"Leh",
  IXR:"Ranchi",PAT:"Patna",VNS:"Varanasi",GAU:"Guwahati",IXB:"Bagdogra",DIB:"Dibrugarh",IMF:"Imphal",IXA:"Agartala",BBI:"Bhubaneswar",RPR:"Raipur",
  NAG:"Nagpur",IDR:"Indore",BHO:"Bhopal",IXC:"Chandigarh",ATQ:"Amritsar",DED:"Dehradun",SXV:"Salem",IXM:"Madurai",CJB:"Coimbatore",IXE:"Mangaluru",
  VTZ:"Visakhapatnam",VGA:"Vijayawada",TIR:"Tirupati",STV:"Surat",BDQ:"Vadodara",RAJ:"Rajkot",UDR:"Udaipur",JDH:"Jodhpur",GWL:"Gwalior",AGR:"Agra",
  IXZ:"Port Blair",HBX:"Hubballi",IXG:"Belagavi",GAY:"Gaya",DBR:"Darbhanga",HDO:"Hindon",NMI:"Navi Mumbai",PGH:"Pantnagar",KNU:"Kanpur",AYJ:"Ayodhya",
  DXB:"Dubai",SHJ:"Sharjah",AUH:"Abu Dhabi",RKT:"Ras Al Khaimah",AAN:"Al Ain",MCT:"Muscat",DOH:"Doha",BAH:"Bahrain",KWI:"Kuwait",RUH:"Riyadh",
  JED:"Jeddah",DMM:"Dammam",SIN:"Singapore",KUL:"Kuala Lumpur",BKK:"Bangkok",DAC:"Dhaka",KTM:"Kathmandu",CMB:"Colombo",MLE:"Male",SLL:"Salalah"};
const city = c => CITY[c] ? `${c} ${CITY[c]}` : c;
const LEAVE = e => e.kind === "off" && /^Leave/i.test(e.name || "");
const SBY = e => e.kind === "off" && /^Standby/i.test(e.name || "") || /\b(SBY|HSBY|ASBY|STBY|RESERVE|STANDBY)\b/i.test(e.name || "");
const OFFD = e => e.kind === "off" && !LEAVE(e) && !SBY(e);
const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const stFrom = e => new Date(e.start || e.date);
// Income tax for a year's salary (FY 2025-26 rates), with 4% cess and surcharge. A guide only.
function taxNew(inc){
  const t = Math.max(0, inc - 75000); if (t <= 1200000) return 0;
  const S = [[400000,0],[800000,.05],[1200000,.1],[1600000,.15],[2000000,.2],[2400000,.25],[Infinity,.3]];
  let tax = 0, lo = 0; for (const [hi, r] of S){ if (t > lo) tax += (Math.min(t, hi) - lo) * r; lo = hi; }
  const sc = t > 20000000 ? .25 : t > 10000000 ? .15 : t > 5000000 ? .1 : 0;
  return Math.round(tax * (1 + sc) * 1.04);
}
function taxOld(inc, ded){
  const t = Math.max(0, inc - 50000 - ded); if (t <= 500000) return 0;
  const S = [[250000,0],[500000,.05],[1000000,.2],[Infinity,.3]];
  let tax = 0, lo = 0; for (const [hi, r] of S){ if (t > lo) tax += (Math.min(t, hi) - lo) * r; lo = hi; }
  const sc = t > 50000000 ? .37 : t > 20000000 ? .25 : t > 10000000 ? .15 : t > 5000000 ? .1 : 0;
  return Math.round(tax * (1 + sc) * 1.04);
}
function extra(w){
  const {Y, M} = w, R = window.__roster, base = (get("cv-base") || "").toUpperCase() ||
    (w.flights[0] ? String(w.flights[0].route).split("–")[0] : "");
  const X = {base};
  // Months: roster totals and estimated gross for any month that has a saved roster
  const monthOf = (y, m) => { const d = R.monthData(y, m); const has = d.items.some(e => e.kind === "flight" || e.kind === "ground");
    const P$ = has ? pay({s: d.s, trg: d.trg}) : null; return {y, m, has, d, s: d.s, gross: P$ && P$.r ? P$.r.gross : null, P$}; };
  // Next month, as saved now
  const nm = new Date(Y, M + 1, 1), N = monthOf(nm.getFullYear(), nm.getMonth());
  if (N.has){
    const nD = duties(N.d.all).filter(d => d.start >= nm && d.start < new Date(Y, M + 2, 1));
    N.duties = nD; N.flights = N.d.items.filter(e => e.kind === "flight"); N.sims = N.d.items.filter(e => e.kind === "ground");
    N.off = N.d.items.filter(OFFD).length; N.leave = N.d.items.filter(LEAVE).length; N.stays = N.d.items.filter(e => e.kind === "stay");
  }
  X.next = N;
  // Year to date (January to this month) and the financial year (April to March)
  const ytd = []; for (let m = 0; m <= M; m++) ytd.push(m === M ? {y: Y, m, has: true, s: w.s, gross: (pay(w) || {}).r ? pay(w).r.gross : null} : monthOf(Y, m));
  const sum = (a, f) => a.reduce((t, x) => t + (x.has ? f(x) || 0 : 0), 0);
  X.ytd = {months: ytd.filter(x => x.has).length, block: sum(ytd, x => x.s.block), sim: sum(ytd, x => x.s.sim), sectors: sum(ytd, x => x.s.flights),
    lay: sum(ytd, x => x.s.lay), intl: sum(ytd, x => x.s.intl), gross: sum(ytd, x => x.gross)};
  const fy = M >= 3 ? Y : Y - 1, fyM = []; for (let i = 0; i < 12; i++){ const d = new Date(fy, 3 + i, 1);
    fyM.push(d.getFullYear() === Y && d.getMonth() === M ? ytd[M] : d <= new Date(Y, M + 1, 1) || (d.getFullYear() === nm.getFullYear() && d.getMonth() === nm.getMonth()) ? monthOf(d.getFullYear(), d.getMonth()) : {y: d.getFullYear(), m: d.getMonth(), has: false}); }
  const known = fyM.filter(x => x.has && x.gross != null), avg = known.length ? known.reduce((t, x) => t + x.gross, 0) / known.length : 0;
  const soFar = fyM.filter(x => x.has && x.gross != null && new Date(x.y, x.m, 1) <= new Date(Y, M, 1));
  const A = window.__app, rate = A && A.vals && A.rank ? +(A.vals()[A.rank()] || {}).tax || 0 : 0;
  X.fy = {fy, known: known.length, avg, income: known.reduce((t, x) => t + x.gross, 0) + avg * (12 - known.length),
    soFar: soFar.reduce((t, x) => t + x.gross, 0), tdsSoFar: soFar.reduce((t, x) => t + x.gross, 0) * rate / 100, rate, months: fyM};
  X.fy.newT = taxNew(X.fy.income); X.fy.oldT = taxOld(X.fy.income, 150000);
  X.fy.left = Math.max(0, Math.min(X.fy.newT, X.fy.oldT) - X.fy.tdsSoFar);
  // Airports this month, first visits and the last visit before
  const before = w.all.filter(e => e.kind === "flight" && stFrom(e) < new Date(Y, M, 1));
  const lastAt = {}; for (const e of before){ const t = String(e.route).split("–")[1]; if (t && (!lastAt[t] || stFrom(e) > lastAt[t])) lastAt[t] = stFrom(e); }
  const land = {}; for (const e of w.flights) if (!/^DH/i.test(e.role || "")){ const t = String(e.route).split("–")[1]; if (t) land[t] = (land[t] || 0) + 1; }
  X.aps = [...w.airports].map(c => ({c, n: land[c] || 0, last: lastAt[c] || null, first: !lastAt[c] && c !== base && before.length > 0})).sort((a, b) => b.n - a.n || a.c.localeCompare(b.c));
  // Distance flown
  const AP = window.__cvWx && window.__cvWx.AP, Rr = Math.PI / 180;
  const nm2 = (a, b) => { const p = Math.sin((b.lat - a.lat) * Rr / 2) ** 2 + Math.cos(a.lat * Rr) * Math.cos(b.lat * Rr) * Math.sin((b.lon - a.lon) * Rr / 2) ** 2; return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(p))); };
  X.nm = AP ? Math.round(w.flights.filter(e => !/^DH/i.test(e.role || "")).reduce((t, e) => { const [f, to] = String(e.route).split("–"); return t + (AP[f] && AP[to] ? nm2(AP[f], AP[to]) : 0); }, 0)) : 0;
  // Night flying and night landings (sun more than 6 degrees below the horizon)
  const NL = window.CVLog && window.CVLog.nightMins;
  const op = w.flights.filter(e => !/^DH/i.test(e.role || "") && e.start && e.mins);
  X.night = NL ? op.reduce((t, e) => { const [f, to] = String(e.route).split("–"); return t + NL(f, to, +new Date(e.start), e.mins); }, 0) : null;
  const nightLand = e => { const [f, to] = String(e.route).split("–"); return NL && NL(to, to, +new Date(e.start) + (e.mins - 1) * 6e4, 1) > 0; };
  X.nightLand = NL ? op.filter(nightLand).length : null;
  // Records
  const fl = op.slice().sort((a, b) => a.mins - b.mins);
  X.rec = {longS: fl[fl.length - 1], shortS: fl[0],
    // Earliest report: the day counted from 02:00. Latest landing: the day counted from 06:00, so 01:30 is later than 23:00.
    early: w.D.reduce((b, d) => { const k = (d.start.getHours() * 60 + d.start.getMinutes() + 1320) % 1440; return !b || k < b.k ? Object.assign(d, {k}) : b; }, null),
    late: op.reduce((b, e) => { const a = new Date(+new Date(e.start) + e.mins * 6e4), k = (a.getHours() * 60 + a.getMinutes() + 1080) % 1440; return !b || k > b.k ? {e, a, k} : b; }, null),
    longD: w.D.reduce((b, d) => !b || d.len > b.len ? d : b, null)};
  let bw = null; for (let i = 1; i <= w.nDays; i++){ const a = new Date(Y, M, i), b = new Date(Y, M, i + 7);
    const m = w.allD.filter(d => d.start >= a && d.start < b).reduce((t, d) => t + d.items.reduce((u, e) => u + (/^DH/i.test(e.role || "") ? 0 : e.mins || 0), 0), 0);
    if (!bw || m > bw.m) bw = {a, b: new Date(+b - 1), m}; if (i + 6 >= w.nDays) break; }
  X.rec.busy = bw;
  // Standby, FDP extras
  const sb = w.items.filter(SBY);
  X.sby = {n: sb.length, mins: sb.reduce((t, e) => t + (e.mins || 0), 0), called: sb.filter(e => w.allD.some(d => e.start && d.start - new Date(e.start) >= 0 && d.start - new Date(e.start) < 12 * H)).length};
  X.split = w.D.filter(d => d.items.some((e, i) => i && new Date(e.start) - endOf(d.items[i - 1]) >= 3 * H)).length;
  X.lateEnd = w.D.filter(d => d.fat.r.includes("late")).length;
  X.over10 = w.D.filter(d => d.len > 600).length;
  // Home and away, leave
  const dutyDay = new Set(w.D.map(d => dayKey(d.start))), awayN = w.stays.reduce((t, e) => t + (e.inMonth || 0), 0);
  const leaveD = w.items.filter(LEAVE), offD = w.items.filter(OFFD);
  let wkOff = 0, wk = 0; for (let i = 1; i <= w.nDays; i++){ const d = new Date(Y, M, i); if (d.getDay() === 6 && i < w.nDays){ wk++; if (!dutyDay.has(dayKey(d)) && !dutyDay.has(dayKey(new Date(Y, M, i + 1)))) wkOff++; } }
  const nightD = w.D.filter(d => d.fat.r.includes("wocl")).length;
  X.home = {away: Math.round(awayN), home: w.nDays - Math.round(Math.min(w.nDays, w.stays.filter(e => !e.intl).reduce((t, e) => t + (e.inMonth || 0), 0) + w.stays.filter(e => e.intl).reduce((t, e) => t + Math.round(e.inMonth || 0), 0))),
    off: offD.length, leave: leaveD.length, wkOff, wk, nightD};
  const yLeave = []; for (let m = 0; m <= M; m++){ const d = m === M ? {items: w.items} : R.monthData(Y, m); for (const e of d.items) if (LEAVE(e)) yLeave.push(e); }
  const lt = {}; for (const e of yLeave){ const k = (/\(([^)]+)\)/.exec(e.name) || [, "Leave"])[1].toUpperCase(); lt[k] = (lt[k] || 0) + 1; }
  X.leave = {month: leaveD.length, year: yLeave.length, types: lt};
  // Training record: simulator sessions and training flights this month, checks from Documents
  X.trn = {sims: w.sims.length, simMins: w.sims.reduce((t, e) => t + (e.mins || 0), 0), simInstr: w.sims.filter(e => e.instr).length,
    lineInstr: w.flights.filter(e => e.instr).length, lineTrn: w.flights.filter(e => !e.instr && (e.trn || (e.codes && e.codes.length))).length};
  // Documents (names and dates only)
  const Dc = window.__docs; X.docs = Dc ? Dc.load().filter(o => o.expires).map(o => ({o, st: Dc.status(o)})).sort((a, b) => (a.st.days ?? 1e9) - (b.st.days ?? 1e9)) : [];
  // Recency: sectors operated (take-offs and landings) in the 90 days to the month end
  const e90 = w.at, s90 = new Date(+e90 - 90 * 864e5);
  const op90 = w.all.filter(e => e.kind === "flight" && !/^DH/i.test(e.role || "") && e.start && new Date(e.start) >= s90 && new Date(e.start) <= e90);
  const sim365 = w.all.filter(e => e.kind === "ground" && e.start && new Date(e.start) >= new Date(+e90 - 365 * 864e5) && new Date(e.start) <= e90);
  X.rcy = {sec: op90.length, night: NL ? op90.filter(nightLand).length : null, sim: sim365.length, last: op90.length ? stFrom(op90[op90.length - 1]) : null};
  // Calendar labels
  X.cal = {};
  for (let i = 1; i <= w.nDays; i++){
    const d0 = new Date(Y, M, i), d1 = new Date(Y, M, i + 1), on = e => { const t = stFrom(e); return t >= d0 && t < d1; };
    const f = w.flights.filter(on), g = w.sims.filter(on), o = w.items.filter(e => e.kind === "off" && new Date(e.date).getDate() === i && new Date(e.date).getMonth() === M);
    const stay = w.stays.find(e => { const a = new Date(e.start || e.date), b = e.dep ? new Date(e.dep) : new Date(+a + e.mins * 6e4); return a < d1 && b > d0; });
    let t = "", k = "";
    if (f.length){ const out = [...new Set(f.flatMap(e => String(e.route).split("–")).filter(c => c && c !== base))]; t = out.slice(0, 2).join(" ") || "FLT"; k = "f"; }
    else if (g.length){ t = "SIM"; k = "s"; }
    else if (stay){ t = stay.stn; k = "a"; }
    else if (o.some(LEAVE)){ t = "LEAVE"; k = "l"; }
    else if (o.some(SBY)){ t = "SBY"; k = "b"; }
    else if (o.length){ t = "OFF"; k = "o"; }
    X.cal[i] = {t, k};
  }
  return X;
}

// ---- Drawing ----
function build(w, mode){
  const P = PDF(), L = 40, R = 555, CW = R - L, fam = mode === "family", X = extra(w);
  const P$ = fam ? null : pay(w), name = get("cv-name") || "", base = X.base;
  const title = `${MON[w.M]} ${w.Y}`;
  let y = 0;
  const foot = () => {
    P.line(L, 806, R, 806);
    P.text(fam ? "Made with CrewVault from a saved roster. Times are local time and duties can change on the day." : "Made on this phone by CrewVault from your saved roster. A guide only: your payslip and your operator's FDTL records are what count.", L, 820, 7, {c: C.mute, w: CW - 60});
    P.text(`Page ${P.count()}`, R, 820, 7.5, {c: C.mute, al: "r"});
  };
  const head = sub => {
    P.page();
    P.fill(0, 0, P.W, 64, C.navy);
    const ix = ICON ? L + 48 : L; P.icon(L, 12, 40);
    P.text("CrewVault", ix, 30, 15, {b: 1, c: C.white});
    P.text(fam ? "For family" : "Monthly statement", ix, 48, 9.5, {c: [0.78,0.85,0.95]});
    P.text(title, R, 30, 15, {b: 1, c: C.white, al: "r"});
    P.text((fam ? [name, base && "home base " + base] : [name, P$ && P$.rank, base]).filter(Boolean).join("  -  "), R, 48, 9, {c: [0.78,0.85,0.95], al: "r", w: 300});
    y = 92; if (sub){ P.text(sub, L, y, 13, {b: 1}); y += 16; }
  };
  const room = (need, sub) => { if (y + need > 790){ foot(); head(sub); } };
  const h2 = (t, note) => { room(60); y += 10; P.text(t, L, y, 11.5, {b: 1, c: C.navy}); if (note) P.text(note, R, y, 8, {c: C.mute, al: "r"}); y += 6; P.line(L, y, R, y, C.navy, 1); y += 14; };
  // Table: cols = [[label, width, align]], rows = arrays of cells; a row may carry {bold, colour, shade}
  const table = (cols, rows, o = {}) => {
    const rh = o.rh || 15, draw = () => { P.fill(L, y - 10, CW, rh, C.soft); let x = L;
      for (const [t, wd, al] of cols){ P.text(t, al === "r" ? x + wd - 4 : al === "c" ? x + wd / 2 : x + 4, y, 7.5, {b: 1, c: C.mute, al, w: wd - 6}); x += wd; } y += rh; };
    draw();
    rows.forEach((row, i) => {
      if (y + rh > 790){ foot(); head(o.cont); draw(); }
      const meta = row.meta || {}; if (meta.shade) P.fill(L, y - 10, CW, rh, meta.shade);
      let x = L;
      cols.forEach(([, wd, al], j) => { const c = row[j]; P.text(c, al === "r" ? x + wd - 4 : al === "c" ? x + wd / 2 : x + 4, y, 8.5, {al, w: wd - 6, b: meta.bold, c: (meta.cc && meta.cc[j]) || meta.c}); x += wd; });
      if (i < rows.length - 1) P.line(L, y + rh - 11, R, y + rh - 11, C.line, .4);
      y += rh;
    });
    y += 6;
  };
  const tiles = arr => { // [[label, value, sub, colour]]
    const n = arr.length, g = 8, tw0 = (CW - g * (n - 1)) / n;
    arr.forEach(([l, v, sb, c], i) => { const x = L + i * (tw0 + g);
      P.fill(x, y, tw0, 54, C.tint); P.fill(x, y, 3, 54, c || C.blue);
      P.text(l, x + 10, y + 15, 7.5, {c: C.mute, w: tw0 - 14}); P.text(v, x + 10, y + 34, 15, {b: 1, w: tw0 - 14}); if (sb) P.text(sb, x + 10, y + 47, 7, {c: C.mute, w: tw0 - 14}); });
    y += 66;
  };
  const kv = (rows, cols = 2) => { // label / value pairs in columns
    const cw = CW / cols; let i = 0;
    for (const [l, v, c] of rows){ const x = L + (i % cols) * cw;
      if (i % cols === 0){ room(18); if (i) y += 0; }
      P.text(l, x + 4, y, 8.5, {c: C.mute, w: cw * .55}); P.text(v, x + cw - 8, y, 9, {b: 1, al: "r", c, w: cw * .45});
      if (i % cols === cols - 1 || i === rows.length - 1){ P.line(L, y + 5, R, y + 5, C.line, .4); y += 17; } i++; }
    y += 4;
  };
  const CALC = {f: C.tint, s: [0.94,0.91,0.99], a: [0.88,0.93,1], l: [1,0.95,0.85], b: C.soft, o: [0.91,0.97,0.93]};
  const calendar = () => {
    room(250); h2("Month at a glance");
    const cw = CW / 7, ch = 34, first = (new Date(w.Y, w.M, 1).getDay() + 6) % 7;
    ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach((d, i) => P.text(d, L + i * cw + cw / 2, y, 7.5, {c: C.mute, al: "c", b: 1})); y += 6;
    const rows = Math.ceil((first + w.nDays) / 7);
    for (let i = 1; i <= w.nDays; i++){
      const k = first + i - 1, x = L + (k % 7) * cw, yy = y + Math.floor(k / 7) * ch, c = X.cal[i];
      P.fill(x + 1, yy + 1, cw - 2, ch - 2, c.k ? CALC[c.k] : [0.99,0.99,0.99]);
      P.text(String(i), x + 5, yy + 11, 7, {c: C.mute});
      if (c.t) P.text(c.t, x + cw / 2, yy + 25, 8.5, {b: 1, al: "c", w: cw - 6, c: c.k === "l" ? [0.6,0.38,0.05] : c.k === "o" ? C.green : c.k === "s" ? [0.4,0.25,0.65] : C.navy});
    }
    y += rows * ch + 8;
    P.text(`Flights show the airports away from ${base || "base"}. SIM simulator, LEAVE leave, SBY standby, OFF day off; a station alone is a layover day.`, L, y, 7.5, {c: C.mute, w: CW}); y += 10;
  };
  const tm = d => clock(d), back = d => clock(new Date(+d + 45 * 6e4));
  if (fam){
    head();
    const flyD = new Set(w.D.filter(d => d.sectors).map(d => dayKey(d.start))).size, simD = new Set(w.D.filter(d => d.sim && !d.sectors).map(d => dayKey(d.start))).size;
    P.text(`${name || "Your pilot"}'s month`, L, y, 13, {b: 1}); y += 14;
    tiles([["Flying days", String(flyD), "", C.blue], ["Simulator days", String(simD), "", [0.4,0.25,0.65]], ["Days off", String(X.home.off), "", C.green], ["Leave", String(X.home.leave), "days", C.amber], ["Nights away", String(X.home.away), "", C.navy]]);
    h2("Away from home");
    const awayRows = w.stays.map(st => { const a = new Date(st.start || st.date), dp = st.dep ? new Date(st.dep) : null;
      const home = w.all.filter(e => e.kind === "flight" && dp && new Date(e.start) >= dp && String(e.route).split("–")[1] === base).sort((x, z) => new Date(x.start) - new Date(z.start))[0];
      const ha = home ? endOf(home) : null, out = w.D.find(d => d.items.some(e => e.kind === "flight" && Math.abs(endOf(e) - a) < 6e4));
      return [out ? `${ddd(out.start)}, reports ${tm(out.start)}` : ddd(a), (CITY[st.stn] || st.stn) + (st.intl ? " (abroad)" : ""), ha ? `${ddd(ha)}, about ${back(ha)}` : "-"]; });
    if (awayRows.length) table([["Leaves", 170, "l"], ["Where", 160, "l"], ["Back home", CW - 330, "l"]], awayRows, {rh: 17});
    else { P.text("No nights away this month.", L, y, 9, {c: C.mute}); y += 14; }
    h2("Early starts and late nights");
    const endsHome = d => { const fl = d.items.filter(e => e.kind === "flight"); return !fl.length || String(fl[fl.length - 1].route).split("–")[1] === base; };
    const fromSt = d => { const f0 = d.items.find(e => e.kind === "flight"), st = f0 ? String(f0.route).split("–")[0] : base; return st && st !== base ? ` (from ${CITY[st] || st})` : ""; };
    const el = w.D.filter(d => d.fat.r.includes("early") || (d.fat.r.includes("late") && endsHome(d))).map(d => [ddd(d.start),
      [d.fat.r.includes("early") ? `Early start: reports at ${tm(d.start)}${fromSt(d)}` : "", d.fat.r.includes("late") && endsHome(d) ? `Late finish: home about ${back(d.end)}` : ""].filter(Boolean).join(". "),
      d.sectors ? "Flying" : "Simulator"]);
    if (el.length) table([["Date", 110, "l"], ["What", 300, "l"], ["", CW - 410, "l"]], el, {rh: 17});
    else { P.text("No early starts or late nights this month.", L, y, 9, {c: C.mute}); y += 14; }
    calendar();
    const N = X.next;
    if (N.has){ h2(`Coming up in ${MON[N.m]}`, "as saved today; it may change");
      const f0 = N.duties[0], aw = N.stays.map(e => `${CITY[e.stn] || e.stn} (${dd(new Date(e.start || e.date))})`);
      y = P.para([f0 ? `First duty ${ddd(f0.start)}, reports at ${tm(f0.start)}.` : "", aw.length ? `Away overnight: ${aw.join(", ")}.` : "No nights away so far.", `${N.off} ${N.off === 1 ? "day" : "days"} off${N.leave ? ` and ${N.leave} ${N.leave === 1 ? "day" : "days"} of leave` : ""}.`].filter(Boolean).join(" "), L, y, CW, 9.5); }
    foot();
    return P.bytes();
  }

  // Page 1: summary and pay
  head();
  const sh = w.rests.filter(r => r.short), wk = w.weeks.filter(x => !x.future && !x.met);
  const fs = w.D.length ? Math.round(w.D.reduce((a, d) => a + d.fat.p, 0) / w.D.length * 10) : 0;
  const fsTxt = fs >= 50 ? "High" : fs >= 30 ? "Moderate" : "Low", fsC = fs >= 50 ? C.red : fs >= 30 ? C.amber : C.green;
  const net = P$ && P$.r ? P$.r.net : null;
  P.text("Summary", L, y, 13, {b: 1}); y += 14;
  const dhN = w.flights.filter(e => /^DH/i.test(e.role || "")).length, secTxt = `${w.flights.length - dhN} sectors${dhN ? ` + ${dhN} deadhead` : ""}`;
  tiles([["Block hours", hm(w.s.block), secTxt], ["Duty days", `${w.dutyDays} of ${w.nDays}`, `${w.nDays - w.dutyDays} days without duty`, C.navy],
    ["Layovers", String(w.s.lay), w.s.intl ? `${w.s.intl} intl days` : "nights", C.green], ["Take-home (est.)", net != null ? rs(net) : "-", P$ && P$.contract ? "see My contract" : "after tax", C.blue]]);
  tiles([["SOD hours", hm(w.s.sod), "standby / other duty", C.navy], ["Sim hours", hm(w.s.sim), `${w.sims.length} sessions`, C.navy],
    ["Short rests", String(sh.length), sh.length ? "below the minimum" : "none found", sh.length ? C.red : C.green],
    ["Fatigue guide", w.D.length ? `${fs} / 100` : "-", w.D.length ? fsTxt : "no duties", fsC]]);
  // Highlights
  const longest = w.D.reduce((b, d) => !b || d.len > b.len ? d : b, null), shortR = w.rests.reduce((b, r) => !b || r.mins < b.mins ? r : b, null);
  const f28 = w.fdtl.find(x => x.d === 28);
  const hl = [
    `${secTxt} to ${w.airports.size} airports, ${hm(w.s.fly)} flight time${w.s.sim ? ` and ${hm(w.s.sim)} in the simulator` : ""}.`,
    longest ? `Longest duty: ${hm(longest.len)} on ${ddd(longest.start)} (${longest.label}).` : "",
    shortR ? `Shortest rest: ${hm(shortR.mins)} before ${ddd(shortR.to)}${shortR.short ? `, below the ${hm(shortR.need)} needed` : ""}.` : "",
    f28 ? `FDTL at ${dd(w.at)}: ${hm(f28.used)} in the last 28 days of the 100 hour limit.` : "",
    X.docs.find(d => d.st.k !== "ok") ? (d => `${d.o.name}: ${d.st.days < 0 ? "expired" : `expires in ${d.st.days} days`} (${dd(new Date(d.o.expires))}).`)(X.docs.find(d => d.st.k !== "ok")) : "",
    `Recency: ${X.rcy.sec} sectors operated in the 90 days to ${dd(w.at)}${X.rcy.sec >= 3 ? "" : ", fewer than 3"}.`,
    wk.length ? `Weekly rest (48 hours with two local nights) not found in ${wk.length} ${wk.length === 1 ? "week" : "weeks"}.` : w.weeks.some(x => !x.future) ? "Weekly rest of 48 hours with two local nights found in every week so far." : ""
  ].filter(Boolean);
  y += 4; P.text("Highlights", L, y, 10, {b: 1}); y += 14;
  for (const t of hl){ P.fill(L + 2, y - 5, 3, 3, C.blue); y = P.para(t, L + 12, y, CW - 12, 9); y += 1; }

  h2("Pay for the month", "an estimate from the CrewVault calculator");
  if (P$ && P$.contract) y = P.para("Your airline's pay is worked out from your contract on the Calculator page (My contract). The hours below are what it uses.", L, y, CW, 9, {c: C.mute});
  else if (P$ && P$.r){
    const r = P$.r, rows = [["Fixed pay (up to 40 hours)", rs(r.fixed)], [`Flying above 40 hours (${hm(w.s.block)} block)`, rs(r.flyingAbove40)],
      [`SOD (${hm(w.s.sod)} at ${rs(r.sodRate)} an hour)`, rs(r.sodA)], [`Layovers (${w.s.lay} at ${rs(r.layRate)})`, rs(r.layA)]];
    if (r.trgA) rows.push([`Training (${hm(w.s.trg)})`, rs(r.trgA)]);
    if (r.taA) rows.push(["Trainer allowance", rs(r.taA)]);
    if (r.srA) rows.push(["Service Reward", rs(r.srA)]);
    if (r.ded) rows.push(["Less PF and gratuity", "- " + rs(r.ded)]);
    if (r.add) rows.push(["Variable pay", rs(r.add)]);
    rows.push(Object.assign(["Gross", rs(r.gross)], {meta: {bold: 1, shade: C.soft}}));
    if (r.taxA) rows.push([`Tax (${r.tax}%)`, "- " + rs(r.taxA)]);
    rows.push(Object.assign(["Take-home (estimate)", rs(r.net)], {meta: {bold: 1, shade: C.tint, c: C.navy}}));
    if (r.intlUSD) rows.push([`International days (${w.s.intl} at USD ${r.usd}), paid in US dollars`, "USD " + Math.round(r.intlUSD).toLocaleString("en-IN")]);
    table([["Item", CW - 130, "l"], ["Amount", 130, "r"]], rows, {rh: 16});
    P.text(`${P$.rank}. Uses your saved rates, deductions and tax from the Calculator; your payslip is what counts.`, L, y, 7.5, {c: C.mute, w: CW}); y += 10;
  } else P.text("Pay is not available here.", L, y, 9, {c: C.mute});
  foot();

  // Flights
  head("Flights");
  if (w.flights.length){
    const rows = w.flights.map(e => { const st = e.start ? new Date(e.start) : null, ar = e.arr ? new Date(e.arr) : null;
      const r = [ddd(st || e.date), e.name || "", e.route || "", st ? clock(st) + (ar ? "-" + clock(ar) : "") : "", hm(e.mins), /^DH/i.test(e.role || "") ? "" : hm(e.paidMins), e.roleTxt || "", [e.ac, e.reg].filter(Boolean).join(" ")];
      if (/^DH/i.test(e.role || "")) r.meta = {c: C.mute}; return r; });
    rows.push(Object.assign(["Total", `${w.flights.length} sectors`, "", "", hm(w.flights.reduce((a, e) => a + (e.mins || 0), 0)), hm(w.flights.filter(e => !/^DH/i.test(e.role || "")).reduce((a, e) => a + (e.paidMins || 0), 0)), "", ""], {meta: {bold: 1, shade: C.soft}}));
    table([["Date", 72, "l"], ["Flight", 58, "l"], ["Route", 70, "l"], ["Times", 74, "l"], ["Block", 46, "r"], ["Paid", 46, "r"], ["Role", 70, "l"], ["Aircraft", CW - 436, "l"]], rows, {cont: "Flights (continued)"});
    P.text("Times are local time on this phone. Paid is the block that counts for pay (actual or fixed, as chosen on the Roster tab). Deadhead sectors in grey are not flight time.", L, y, 7.5, {c: C.mute, w: CW}); y += 12;
  } else { P.text("No flights saved for this month.", L, y, 9, {c: C.mute}); y += 14; }
  if (w.sims.length){
    h2("Simulator and ground duties");
    table([["Date", 90, "l"], ["Duty", 220, "l"], ["Times", 100, "l"], ["Hours", CW - 410, "r"]],
      w.sims.map(e => { const st = e.start ? new Date(e.start) : null; return [ddd(st || e.date), String(e.name || "").replace(/^Ground \((.*)\)$/, "$1").replace(/_/g, " ") + (e.instr ? " (instructor)" : ""), st ? clock(st) + "-" + clock(endOf(e)) : "", hm(e.mins)]; }), {cont: "Simulator and ground duties"});
  }
  h2("Layovers and allowances");
  if (w.stays.length){
    table([["From", 80, "l"], ["Station", 70, "l"], ["Away", 70, "r"], ["Counts", 110, "r"], ["Allowance", CW - 330, "r"]],
      w.stays.map(e => [ddd(e.date), e.stn || "", hm(e.mins), e.intl ? `${e.inMonth} intl ${e.inMonth === 1 ? "day" : "days"}` : `${e.inMonth} ${e.inMonth === 1 ? "night" : "nights"}`,
        P$ && P$.r ? (e.intl ? (e.f && e.f.intl ? "USD " + Math.round(e.inMonth * P$.r.usd) : "-") : (e.f && e.f.lay ? rs(e.inMonth * P$.r.layRate) : "-")) : ""]), {cont: "Layovers (continued)"});
  } else { P.text("No layovers this month.", L, y, 9, {c: C.mute}); y += 14; }

  // FDTL, rest, weekly rest, fatigue
  room(160); h2("Flight time limits (FDTL)");
  P.text(`Flight time in the days up to ${ddd(w.at)}${w.at < w.now ? "" : " (today)"}. Deadhead sectors are not counted.`, L, y, 8.5, {c: C.mute}); y += 14;
  for (const f of w.fdtl){
    const pct = f.used / (f.h * 60), c = pct >= 1 ? C.red : pct >= .85 ? C.amber : C.green;
    P.text(`${f.d} days`, L, y + 8, 9, {b: 1}); P.fill(L + 70, y, 330, 10, C.soft); P.fill(L + 70, y, 330 * Math.min(1, pct), 10, c);
    P.text(`${hm(f.used)} of ${f.h}:00`, L + 410, y + 8, 9); P.text(`${Math.round(pct * 100)}%`, R, y + 8, 9, {al: "r", b: 1, c}); y += 18;
  }
  y += 6;
  const short = w.first && w.first > new Date(+w.at - 365 * 864e5);
  if (w.p7.at || w.p28.at){ y += 2; P.text(`Highest in the month: ${hm(w.p7.used)} in 7 days (to ${dd(w.p7.at || w.at)}), ${hm(w.p28.used)} in 28 days (to ${dd(w.p28.at || w.at)}).`, L, y, 8.5); y += 12; }
  if (short){ P.text(`Your saved roster starts on ${dd(w.first)} ${w.first.getFullYear()}, so flying before that isn't counted.`, L, y, 7.5, {c: C.mute}); y += 12; }

  h2("Rest after duty", "at least the duty before it, and at least 10 hours");
  if (w.rests.length){
    table([["Duty ended", 96, "l"], ["Next report", 96, "l"], ["Rest", 56, "r"], ["Needed", 56, "r"], ["Local nights", 70, "r"], ["", CW - 374, "l"]],
      w.rests.map(r => { const row = [`${ddd(r.from)} ${clock(r.from)}`, `${ddd(r.to)} ${clock(r.to)}`, hm(r.mins), hm(r.need), String(r.nights), r.short ? "Short rest" : r.mins >= 48 * 60 && r.nights >= 2 ? "Weekly rest" : ""];
        row.meta = r.short ? {shade: [1,0.93,0.93], cc: {5: C.red}} : {cc: {5: C.green}}; return row; }), {cont: "Rest after duty (continued)"});
    P.text("Report is the roster's report time, or 60 minutes before the first departure; release is 30 minutes after the last arrival.", L, y, 7.5, {c: C.mute, w: CW}); y += 12;
  } else { P.text("No rests between saved duties this month.", L, y, 9, {c: C.mute}); y += 14; }

  room(110); h2("Weekly rest", "48 hours including two local nights in every 7 days (DGCA)");
  { const n = w.weeks.length, g = 6, bw = (CW - g * (n - 1)) / n;
    w.weeks.forEach((k, i) => { const x = L + i * (bw + g), c = k.future ? C.mute : k.met ? C.green : C.red;
      P.fill(x, y, bw, 58, k.future ? C.soft : k.met ? [0.91,0.97,0.93] : [1,0.93,0.93]); P.fill(x, y, bw, 3, c);
      P.text(`${dd(k.ws)} - ${dd(k.we)}`, x + 6, y + 16, 7.5, {c: C.mute, w: bw - 10});
      P.text(k.future ? "Ahead" : k.met ? "Met" : "Not met", x + 6, y + 32, 11, {b: 1, c});
      P.text(k.noDuty ? "No duty this week" : k.best ? `Longest ${hm(k.best.mins)}, ${k.best.nights} ${k.best.nights === 1 ? "night" : "nights"}` : "No rest found", x + 6, y + 47, 7, {c: C.mute, w: bw - 10}); });
    y += 70; }
  P.text("A local night is 8 hours between 22:00 and 07:00 local time. Weeks run from the 1st; the last is the month's last 7 days.", L, y, 7.5, {c: C.mute}); y += 8;

  room(190); h2("Fatigue guide", "CrewVault's own guide, not a regulatory measure");
  if (w.D.length){
    const top = y, chH = 70, bw = CW / w.nDays;
    P.line(L, top + chH, R, top + chH, C.line);
    for (let i = 1; i <= w.nDays; i++){
      const ds = w.D.filter(d => d.start.getDate() === i), p = ds.reduce((a, d) => Math.max(a, d.fat.p), 0), x = L + (i - 1) * bw;
      if (p){ const h = chH * p / 10, c = p >= 7 ? C.red : p >= 4 ? C.amber : C.green; P.fill(x + bw * .15, top + chH - h, bw * .7, h, c); }
      else if (ds.length) P.fill(x + bw * .15, top + chH - 1.5, bw * .7, 1.5, C.green);
      if (i === 1 || i % 5 === 0) P.text(String(i), x + bw / 2, top + chH + 10, 6.5, {c: C.mute, al: "c"});
    }
    y = top + chH + 24;
    const cnt = k => w.D.filter(d => d.fat.r.includes(k)).length;
    const parts = [["early", "early starts (report 02:00-05:59)"], ["wocl", "duties in the body-clock low (02:00-05:59)"], ["late", "finishes after 23:00"], ["long", "duties over 8 hours"], ["sectors", "days of 4 or more sectors"], ["rest", "duties after a rest under 12 hours"]]
      .map(([k, t]) => [cnt(k), t]).filter(([n]) => n).map(([n, t]) => `${n} ${t}`);
    y = P.para(`Score for the month: ${fs} out of 100 (${fsTxt}). ` + (parts.length ? `From ${parts.join(", ")}.` : "No early starts, night duties, long days or short rests."), L, y, CW, 9);
    P.text("Each duty scores 0 to 10: green up to 3, amber 4 to 6, red 7 and over. The month's score is the average duty score times ten.", L, y + 2, 7.5, {c: C.mute, w: CW}); y += 12;
  } else { P.text("No duties saved this month.", L, y, 9, {c: C.mute}); y += 14; }
  calendar();
  stage2();
  foot();
  return P.bytes();

  function stage2(){
  const N = X.next, cont = !!(P$ && P$.contract);
  foot(); head();
  // Next month
  h2(`Next month: ${MON[(w.M + 1) % 12]} ${w.M === 11 ? w.Y + 1 : w.Y}`, "as saved today; it may change");
  if (N.has){
    const rows = N.duties.slice(0, 10).map(d => [ddd(d.start), d.label + (d.items.some(e => e.instr) ? " (instructor)" : ""), tm(d.start), hm(d.items.reduce((t, e) => t + (/^DH/i.test(e.role || "") ? 0 : e.mins || 0), 0))]);
    if (N.duties.length > 10) rows.push(Object.assign(["", `... ${N.duties.length - 10} more duties`, "", ""], {meta: {c: C.mute}}));
    rows.push(Object.assign([`${N.duties.length} duties`, `${N.flights.length} sectors, ${N.sims.length} simulator, ${N.stays.length} layovers, ${N.off} off${N.leave ? `, ${N.leave} leave` : ""}`, "", hm(N.s.block)], {meta: {bold: 1, shade: C.soft}}));
    table([["Date", 80, "l"], ["Duty", CW - 200, "l"], ["Report", 60, "l"], ["Block", 60, "r"]], rows);
    if (N.gross != null) { P.text(`Estimated gross for ${MON[N.m]}: ${rs(N.gross)} (take-home about ${rs(N.P$.r.net)}).`, L, y, 9); y += 14; }
  } else { P.text("No roster saved for next month yet.", L, y, 9, {c: C.mute}); y += 14; }
  // Year to date
  h2(`Year to date: January to ${MON[w.M]} ${w.Y}`, `${X.ytd.months} ${X.ytd.months === 1 ? "month" : "months"} with a saved roster`);
  tiles([["Block hours", hm(X.ytd.block), "", C.blue], ["Sim hours", hm(X.ytd.sim), "", [0.4,0.25,0.65]], ["Sectors", String(X.ytd.sectors), "", C.navy], ["Layovers", String(X.ytd.lay), X.ytd.intl ? `${Math.round(X.ytd.intl * 10) / 10} intl days` : "", C.green]].concat(cont ? [] : [["Gross (est.)", rs(X.ytd.gross), "", C.blue]]));
  if (!cont && P$ && P$.r){
    const F = X.fy, fyT = `${F.fy}-${String(F.fy + 1).slice(2)}`, lower = F.newT <= F.oldT ? "new" : "old";
    h2(`Income tax, FY ${fyT}`, "an estimate: check with your CA");
    table([["", CW - 140, "l"], ["Amount", 140, "r"]], [
      [`Income so far (April to ${MON[w.M]}, from saved rosters)`, rs(F.soFar)],
      [`Tax so far at your Calculator rate (${F.rate}%)`, rs(F.tdsSoFar)],
      [`Projected income for the year (${F.known} months from rosters, the rest at the average ${rs(F.avg)})`, rs(F.income)],
      Object.assign([`New regime (standard deduction Rs 75,000)`, rs(F.newT)], {meta: lower === "new" ? {bold: 1, c: C.green} : {}}),
      Object.assign([`Old regime (standard deduction Rs 50,000 and Rs 1,50,000 under 80C)`, rs(F.oldT)], {meta: lower === "old" ? {bold: 1, c: C.green} : {}}),
      Object.assign([`Still to pay to March (on the ${lower} regime)`, rs(F.left)], {meta: {bold: 1, shade: C.tint}})]);
    P.text(`The ${lower} regime is lower for you by ${rs(Math.abs(F.newT - F.oldT))}. Income is the estimated gross after PF; bonus, arrears and other income are not included.`, L, y, 7.5, {c: C.mute, w: CW}); y += 12;
    h2("Salary forecast");
    const rowF = (t, s, g, net) => [t, hm(s.block), hm(s.sim), String(s.lay), g != null ? rs(g) : "-", net != null ? rs(net) : "-"];
    table([["Month", 175, "l"], ["Block", 60, "r"], ["Sim", 60, "r"], ["Layovers", 60, "r"], ["Gross (est.)", 80, "r"], ["Take-home", CW - 435, "r"]],
      [rowF(`${MON[w.M]} ${w.Y} (this statement)`, w.s, P$.r.gross, P$.r.net)].concat(N.has ? [rowF(`${MON[N.m]} ${N.y} (saved roster)`, N.s, N.gross, N.P$ && N.P$.r ? N.P$.r.net : null)] : []));
  }
  // Airports, records
  h2("Airports this month", X.nm ? `about ${X.nm.toLocaleString("en-IN")} NM flown` : "");
  table([["Airport", 220, "l"], ["Landings", 80, "r"], ["Last visit before", CW - 300, "r"]],
    X.aps.map(a => Object.assign([city(a.c) + (a.c === base ? " (base)" : ""), String(a.n), a.first ? "First visit" : a.c === base ? "-" : a.last ? `${MON[a.last.getMonth()].slice(0, 3)} ${a.last.getFullYear()}` : "-"], {meta: a.first ? {cc: {2: C.green}} : {}})), {cont: "Airports (continued)"});
  P.text("First visit means the first since your saved roster starts.", L, y, 7.5, {c: C.mute}); y += 8;
  const Rc = X.rec, sec = e => e ? `${e.name} ${e.route}, ${dd(new Date(e.start))} - ${hm(e.mins)}` : "-";
  h2("Records this month");
  kv([["Longest sector", sec(Rc.longS)], ["Shortest sector", sec(Rc.shortS)],
    ["Earliest report", Rc.early ? `${ddd(Rc.early.start)} ${tm(Rc.early.start)}` : "-"], ["Latest landing", Rc.late ? `${Rc.late.e.route}, ${dd(Rc.late.a)} ${tm(Rc.late.a)}` : "-"],
    ["Longest duty", Rc.longD ? `${ddd(Rc.longD.start)} - ${hm(Rc.longD.len)}` : "-"], ["Busiest 7 days", Rc.busy && Rc.busy.m ? `${dd(Rc.busy.a)}-${dd(Rc.busy.b)} - ${hm(Rc.busy.m)}` : "-"],
    ["Night flying", X.night != null ? hm(X.night) : "-"], ["Night landings", X.nightLand != null ? String(X.nightLand) : "-"]]);
  h2("Standby and duty extras");
  tiles([["Standby days", String(X.sby.n), X.sby.mins ? hm(X.sby.mins) : "", C.navy], ["Called out", String(X.sby.called), "from standby", C.navy], ["Split duties", String(X.split), "3 h or more between", C.navy],
    ["Duties over 10 h", String(X.over10), "", X.over10 ? C.amber : C.green], ["Finishes after 23:00", String(X.lateEnd), "", X.lateEnd ? C.amber : C.green]]);
  // Home and away, leave, training
  h2("Home and away");
  tiles([["Nights away", String(X.home.away), "layover nights", C.navy], ["Days off", String(X.home.off), "", C.green], ["Leave", String(X.home.leave), "days", C.amber],
    ["Weekends off", `${X.home.wkOff} of ${X.home.wk}`, "Saturday and Sunday", C.green], ["Night duties", String(X.home.nightD), "02:00 to 05:59", C.navy]]);
  h2("Leave", `${w.Y}, from your saved rosters`);
  const lt = Object.entries(X.leave.types).map(([k, n]) => `${k} ${n}`).join(", ");
  P.text(`This month: ${X.leave.month} ${X.leave.month === 1 ? "day" : "days"}. This year so far: ${X.leave.year} ${X.leave.year === 1 ? "day" : "days"}${lt ? ` (${lt})` : ""}.`, L, y, 9); y += 12;
  P.text("Counted from leave days on your rosters (PL, CL, SL and others); your leave balance is with the company.", L, y, 7.5, {c: C.mute}); y += 8;
  h2("Training record");
  const chk = X.docs.filter(d => d.o.type === "check");
  kv([["Simulator sessions", `${X.trn.sims} - ${hm(X.trn.simMins)}`], ["As instructor", `${X.trn.simInstr} sim, ${X.trn.lineInstr} line`],
    ["Training flights (as trainee)", String(X.trn.lineTrn)], ["Next check", chk.length ? `${chk[0].o.name} by ${dd(new Date(chk[0].o.expires))} ${new Date(chk[0].o.expires).getFullYear()}` : "Add it in Documents"]]);
  // Documents, recency
  h2("Documents and recurrent training", "from the Documents shortcut");
  if (X.docs.length){
    table([["Item", 240, "l"], ["Expires", 120, "l"], ["Status", CW - 360, "r"]], X.docs.map(d => { const e = new Date(d.o.expires);
      return Object.assign([d.o.name, `${dd(e)} ${e.getFullYear()}`, d.st.k === "exp" ? "Expired" : d.st.k === "due" ? `${d.st.days} days left` : "OK"], {meta: {cc: {2: d.st.k === "exp" ? C.red : d.st.k === "due" ? C.amber : C.green}}}); }), {cont: "Documents (continued)"});
  } else { P.text("No documents saved. Add your licence, medical, checks and passport in the Documents shortcut on Home.", L, y, 9, {c: C.mute}); y += 14; }
  room(110); h2("Recency", `to ${dd(w.at)} ${w.at.getFullYear()}`);
  const okc = b => b ? C.green : C.red;
  table([["Requirement", 220, "l"], ["You have", 160, "l"], ["Status", CW - 380, "r"]], [
    Object.assign(["3 take-offs and landings in 90 days", `${X.rcy.sec} sectors operated`, X.rcy.sec >= 3 ? "Current" : "Check"], {meta: {cc: {2: okc(X.rcy.sec >= 3)}}}),
    ...(X.rcy.night != null ? [Object.assign(["Night landing in 90 days", `${X.rcy.night} night arrivals`, X.rcy.night >= 1 ? "Current" : "Check"], {meta: {cc: {2: okc(X.rcy.night >= 1)}}})] : []),
    Object.assign(["Simulator session in 12 months", `${X.rcy.sim} sessions`, X.rcy.sim >= 1 ? "Current" : "Check"], {meta: {cc: {2: okc(X.rcy.sim >= 1)}}})]);
  P.text("Counted from sectors on your saved roster: your logbook shows who flew and landed each one.", L, y, 7.5, {c: C.mute}); y += 16;
  room(40);
  P.text(`Made on ${ddd(new Date())} ${new Date().getFullYear()} at ${tm(new Date())}.`, L, y, 8.5, {c: C.mute});
  P.line(R - 170, y, R, y, C.mute, .6); P.text("Signature", R - 85, y + 11, 7.5, {c: C.mute, al: "c"}); y += 16;
  }
}

function saveFile(blob, name){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function make(mode){
  const msg = $("rv-smsg"), r = window.__roster, m = r && r.month && r.month();
  if (!m){ msg.textContent = "Import your roster first."; return; }
  try {
    const w = work(m.getFullYear(), m.getMonth());
    if (!w.flights.length && !w.D.length){ msg.textContent = `No duties saved for ${MON[w.M]} ${w.Y}.`; return; }
    const fam = mode === "family", bytes = build(w, mode), name = `CrewVault ${fam ? "family" : "statement"} ${MON[w.M]} ${w.Y}.pdf`;
    msg.textContent = `${fam ? "Family version" : "Statement"} made for ${MON[w.M]} ${w.Y}.`;
    window.__statement.last = bytes;
    const Cp = window.Capacitor;
    if (Cp && Cp.isNativePlatform && Cp.isNativePlatform()){ let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      const args = {b64: btoa(s), name}, p = Cp.Plugins && Cp.Plugins.CVFiles ? Cp.Plugins.CVFiles.sharePdf(args) : Cp.nativePromise("CVFiles", "sharePdf", args);
      Promise.resolve(p).catch(err => { msg.textContent = "Could not share the statement. " + (err && err.message || ""); }); return; }
    const blob = new Blob([bytes], {type: "application/pdf"}), file = typeof File === "function" ? new File([blob], name, {type: "application/pdf"}) : null;
    if (file && matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({files: [file]})){
      navigator.share({files: [file], title: name}).catch(err => { if (err && err.name !== "AbortError") saveFile(blob, name); }); return; }
    saveFile(blob, name);
  } catch(err){ msg.textContent = "Could not make the statement. " + (err && err.message || ""); }
}
function start(){ loadIcon(); const b = $("rv-stmt"), f = $("rv-sfam"); if (b) b.addEventListener("click", () => make()); if (f) f.addEventListener("click", () => make("family")); }
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__statement = {work, build, make};
})();
