// CrewVault — Flight Briefing: upload the flight package, read it on the phone, and get a briefing.
// The PDFs and everything read from them stay on this phone (IndexedDB). Nothing is uploaded.
// briefparse.js does the reading; this file shows it. For information only: it never replaces the OFP, charts or MEL.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const kg = v => v == null || isNaN(v) ? "—" : Math.round(v).toLocaleString("en-GB");
const two = n => String(n).padStart(2, "0");
const zt = t => { if (t == null) return "—"; const d = new Date(t); return `${two(d.getUTCHours())}${two(d.getUTCMinutes())}Z`; };
const B = () => window.__briefParse;

// ---------- Storage on this phone ----------
const DB = "cv-brief", ST = "briefs";
function idb(){ return new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore(ST, {keyPath: "id"}); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
async function tx(mode, fn){ const d = await idb(); return new Promise((ok, no) => { const t = d.transaction(ST, mode), s = t.objectStore(ST), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); }
const dbAll = () => tx("readonly", s => s.getAll());
const dbGet = id => tx("readonly", s => s.get(id));
const dbPut = o => tx("readwrite", s => s.put(o));
const dbDel = id => tx("readwrite", s => s.delete(id));

// ---------- State ----------
let cur = null, tab = "over", nFilter = "rel", list = [];
// cur = {id, created, updated, title, docs, files: [{name, blob}], edits, notes, reviewed, texts, shear}
function compute(){
  const r = B().build(cur.docs, cur.edits);
  if (cur.shear && cur.shear.v){ r.L.shear = {v: +cur.shear.v, at: cur.shear.at ? [cur.shear.at] : ["(entered by you)"], kind: "edited", conf: "high"}; r.L.found = true; r.missing = r.missing.filter(m => !/Shear/.test(m)); }
  const W = window.__cvWx ? B().weather(r) : null, TH = B().threats(r, W), AL = B().alternates(r, W), BR = B().briefing(r, W, TH);
  cur.r = r; cur.W = W; cur.TH = TH; cur.AL = AL; cur.BR = BR;
  if (!cur.title) cur.title = `${r.F.flt ? r.F.flt.v : r.F.callsign ? r.F.callsign.v : "Flight"} ${r.F.dep ? r.F.dep.v : ""}–${r.F.dest ? r.F.dest.v : ""}`;
}
async function save(){ if (!cur) return; cur.updated = Date.now(); const {r, W, TH, AL, BR, ...keep} = cur; await dbPut(keep); }

// ---------- Small pieces ----------
const srcBtn = (f, label) => f && f.page ? `<button type="button" class="bf-src" data-doc="${esc(f.doc || "")}" data-page="${f.page}" data-text="${esc(f.text || "")}" aria-label="Show page ${f.page} of the PDF">${esc(label || "p." + (f.sub || f.page))}</button>` : "";
const kindTag = k => k === "calc" ? `<span class="bf-k calc">Calculated</span>` : k === "interp" ? `<span class="bf-k interp">CrewVault's reading</span>` : k === "edited" ? `<span class="bf-k ed">Edited by you</span>` : "";
const pri = p => `<span class="bf-pri ${p}">${p === "high" ? "High" : p === "medium" ? "Medium" : "Low"}</span>`;
const row = (label, value, f, extra = "") => `<div class="bf-row"><span>${esc(label)}</span><b>${value}</b>${extra}${srcBtn(f)}</div>`;

// ---------- The view ----------
function render(){
  const box = $("bf-body"); if (!box) return;
  if (!cur){ renderList(); return; }
  $("bf-up").hidden = true;
  const r = cur.r, F = r.F;
  const tabs = [["over", "Overview"], ["intel", "Intelligence"], ["brief", "Briefing"]];
  box.innerHTML = hero(r) +
    `<div class="seg wide bf-tabs" role="radiogroup" aria-label="Show">${tabs.map(([k, l]) => `<button type="button" role="radio" data-tab="${k}" aria-checked="${tab === k}">${l}</button>`).join("")}</div>` +
    `<div id="bf-pane">${tab === "over" ? overview() : tab === "intel" ? intel() : briefingPane()}</div>` +
    `<p class="bf-foot">For information and briefing only. It doesn't replace the OFP, the approved charts, the MEL/CDL, NOTAMs from the official source or your company's procedures, and it makes no dispatch decision. Check every item against the source documents.</p>`;
}
function renderList(){
  $("bf-up").hidden = false;
  const box = $("bf-body");
  box.innerHTML = list.length ? `<h2 class="group-h">Saved briefings</h2><div class="list">${list.sort((a, b) => b.updated - a.updated).map(b =>
    `<button type="button" class="row link" data-open="${esc(b.id)}"><span class="row-main"><span>${esc(b.title)}</span><small>${esc(b.dateShow || "")} · saved ${new Date(b.updated).toLocaleString("en-GB", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"})}${b.reviewedAll ? " · reviewed" : ""}</small></span><span class="chev" aria-hidden="true"></span></button>`).join("")}</div>`
    : `<p class="bf-empty">No briefings yet. Choose the PDF of your flight package above: OFP, release, weather and NOTAM pages. You can pick several files.</p>`;
}
function hero(r){
  const F = r.F, ap = c => { const a = window.__cvWx && Object.values(window.__cvWx.AP).find(x => x.icao === c); return a ? a.iata : ""; };
  const miss = r.missing.length ? `<div class="bf-alert"><b>Not found in the package</b><ul>${r.missing.map(m => `<li>${esc(m)}</li>`).join("")}</ul><p>Check these on the source documents, or correct them under Overview.</p></div>` : "";
  const dup = r.docs.filter(d => d.duplicate).length ? `<div class="bf-alert soft">The same PDF was added twice: the copy is ignored.</div>` : "";
  return `<div class="bf-top"><button type="button" class="pill" id="bf-back">‹ Briefings</button><span class="bf-saved" id="bf-saved"></span></div>
  <div class="card bf-hero">
    <div class="bf-flt">${esc(F.flt ? F.flt.v : "—")}${F.callsign ? `<small>${esc(F.callsign.v)}</small>` : ""}${srcBtn(F.flt || F.callsign)}</div>
    <div class="bf-route"><div><b>${esc(F.dep ? F.dep.v : "—")}</b><small>${esc(F.dep ? ap(F.dep.v) : "")}</small><span>${esc(F.etd ? F.etd.show : "—")}</span></div>
      <svg viewBox="0 0 60 12" aria-hidden="true"><path d="M2 6h52" stroke="currentColor" stroke-dasharray="3 3" fill="none"/><path d="M50 2l6 4-6 4" fill="none" stroke="currentColor"/></svg>
      <div><b>${esc(F.dest ? F.dest.v : "—")}</b><small>${esc(F.dest ? ap(F.dest.v) : "")}</small><span>${esc(F.eta ? F.eta.show : "—")}</span></div></div>
    <div class="bf-meta">${[F.date && F.date.show, F.reg && F.reg.v, F.type && F.type.v, F.fl && F.fl.show, F.flttime && "Flight " + F.flttime.v].filter(Boolean).map(esc).join(" · ")}</div>
    <div class="bf-chips">${["high", "medium"].map(p => { const n = cur.TH.filter(t => t.pri === p).length; return n ? `<span class="bf-pri ${p}">${n} ${p === "high" ? "high" : "medium"} threat${n > 1 ? "s" : ""}</span>` : ""; }).join("")}${r.MEL.length ? `<span class="bf-pri info">${r.MEL.length} MEL/CDL</span>` : ""}</div>
  </div>${miss}${dup}`;
}

// ---------- Overview ----------
function overview(){
  const r = cur.r, FU = r.FU, C = FU.calc || {}, F = r.F;
  const parts = [["Taxi", FU.taxi, "#8e8e93"], ["APU", FU.apu, "#aeaeb2"], ["Trip", FU.trip, "#0a6ee0"], ["Contingency", FU.cont, "#5e5ce6"], ["Alternate", FU.altn, "#bf5af2"], ["Final reserve", FU.fres, "#ff9f0a"], ["Additional", FU.add, "#ff375f"], ["Arrival delay", FU.arrdl, "#64d2ff"], ["Tankering", FU.tank, "#30d158"], ["Extra", FU.extra, "#ffd60a"]].filter(p => p[1] && p[1].v);
  const tot = parts.reduce((a, p) => a + p[1].v, 0) || 1;
  const tiles = [["Block", FU.block && FU.block.v, FU.block], ["Take-off", C.tof && C.tof.v, C.tof], ["Trip", FU.trip && FU.trip.v, FU.trip], ["Arrival", C.arr && C.arr.v, C.arr]];
  let h = `<h2 class="group-h">Fuel (kg)</h2><div class="card bf-card"><div class="bf-tiles">${tiles.map(([l, v, f]) => `<div><span>${l}</span><b>${kg(v)}</b>${f && f.kind === "calc" ? `<small title="${esc(f.how)}">calculated</small>` : srcBtn(f)}</div>`).join("")}</div>
    <div class="bf-bar" role="img" aria-label="Block fuel made of ${parts.map(p => p[0] + " " + p[1].v).join(", ")}">${parts.map(p => `<i style="width:${p[1].v / tot * 100}%;background:${p[2]}"></i>`).join("")}</div>
    <div class="bf-legend">${parts.map(p => `<span><i style="background:${p[2]}"></i>${esc(p[0])} ${kg(p[1].v)}${p[0] === "Alternate" && FU.altn.to ? " (" + esc(FU.altn.to) + ")" : ""}</span>`).join("")}</div>
    ${FU.extraWhy ? `<p class="bf-note">Extra fuel: ${esc(FU.extraWhy.v.toLowerCase())} ${srcBtn(FU.extraWhy)}</p>` : ""}
    ${C.tof ? `<p class="bf-how">${kindTag("calc")} Take-off fuel = ${esc(C.tof.how)}. Arrival = ${esc(C.arr ? C.arr.how : "")}.</p>` : ""}</div>`;
  // Checks
  h += `<h2 class="group-h">Do the OFP figures add up?</h2><div class="list bf-checks">${(C.checks || []).map(c => `<div class="row"><span class="bf-ok ${c.ok ? "y" : "n"}" aria-hidden="true">${c.ok ? "✓" : "!"}</span><span class="row-main"><span>${esc(c.label)}: ${c.ok ? "adds up" : `OFP shows ${kg(c.total)}, sum is ${kg(c.sum)}`}</span><small>${esc(c.how)} = ${kg(c.sum)}</small></span>${srcBtn(c)}</div>`).join("") || `<div class="row"><span class="row-main"><span>No fuel table found</span></span></div>`}
    ${(C.conflicts || []).map(c => `<div class="row"><span class="bf-ok n">!</span><span class="row-main"><span>${esc(c.what)} differs: ${esc(c.a.v)} (p.${c.a.page}) and ${esc(c.b.v)} (p.${c.b.page})</span><small>Both values shown. Nothing has been changed.</small></span></div>`).join("")}</div>`;
  // Weights
  const wr = [["Zero fuel", FU.zfw, "MZFW"], ["Take-off", FU.tow, "MTOW"], ["Landing", FU.ldw, "MLW"]].filter(x => x[1]);
  if (wr.length) h += `<h2 class="group-h">Weights (kg)</h2><div class="card bf-card"><table class="bf-tab"><thead><tr><th></th><th>Planned</th><th>Maximum</th><th>Margin</th></tr></thead><tbody>${wr.map(([l, w, m]) => `<tr><th>${l}</th><td>${kg(w.plan.v)}</td><td>${kg(w.max.v)}<small>${m}</small></td><td class="${w.max.v - w.plan.v < 500 ? "low" : ""}">${kg(w.max.v - w.plan.v)}</td></tr>`).join("")}
    ${FU.rtow ? `<tr><th>RTOW</th><td>${kg(FU.tow && FU.tow.plan.v)}</td><td>${kg(FU.rtow.v)}<small>performance</small></td><td>${kg(FU.rtow.v - (FU.tow ? FU.tow.plan.v : 0))}</td></tr>` : ""}</tbody></table>
    <p class="bf-how">Maximums are structural (from the OFP) except RTOW, which is the performance limit from the release for its runway and conditions. ${srcBtn(FU.zfw && FU.zfw.max, "OFP p." + (FU.zfw ? FU.zfw.max.page : ""))} ${srcBtn(FU.rtow, "Release p." + (FU.rtow ? FU.rtow.page : ""))}</p></div>`;
  // Max fuel
  if (C.maxFuel){ const M = C.maxFuel;
    h += `<h2 class="group-h">Most fuel you can carry</h2><div class="card bf-card bf-max"><div class="bf-big"><b>${kg(M.tof)} kg</b><span>take-off fuel · about ${kg(M.block)} kg block</span></div>
    <p>${kg(M.more)} kg more than planned, limited by <b>${esc(M.limit.k)}</b>: ${esc(M.limit.note)}.</p>
    <div class="list">${M.limits.map(l => `<div class="row${l.k === M.limit.k ? " on" : ""}"><span class="row-main"><span>${esc(l.k)}: ${kg(l.v)} kg</span><small>${esc(l.how)}</small></span>${l.k === M.limit.k ? `<span class="bf-pri info">Limit</span>` : ""}</div>`).join("")}</div>
    <p class="bf-how">${kindTag("calc")} From the planned ZFW. Check the actual load sheet, RTOW for the runway in use and fuel tank capacity.</p></div>`; }
  // Shear
  const S = r.L.shear;
  h += `<h2 class="group-h">Maximum shear (SR)</h2><div class="card bf-card">${S ? `<div class="bf-big"><b>SR ${esc(S.v)}</b><span>at ${esc(S.at.join(", "))}${S.fl ? " · FL" + S.fl : ""}</span></div>${S.kind === "edited" ? kindTag("edited") : `<p class="bf-how">The highest SR on the legs page ${srcBtn(S, "OFP " + (S.sub || "p." + S.page))}. ${r.L.altShear != null ? `Highest on the route to the alternate: SR ${esc(r.L.altShear)}.` : ""}</p>`}`
    : `<p>CrewVault couldn't find the SR column. Read it on the OFP legs page and enter it here.</p>`}
    <form class="bf-shear" id="bf-shear"><input name="v" inputmode="numeric" placeholder="SR" value="${esc(cur.shear ? cur.shear.v : "")}" aria-label="Shear rate"><input name="at" placeholder="At waypoint" value="${esc(cur.shear ? cur.shear.at : "")}" aria-label="Waypoint"><button class="btn-tinted">${S && S.kind !== "edited" ? "Correct" : "Save"}</button></form></div>`;
  // Route map
  h += routeMap(r);
  // Documents
  h += `<h2 class="group-h">Documents read</h2><div class="list">${r.docs.map(d => `<div class="row"><span class="row-main"><span>${esc(d.name)}</span><small>${d.pages} pages${d.ocr ? " · read as pictures" : ""}${d.duplicate ? " · duplicate, ignored" : ""}</small></span></div>`).join("")}
    <div class="row"><span class="row-main"><span>Pages found</span><small>${Object.entries(r.types).filter(([k]) => k !== "blank").map(([k, n]) => `${({release: "Release", mel: "MEL/CDL", legs: "Legs", winds: "Winds", fuelcard: "Fuel card", ofp: "OFP", met: "Weather", pib: "Pilot NOTAM briefing", dib: "Dispatch NOTAM briefing", chart: "Charts", atc: "ATC flight plan", other: "Other"})[k] || k} ${n}`).join(" · ")}</small></span></div></div>`;
  // Corrections
  const E = cur.edits || {}, val = k => E[k] != null ? E[k] : F[k] ? (k === "etd" || k === "eta" ? F[k].show.replace("Z", "") : F[k].v) : "";
  h += `<details class="card bf-card bf-fold"><summary>Correct the flight details</summary><form id="bf-edit" class="bf-edit">
    ${[["flt", "Flight number"], ["reg", "Registration"], ["type", "Aircraft type"], ["etd", "ETD (hhmm UTC)"], ["eta", "ETA (hhmm UTC)"], ["deprwy", "Departure runway"], ["destrwy", "Arrival runway"], ["fl", "Cruise level (e.g. 310)"]].map(([k, l]) => `<label><span>${l}</span><input name="${k}" value="${esc(Array.isArray(val(k)) ? val(k).join(" ") : val(k))}"></label>`).join("")}
    <p class="bf-how">What you change is marked "Edited by you". The PDF isn't changed.</p><button class="btn-tinted">Save changes</button></form></details>`;
  return h;
}
function routeMap(r){
  const w = r.L.wpts.filter(p => p.lat != null); if (w.length < 2) return "";
  const lat = w.map(p => p.lat), lon = w.map(p => p.lon), pad = .15;
  let x0 = Math.min(...lon), x1 = Math.max(...lon), y0 = Math.min(...lat), y1 = Math.max(...lat);
  const areas = cur.r.N.filter(n => n.area && n.geo && n.geo.nm <= 40 && n.active && n.cat.k === "airspace");
  const dx = (x1 - x0) || 1, dy = (y1 - y0) || 1; x0 -= dx * pad; x1 += dx * pad; y0 -= dy * pad + .3; y1 += dy * pad + .3;
  const k = Math.cos((y0 + y1) / 2 * Math.PI / 180), gw = (x1 - x0) * k, gh = y1 - y0; // keep the map's shape true
  const W = 320, H = Math.max(160, Math.min(320, W * gh / gw)), sc = Math.min(W / gw, H / gh), ox = (W - gw * sc) / 2, oy = (H - gh * sc) / 2;
  const X = v => ox + (v - x0) * k * sc, Y = v => H - oy - (v - y0) * sc;
  const shown = [[X(w[w.length - 1].lon), Y(w[w.length - 1].lat)]], label = p => { if (!(/^(TOC|TOD)$/.test(p.name) || p === w[0] || p === w[w.length - 1] || p.name.length <= 3 || (r.L.shear && r.L.shear.at.includes(p.name)))) return false;
    const x = X(p.lon), y = Y(p.lat); if (p === w[w.length - 1]) return true; if (shown.some(q => Math.abs(q[0] - x) < 30 && Math.abs(q[1] - y) < 10)) return false; shown.push([x, y]); return true; };
  const top = r.L.shear && r.L.shear.at || [];
  return `<h2 class="group-h">Route</h2><div class="card bf-card bf-map"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Route map from ${esc(w[0].name)} to ${esc(w[w.length - 1].name)}">
    ${areas.map(n => `<polygon points="${n.area.map(p => X(p[1]).toFixed(1) + "," + Y(p[0]).toFixed(1)).join(" ")}" class="bf-area"><title>${esc(n.id)}</title></polygon>`).join("")}
    <polyline points="${w.map(p => X(p.lon).toFixed(1) + "," + Y(p.lat).toFixed(1)).join(" ")}" class="bf-line"/>
    ${w.map(p => `<circle cx="${X(p.lon).toFixed(1)}" cy="${Y(p.lat).toFixed(1)}" r="${top.includes(p.name) ? 4 : 2.4}" class="${top.includes(p.name) ? "bf-sr" : "bf-wp"}"/>${label(p) ? `<text x="${(X(p.lon) + 5).toFixed(1)}" y="${(Y(p.lat) - 5).toFixed(1)}">${esc(p.name.replace(/ R\d+.*$/, ""))}</text>` : ""}`).join("")}
  </svg><p class="bf-how">From the legs page coordinates.${top.length ? ` <span class="bf-dot sr"></span> highest shear.` : ""}${areas.length ? ` <span class="bf-dot area"></span> NOTAM areas near the route.` : ""} Not for navigation.</p></div>`;
}

// ---------- Intelligence ----------
// Every part of this tab folds: sections, then groups, then items. What's open is remembered while the app is open.
const OPEN = new Set(["sec-threats"]);
const dd = `<span class="bf-dd" aria-hidden="true"></span>`;
function fold(k, head, body, cls = ""){ return `<details class="bf-f ${cls}" data-k="${esc(k)}"${OPEN.has(k) ? " open" : ""}><summary>${head}${dd}</summary><div class="bf-fb">${body}</div></details>`; }
const worst = L => L.some(x => x.pri === "high") ? "high" : L.some(x => x.pri === "medium") ? "medium" : "low";
const count = (L, word) => `<span class="bf-n">${L.length} ${word}${L.length === 1 ? "" : "s"}</span>`;
function intel(){
  const TH = cur.TH;
  const groups = ["Departure", "En route", "ATC and airspace", "Navigation", "Destination", "Alternate", "Weather", "Aircraft", "Fuel and performance"];
  let t = `<p class="bf-sub">Ranked from the package. Each one needs checking against the source.</p>`;
  for (const g of groups){ const L = TH.filter(x => x.group === g); if (!L.length) continue;
    t += fold("th-" + g, `${pri(worst(L))}<span class="bf-ft">${esc(g)}</span>${count(L, "threat")}`, L.map((x, i) => fold(`th-${g}-${i}-${x.title}`, `${pri(x.pri)}<span class="bf-ft">${esc(x.title)}</span>`,
      `<p>${esc(x.detail)}</p>${x.consider && x.consider.length ? `<p class="bf-con"><b>Consider</b> ${x.consider.map(esc).join(" · ")}</p>` : ""}<p class="bf-srcs">${kindTag("interp")} ${x.src.map(s => srcBtn(s)).join(" ")}</p>`, `bf-th ${x.pri}`)).join(""), "bf-g"); }
  if (!TH.length) t += `<p class="bf-empty">Nothing stood out in the package.</p>`;
  const hi = TH.filter(x => x.pri === "high").length, me = TH.filter(x => x.pri === "medium").length;
  return fold("sec-threats", `<span class="bf-st1">Threats</span><span class="bf-n">${[hi && hi + " high", me && me + " medium"].filter(Boolean).join(" · ") || TH.length + " low"}</span>`, t, "bf-s")
    + weatherPane() + notamPane() + melPane() + altPane();
}
const catTag = c => c ? `<span class="wx-cat wx-${c.toLowerCase()}">${c}</span>` : "";
function wxCard(w, label){
  if (!w) return "";
  const body = `<div class="bf-row"><span>At ${zt(w.T)} (forecast)</span><b>${catTag(w.cat)} ${esc(w.words || "—")}</b></div>
    ${w.win && w.win.vis < (w.vis == null ? 1e9 : w.vis) ? `<div class="bf-row stale"><span>Within an hour</span><b>${catTag(w.win.cat)} ${esc(w.win.words)} · ${esc(w.win.type)}</b></div>` : ""}
    ${w.temps.map(t => `<div class="bf-row sub"><span>${esc(t.type)} ${zt(t.from)}–${zt(t.to)}</span><b>${catTag(t.cat)} ${esc(t.words)}</b></div>`).join("")}
    ${w.M ? `<div class="bf-row${w.stale ? " stale" : ""}"><span>METAR ${zt(w.M.at)}${w.stale ? ` · ${Math.round(w.obsAge)} h old` : ""}</span><b>${esc(w.nowWords || "")}</b>${srcBtn(w.metar)}</div>` : ""}
    ${!w.tafCovers ? `<p class="bf-warn">No TAF in the package covers ${zt(w.T)}.</p>` : ""}
    ${fold("raw-" + label + w.icao, `<span class="bf-ft">Original text</span>`, `<pre class="bf-pre">${esc([w.metar && "METAR " + w.metar.raw, w.taf && "TAF " + w.taf.raw].filter(Boolean).join("\n\n"))}</pre>${srcBtn(w.taf, "TAF p." + (w.taf ? w.taf.page : ""))}`, "bf-raw")}`;
  return fold("wx-" + label + w.icao, `${catTag(w.cat)}<span class="bf-ft"><b>${esc(w.icao)}</b> ${esc(label)} · ${zt(w.T)}<small>${esc(w.words || "")}</small></span>`, body, "bf-g");
}
function weatherPane(){
  const W = cur.W; if (!W) return fold("sec-wx", `<span class="bf-st1">Weather</span>`, `<p class="bf-empty">The weather reader isn't loaded.</p>`, "bf-s");
  let h = `<p class="bf-sub">From the MET pages of the package, at your times. It doesn't check minima: compare with your approach and approval.</p>`;
  h += wxCard(W.dep, "Departure") + wxCard(W.dest, "Destination") + W.alts.map(a => wxCard(a, "Alternate")).join("");
  if (W.timeline.length){
    const etd = cur.r.F.etd && cur.r.F.etd.v, eta = cur.r.F.eta && cur.r.F.eta.v, col = t => ((t - W.t0) / (W.t1 - W.t0) * 100).toFixed(1);
    h += fold("wx-tl", `<span class="bf-ft">Forecast through the flight</span>`, `<div class="bf-tlg">${W.timeline.map(x => `<span>${esc(x.icao)}</span><div class="bf-tlr">${x.cells.map(c => `<i class="${c.cat ? "wx-" + c.cat.toLowerCase() : "none"}${c.temp ? " t" : ""}" title="${zt(c.t)} ${c.cat || "no forecast"}"></i>`).join("")}</div>`).join("")}
      <span></span><div class="bf-tlx"><em style="left:${col(etd)}%">ETD</em><em style="left:${col(eta)}%">ETA</em><small>${zt(W.t0)}</small><small>${zt(W.t1)}</small></div></div>
      <p class="bf-how"><span class="wx-cat wx-vfr">VFR</span> <span class="wx-cat wx-mvfr">MVFR</span> <span class="wx-cat wx-ifr">IFR</span> <span class="wx-cat wx-lifr">LIFR</span> Striped: a TEMPO or PROB period. Half-hour steps.</p>`, "bf-g");
  }
  const n = [W.dep, W.dest, ...W.alts].filter(Boolean).length;
  return fold("sec-wx", `<span class="bf-st1">Weather</span><span class="bf-n">${n} airport${n === 1 ? "" : "s"}</span>`, h, "bf-s");
}
function notamCard(n){
  const geo = n.geo ? `<p class="bf-geo">${n.geo.inside ? `Your route goes through this area near ${esc(n.geo.wp.join(", "))}.` : `Your route passes about ${n.geo.nm} NM from this area (near ${esc(n.geo.wp.join(", "))}).`} ${kindTag("calc")}</p>` : "";
  return fold("nt-" + n.id + n.where, `${pri(n.pri)}<span class="bf-ft"><span class="bf-ntid">${esc(n.id)}</span> <span class="bf-ntc">${esc(n.cat.label)}</span><small>${esc(n.short || n.plain.split(". ")[0].slice(0, 140))}</small><span class="bf-st ${n.status.k}">${esc(n.status.t)}</span></span>`,
    `<p>${esc(n.plain)}</p>${geo}${n.impact ? `<p class="bf-con"><b>Impact</b> ${esc(n.impact)}</p>` : ""}
    <p class="bf-v">${esc(n.validText || "")}${n.sched ? " · " + esc(n.sched.replace(/"/g, "")) : ""}${n.lo || n.hi ? ` · ${esc(n.lo || "?")}–${esc(n.hi || "?")}` : ""}${n.firs && n.firs.length > 1 ? ` · listed for ${esc(n.firs.join(", "))}` : ""}${n.also && n.also.length ? ` · also on ${esc([...new Set(n.also.map(x => (x.from || "page") + " p." + x.page))].join(", "))}` : ""}</p>
    ${fold("ntraw-" + n.id + n.where, `<span class="bf-ft">Original text</span>`, `<pre class="bf-pre">${esc(n.text)}</pre>`, "bf-raw")}
    <p class="bf-srcs">${kindTag("interp")} ${srcBtn(n, (n.srcKind || "Briefing") + " p." + n.page)}</p>`, `bf-nt ${n.pri}`);
}
function notamPane(){
  const N = cur.r.N; if (!N.length) return fold("sec-nt", `<span class="bf-st1">NOTAMs</span>`, `<p class="bf-empty">No NOTAM briefing pages in the package.</p>`, "bf-s");
  const show = nFilter === "rel" ? N.filter(n => n.active && n.pri !== "low") : nFilter === "act" ? N.filter(n => n.active) : N;
  const roles = [["dep", "Departure"], ["enroute", "En route"], ["dest", "Destination"], ["altn", "Alternates"], ["altn2", "Other airports"], ["other", "Other"]], order = {high: 0, medium: 1, low: 2};
  let h = `<p class="bf-sub">${N.length} in the package · ${N.filter(n => n.active).length} in force at your times. Wording made plain by CrewVault: the original is under each one.</p>
    <div class="seg bf-nf" role="radiogroup" aria-label="NOTAMs to show">${[["rel", "Relevant"], ["act", "In force"], ["all", "All"]].map(([k, l]) => `<button type="button" role="radio" data-nf="${k}" aria-checked="${nFilter === k}">${l}</button>`).join("")}</div>`;
  for (const [k, l] of roles){ const L = show.filter(n => n.role === k); if (!L.length) continue;
    h += fold("ntg-" + k, `${pri(worst(L))}<span class="bf-ft">${l}${k !== "enroute" && k !== "other" ? `<small>${esc([...new Set(L.map(n => n.where))].join(", "))}</small>` : ""}</span>${count(L, "NOTAM")}`, L.sort((a, b) => order[a.pri] - order[b.pri]).map(notamCard).join(""), "bf-g"); }
  if (!show.length) h += `<p class="bf-empty">None.</p>`;
  return fold("sec-nt", `<span class="bf-st1">NOTAMs</span><span class="bf-n">${N.filter(n => n.active && n.pri !== "low").length} relevant</span>`, h, "bf-s");
}
function melPane(){
  const M = cur.r.MEL;
  const body = M.length ? M.map((m, i) => fold("mel-" + i, `<span class="bf-pri info">${esc(m.type)}</span><span class="bf-ft">${esc(m.ref)}<small>${esc(m.desc)}</small></span>`,
    `<p>${esc(m.reg)}. Check the approved ${esc(m.type)} for limits, performance and fuel penalties.${cur.r.FU.extraWhy && /MEL|CDL|PENALTY/i.test(cur.r.FU.extraWhy.v) ? " OFP extra fuel: " + esc(cur.r.FU.extraWhy.v.toLowerCase()) + "." : ""}</p><p class="bf-srcs">${srcBtn(m)}</p>`, "bf-g")).join("") + `<p class="bf-how">CrewVault lists what the package shows. It doesn't decide whether the aircraft can be dispatched.</p>`
    : `<p class="bf-empty">No MEL/CDL items listed in the package.</p>`;
  return fold("sec-mel", `<span class="bf-st1">MEL / CDL</span><span class="bf-n">${M.length || "none"}</span>`, body, "bf-s");
}
function altPane(){
  const A = cur.AL; if (!A.length) return "";
  const body = A.map(a => fold("alt-" + a.icao, `${catTag(a.wx && a.wx.cat)}<span class="bf-ft"><b>${esc(a.icao)}</b> ${a.planned ? "Planned alternate" : a.isDest ? "Destination alternate" : "Other alternate"}<small>${a.dist} NM · ${kg(a.fuel)} kg · ${esc(a.time)}</small></span>`,
    `${row("Distance", `${a.dist} NM`)}${row("Fuel", `${kg(a.fuel)} kg`)}${row("Time", esc(a.time))}${row("Level", "FL" + esc(a.fl))}
    ${row("Weather", a.wx ? `${catTag(a.wx.cat)} ${esc(a.wx.words)}` : "—")}
    ${a.rwys ? row("Runways", esc(a.rwys.replace(/\s+\d{4,5}(?=\s|$)/g, "").trim())) : ""}
    ${row("NOTAMs", [a.runway.length && a.runway.length + " runway", a.approach.length && a.approach.length + " approach", a.other.length && a.other.length + " other"].filter(Boolean).join(" · ") || "none relevant")}
    ${a.missing.length ? `<p class="bf-warn">Missing: ${esc(a.missing.join(", "))}</p>` : ""}<p class="bf-srcs">${srcBtn(a.src)}</p>`, "bf-g")).join("")
    + `<p class="bf-how">Side by side for your decision. CrewVault doesn't choose an alternate.</p>`;
  return fold("sec-alt", `<span class="bf-st1">Alternates</span><span class="bf-n">${A.length}</span>`, body, "bf-s");
}

// ---------- Commander's Briefing ----------
function briefingPane(){
  const S = cur.BR, T = cur.texts || {}, R = cur.reviewed || {};
  const done = S.filter(s => R[s.k]).length;
  return `<div class="bf-bh"><span>${done} of ${S.length} reviewed</span><div><button type="button" class="pill" id="bf-regen">Regenerate</button></div></div>
  ${S.map(s => `<div class="card bf-card bf-sec${R[s.k] ? " done" : ""}"><div class="bf-sech"><b>${esc(s.t)}</b>${T[s.k] != null ? kindTag("edited") : ""}<label class="bf-rev"><input type="checkbox" data-rev="${s.k}"${R[s.k] ? " checked" : ""}> Reviewed</label></div>
    <div class="bf-txt" contenteditable="true" data-sec="${s.k}" role="textbox" aria-multiline="true" aria-label="${esc(s.t)}">${esc(T[s.k] != null ? T[s.k] : s.text)}</div></div>`).join("")}
  <div class="card bf-card"><b>Crew notes</b><textarea id="bf-notes" rows="4" placeholder="Your own notes for this flight">${esc(cur.notes || "")}</textarea></div>
  <div class="bf-acts"><button type="button" class="btn-tinted" id="bf-save">Save</button><button type="button" class="btn-tinted" id="bf-pdf">Export PDF</button><button type="button" class="btn-tinted" id="bf-share">Share</button><button type="button" class="btn-plain bf-del" id="bf-del">Delete</button></div>
  <p class="bf-how">Edit any section by tapping its text. Regenerate puts back CrewVault's text and keeps your notes.</p>`;
}
function briefText(){
  const S = cur.BR, T = cur.texts || {};
  return [`COMMANDER'S BRIEFING — ${cur.title}`, ...S.map(s => `\n${s.t.toUpperCase()}\n${T[s.k] != null ? T[s.k] : s.text}`), cur.notes ? `\nCREW NOTES\n${cur.notes}` : "",
    "\nFor information and briefing only. It doesn't replace the OFP, charts, MEL/CDL or official NOTAMs. Made with CrewVault."].filter(Boolean).join("\n");
}
function exportPdf(){
  const P = window.__pdfw; if (!P) return toast("The PDF writer isn't loaded.");
  const fx = t => String(t).replace(/→/g, "->").replace(/•/g, "-").replace(/°\s*/g, "/").replace(/‹/g, "");
  const doc = P.PDF(), C = P.C, S = cur.BR, T = cur.texts || {}, R = cur.reviewed || {}, L = 40, Wd = 515;
  let y = 0;
  const head = first => { doc.page(); doc.fill(0, 0, 595, first ? 70 : 34, C.navy);
    if (first){ doc.icon(L, 14, 40); doc.text("Commander's Briefing", L + 52, 34, 17, {b: 1, c: C.white}); doc.text(cur.title + (cur.r.F.date ? " - " + cur.r.F.date.show : "") + (cur.r.F.reg ? " - " + cur.r.F.reg.v : ""), L + 52, 52, 9.5, {c: C.white}); y = 94; }
    else { doc.text("Commander's Briefing - " + cur.title, L, 22, 9, {b: 1, c: C.white}); y = 56; } };
  const room = h => { if (y + h > 800) head(false); };
  head(true);
  for (const s of S){ const body = T[s.k] != null ? T[s.k] : s.text;
    room(44); doc.fill(L - 6, y - 12, Wd + 12, 18, C.tint); doc.text(s.t.toUpperCase(), L, y, 9.5, {b: 1, c: C.navy}); if (R[s.k]) doc.text("Reviewed", L + Wd, y, 8, {c: C.green, al: "r"}); y += 16;
    for (const line of body.split("\n")){ room(14); y = doc.para(fx(line), L, y, Wd, 9); }
    y += 8; }
  if (cur.notes){ room(44); doc.text("CREW NOTES", L, y, 9.5, {b: 1, c: C.navy}); y += 16; for (const line of cur.notes.split("\n")){ room(14); y = doc.para(line, L, y, Wd, 9); } y += 8; }
  room(40); doc.line(L, y, L + Wd, y); y += 14;
  doc.para("For information and briefing only. It doesn't replace the OFP, the approved charts, the MEL/CDL, official NOTAMs or company procedures, and makes no dispatch decision. Made on this phone with CrewVault.", L, y, Wd, 7.5, {c: C.mute});
  const bytes = doc.bytes(), name = `Briefing ${cur.title.replace(/[^\w -]/g, "").trim()}.pdf`;
  const Cp = window.Capacitor;
  if (Cp && Cp.isNativePlatform && Cp.isNativePlatform()){ let b = ""; for (let i = 0; i < bytes.length; i += 32768) b += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    const args = {b64: btoa(b), name}; Promise.resolve(Cp.Plugins && Cp.Plugins.CVFiles ? Cp.Plugins.CVFiles.sharePdf(args) : Cp.nativePromise("CVFiles", "sharePdf", args)).catch(() => toast("Couldn't share the PDF")); return; }
  const blob = new Blob([bytes], {type: "application/pdf"}), file = typeof File === "function" ? new File([blob], name, {type: "application/pdf"}) : null;
  if (file && matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({files: [file]})){ navigator.share({files: [file], title: name}).catch(e => { if (e && e.name !== "AbortError") P.saveFile(blob, name); }); return; }
  P.saveFile(blob, name);
}
const toast = m => { const s = $("bf-saved"); if (s){ s.textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => { s.textContent = ""; }, 2500); } };

// ---------- The PDF page behind a fact ----------
let pv = null;
async function showPage(docName, page, text){
  if (!pv){ pv = document.createElement("dialog"); pv.className = "bf-pv"; document.body.append(pv);
    pv.addEventListener("click", e => { if (e.target === pv || e.target.closest("[data-x]")) pv.close(); }); }
  pv.innerHTML = `<div class="bf-pvh"><b>${esc(docName)} · page ${page}</b><button type="button" class="pill" data-x>Done</button></div>${text ? `<p class="bf-ex"><span>Read from this line</span><code>${esc(text)}</code></p>` : ""}<div class="bf-pvc"><p class="bf-sub">Opening the page…</p></div>`;
  pv.showModal();
  const f = (cur.files || []).find(f => f.name === docName) || (cur.files || [])[0];
  const box = pv.querySelector(".bf-pvc");
  if (!f || !f.blob){ box.innerHTML = `<p class="bf-sub">The PDF isn't saved with this briefing, so only the line above can be shown.</p>`; return; }
  try {
    if (!window.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "lib/pdf.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
    pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js";
    const d = await pdfjsLib.getDocument({data: await f.blob.arrayBuffer()}).promise, pg = await d.getPage(+page);
    const vp0 = pg.getViewport({scale: 1}), scale = Math.min(3, (Math.min(innerWidth, 900) - 24) / vp0.width * (devicePixelRatio || 1)), vp = pg.getViewport({scale});
    const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height; c.style.width = "100%";
    await pg.render({canvasContext: c.getContext("2d"), viewport: vp}).promise;
    // mark the line the fact came from
    if (text){ const tc = await pg.getTextContent(), key = text.trim().split(/\s+/).slice(0, 3).join(" ");
      const it = tc.items.find(i => key && (i.str.includes(key) || key.startsWith(i.str.trim()) && i.str.trim().length > 3));
      if (it){ const g = c.getContext("2d"), [a, , , dd, e, ff] = pdfjsLib.Util.transform(vp.transform, it.transform);
        g.fillStyle = "rgba(255,214,10,.35)"; g.fillRect(0, ff - Math.abs(dd) - 2, c.width, Math.abs(dd) + 6); } }
    box.innerHTML = ""; box.append(c);
  } catch (e){ box.innerHTML = `<p class="bf-sub">This page couldn't be shown.</p>`; }
}

// ---------- Upload ----------
async function upload(files){
  const st = $("bf-status"); st.hidden = false; st.classList.remove("err");
  const say = m => { st.textContent = m; };
  try {
    if (!files.length) return;
    const docs = [], keep = [];
    for (const f of files){ if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)){ say(`${f.name} isn't a PDF: skipped.`); continue; }
      say(`Reading ${f.name}…`); const d = await B().readPdf(f, m => say(`${f.name}: ${m}`));
      if (docs.some(x => x.hash === d.hash)) d.duplicate = true; else keep.push({name: d.name, blob: f}); docs.push(d); }
    if (!docs.length){ say("No PDF was chosen."); return; }
    say("Checking the figures and NOTAMs…"); await new Promise(r => setTimeout(r, 30));
    cur = {id: "b" + Date.now().toString(36), created: Date.now(), docs, files: keep, edits: {}, notes: "", reviewed: {}, texts: {}};
    compute(); cur.dateShow = cur.r.F.date ? cur.r.F.date.show : ""; await save(); list = await dbAll();
    st.hidden = true; tab = "over"; render(); scrollTo(0, 0);
  } catch (e){ st.classList.add("err"); say(e && e.message ? e.message : "This PDF couldn't be read."); }
}

// ---------- Events ----------
function wire(){
  const v = $("v-brief"); if (!v || v.dataset.on) return; v.dataset.on = 1;
  $("bf-btn").addEventListener("click", () => $("bf-file").click());
  $("bf-file").addEventListener("change", e => { const f = [...e.target.files]; e.target.value = ""; upload(f); });
  v.addEventListener("click", async e => {
    const t = e.target.closest("button,[data-open]"); if (!t) return;
    if (t.dataset.open){ const b = await dbGet(t.dataset.open); if (!b) return; cur = b; compute(); tab = "over"; render(); scrollTo(0, 0); return; }
    if (t.id === "bf-back"){ if (cur) await save(); cur = null; list = await dbAll(); render(); return; }
    if (t.dataset.tab){ tab = t.dataset.tab; render(); return; }
    if (t.dataset.nf){ nFilter = t.dataset.nf; render(); return; }
    if (t.classList.contains("bf-src")){ e.preventDefault(); e.stopPropagation(); showPage(t.dataset.doc, t.dataset.page, t.dataset.text); return; }
    if (t.id === "bf-regen"){ cur.texts = {}; compute(); render(); toast("Regenerated"); return; }
    if (t.id === "bf-save"){ grab(); await save(); toast("Saved on this phone"); return; }
    if (t.id === "bf-pdf"){ grab(); await save(); exportPdf(); return; }
    if (t.id === "bf-share"){ grab(); await save(); const text = briefText();
      try { if (navigator.share) await navigator.share({title: "Briefing " + cur.title, text}); else { await navigator.clipboard.writeText(text); toast("Copied"); } } catch (x){} return; }
    if (t.id === "bf-del"){ if (!confirm("Delete this briefing and its PDF from this phone?")) return; await dbDel(cur.id); cur = null; list = await dbAll(); render(); return; }
  });
  v.addEventListener("change", async e => { const c = e.target.closest("[data-rev]"); if (!c) return; cur.reviewed = {...cur.reviewed, [c.dataset.rev]: c.checked};
    cur.reviewedAll = cur.BR.every(s => cur.reviewed[s.k]); await save(); c.closest(".bf-sec").classList.toggle("done", c.checked); const h = v.querySelector(".bf-bh span"); if (h) h.textContent = `${cur.BR.filter(s => cur.reviewed[s.k]).length} of ${cur.BR.length} reviewed`; });
  v.addEventListener("toggle", e => { const d = e.target; if (d.matches && d.matches("details.bf-f[data-k]")) d.open ? OPEN.add(d.dataset.k) : OPEN.delete(d.dataset.k); }, true);
  v.addEventListener("focusout", e => { if (e.target.matches("[data-sec],#bf-notes")){ grab(); save(); } });
  v.addEventListener("submit", async e => { e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
    if (f.id === "bf-shear"){ cur.shear = d.v ? {v: d.v.replace(/\D/g, ""), at: d.at.toUpperCase().trim()} : null; }
    if (f.id === "bf-edit"){ const F = cur.r.F, E = {};
      for (const [k, val] of Object.entries(d)){ const s = val.trim(); if (!s) continue;
        const orig = F[k] ? (k === "etd" || k === "eta" ? F[k].show.replace("Z", "") : Array.isArray(F[k].v) ? F[k].v.join(" ") : String(F[k].v)) : "";
        if (s === orig) continue;
        if (k === "etd" || k === "eta"){ const m = s.match(/^(\d{2}):?(\d{2})$/); if (!m) continue; const base = F.date ? F.date.v : F.etd ? Math.floor(F.etd.v / 864e5) * 864e5 : Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
          let t = base + (+m[1] * 60 + +m[2]) * 6e4; if (k === "eta" && (E.etd || (F.etd && F.etd.v)) && t < (E.etd || F.etd.v)) t += 864e5; E[k] = t; }
        else if (k === "fl") E.fl = +s.replace(/\D/g, ""); else E[k] = s.toUpperCase(); }
      cur.edits = E; }
    compute(); await save(); render(); toast("Saved"); });
}
function grab(){ if (!cur) return; const T = {...(cur.texts || {})};
  document.querySelectorAll("#v-brief [data-sec]").forEach(el => { const s = cur.BR.find(x => x.k === el.dataset.sec), t = el.innerText.replace(/\n{3,}/g, "\n\n").trim(); if (s && t !== s.text.trim()) T[s.k] = t; else delete T[s.k]; });
  cur.texts = T; const n = $("bf-notes"); if (n) cur.notes = n.value; }

async function onRoute(){
  if (location.hash !== "#brief") return; wire();
  try { list = await dbAll(); } catch (e){ list = []; }
  render();
}
// Home: a shortcut beside Flight & Leave Swap
function homeShortcut(){
  const g = document.querySelector(".shortcuts"); if (!g || document.getElementById("sc-brief")) return;
  if (g.classList.contains("sc4")){ g.classList.remove("sc4"); g.classList.add("sc5"); }
  g.insertAdjacentHTML("beforeend", `<a class="shortcut" id="sc-brief" href="#brief"><svg aria-hidden="true"><use href="#i-brief"/></svg><span>Flight Briefing</span></a>`);
}
homeShortcut();
addEventListener("hashchange", onRoute);
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onRoute); else onRoute();
window.__brief = {render, fromPages: async docs => { cur = {id: "b" + Date.now().toString(36), created: Date.now(), docs, files: [], edits: {}, notes: "", reviewed: {}, texts: {}}; compute(); cur.dateShow = cur.r.F.date ? cur.r.F.date.show : ""; await save(); tab = "over"; render(); }};
})();
