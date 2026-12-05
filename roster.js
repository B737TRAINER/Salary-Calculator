// Import from a CAE Crew Access "Schedule Summary" PDF.
// The file is read on the device only; nothing is uploaded or stored.
(() => {
const $ = id => document.getElementById(id);
const MON = {January:0,February:1,March:2,April:3,May:4,June:5,July:6,August:7,September:8,October:9,November:10,December:11};
const DATE = /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/;
const TIME = /(\d{1,2})\s*:\s*(\d{2})\s*-\s*(\d{1,2})\s*:\s*(\d{2})(\s*\+\s*1)?/;
const CATS = {block:"Block hours", sod:"SOD hours", trg:"Training hours", lay:"Layover", none:"Not counted"};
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
  const out = [];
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
    for (const r of rows){ r.items.sort((a, b) => a.x - b.x); out.push(r.items.map(i => i.s).join("  ").replace(/\s+/g, " ").trim()); }
  }
  return out;
}

function parse(lines){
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
    if (/^Report\b/i.test(name)){ bases[stn] = (bases[stn] || 0) + 1; continue; }
    const ft = l.match(/Flight\s*Time:?\s*(\d+)\s*:\s*(\d{2})/i);
    const instr = /\binstructor\b/i.test(rest);
    const route = rest.match(/\b([A-Z]{3})\s*-\s*([A-Z]{3})\b/);
    const role = route ? ((rest.slice(route.index + route[0].length).match(/^\s+([A-Z]{2,3})\b/) || [])[1] || "") : "";
    const e = {date, name, stn, instr, role, route: route ? route[1] + "–" + route[2] : "", time: `${t[1]}:${t[2]}–${t[3]}:${t[4]}${t[5] ? " +1" : ""}`};
    if (ft){ e.kind = "flight"; e.mins = +ft[1]*60 + +ft[2]; e.cat = role === "DH" ? "sod" : "block"; }
    else if (/^Ground\b/i.test(name)){ e.kind = "ground"; e.mins = mins; e.cat = instr ? "trg" : "none"; }
    else if (/^Hotel\b/i.test(name)){ e.kind = "hotel"; e.mins = 0; e.cat = "lay"; }
    else continue;
    e.id = ev.length; ev.push(e);
  }
  const base = Object.entries(bases).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const e of ev) if (e.kind === "hotel" && e.stn === base) e.cat = "none";
  return ev;
}

const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const hm = m => `${Math.floor(m/60)}:${String(Math.round(m%60)).padStart(2,"0")}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtD = d => d.toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"});

function inRange(){
  const f = $("rfrom").value, t = $("rto").value;
  return events.filter(e => { const k = ymd(e.date); return (!f || k >= f) && (!t || k <= t); });
}
function totals(list){
  const s = {block:0, sod:0, trg:0, lay:0};
  for (const e of list){ if (e.cat === "lay") s.lay++; else if (s[e.cat] !== undefined) s[e.cat] += e.mins; }
  return s;
}
function render(){
  const list = inRange();
  $("rout").hidden = !events.length;
  if (!events.length) return;
  const s = totals(list);
  $("rtot").innerHTML = [["Block hours", hm(s.block)], ["SOD hours", hm(s.sod)], ["Training hours", hm(s.trg)], ["Layovers", s.lay]]
    .map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join("");
  $("rtb").innerHTML = list.length ? list.map(e => {
    const what = e.kind === "flight" ? `${esc(e.name)} ${esc(e.route)}${e.role ? " · " + esc(e.role) : ""}${e.instr ? " · Instructor" : ""}`
      : e.kind === "hotel" ? `Hotel ${esc(e.stn)}` : `${esc(e.name)}${e.instr ? " · instructor" : ""}`;
    const opts = (e.kind === "hotel" ? ["lay", "none"] : ["block", "sod", "trg", "none"])
      .map(c => `<option value="${c}"${c === e.cat ? " selected" : ""}>${CATS[c]}</option>`).join("");
    return `<tr><td>${esc(fmtD(e.date))}</td><td>${what}</td><td class="n">${e.kind === "hotel" ? "1 night" : hm(e.mins)}</td><td><select data-id="${e.id}" aria-label="Counts as">${opts}</select></td></tr>`;
  }).join("") : `<tr><td colspan="4">Nothing on the roster between these dates.</td></tr>`;
}

async function load(file){
  $("rmsg").textContent = "Reading your roster…";
  try{
    events = parse(await pdfLines(await file.arrayBuffer()));
    if (!events.length){ $("rmsg").textContent = "No flights, simulator duties or hotels were found. Is this the Schedule Summary PDF from Crew Access?"; render(); return; }
    $("rfrom").value = ymd(events[0].date); $("rto").value = ymd(events[events.length-1].date);
    $("rmsg").textContent = `Found ${events.length} items from ${fmtD(events[0].date)} to ${fmtD(events[events.length-1].date)}. Check what each one counts as, then tap the button.`;
  } catch(err){ events = []; $("rmsg").textContent = "Could not read this file. " + (err.message || ""); }
  render();
}

function apply(){
  const s = totals(inRange());
  const set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new Event("input", {bubbles:true})); };
  set("bh", +(s.block/60).toFixed(2)); set("sod", +(s.sod/60).toFixed(2)); set("trh", +(s.trg/60).toFixed(2)); set("lay", s.lay);
  $("rmsg").textContent = "Done. The calculator now uses these hours.";
  $("bh").scrollIntoView({behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center"});
}

$("rf").addEventListener("change", e => { const f = e.target.files[0]; if (f) load(f); e.target.value = ""; });
$("rfrom").addEventListener("change", render);
$("rto").addEventListener("change", render);
$("rtb").addEventListener("change", e => { const id = e.target.dataset.id; if (id != null){ events[+id].cat = e.target.value; render(); } });
$("rapply").addEventListener("click", apply);
window.__roster = {parse}; // for testing
})();
