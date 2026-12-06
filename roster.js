// Import from a CAE Crew Access "Schedule Summary" PDF.
// The file is read on the device only; nothing is uploaded or stored.
(() => {
const $ = id => document.getElementById(id);
const MON = {January:0,February:1,March:2,April:3,May:4,June:5,July:6,August:7,September:8,October:9,November:10,December:11};
const DATE = /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/;
const TIME = /(\d{1,2})\s*:\s*(\d{2})\s*-\s*(\d{1,2})\s*:\s*(\d{2})(\s*\+\s*1)?/;
const CATS = {block:"Block", sod:"SOD", trg:"Training", lay:"Layover"};
// AIX pay rules: flights (including OB) and simulator duties count as block hours;
// deadhead (DHP/DH) counts as SOD hours; any flight with training planned on it
// (whatever role it shows, since roles can be wrong) and instructor simulator duties also count towards the training allowance; hotels away from base are layovers.
function rules(ev){
  for (const e of ev){
    const dh = /^DH/.test(e.role || ""), sim = /SIM/i.test(e.name) || (e.codes || []).some(c => /SIM|FFS/i.test(c));
    if (e.kind === "hotel") e.f = {lay: e.cat === "lay"};
    else if (e.kind === "flight") e.f = {block: !dh, sod: dh, trg: !dh && (e.instr || !!e.trn || (e.codes || []).length > 0)};
    else e.f = {block: sim, trg: e.instr};
  }
  return ev;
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
    const instr = /\binstructor\b/i.test(rest), trn = /\b(trainee|training|check|LIFUS|line\s*training)\b/i.test(rest.replace(/Flight\s*Time.*/i, ""));
    const route = rest.match(/\b([A-Z]{3})\s*-\s*([A-Z]{3})\b/);
    const role = route ? ((rest.slice(route.index + route[0].length).match(/^\s+([A-Z]{2,3})\b/) || [])[1] || "") : "";
    const e = {date, name, stn, instr, trn, role, codes: [], route: route ? route[1] + "–" + route[2] : "", time: `${t[1]}:${t[2]}–${t[3]}:${t[4]}${t[5] ? " +1" : ""}`};
    if (ft){ e.kind = "flight"; e.mins = +ft[1]*60 + +ft[2]; e.cat = "block"; }
    else if (/^Ground\b/i.test(name)){ e.kind = "ground"; e.mins = mins; e.cat = instr ? "trg" : "none"; }
    else if (/^Hotel\b/i.test(name)){ e.kind = "hotel"; e.mins = 0; e.cat = "lay"; }
    else continue;
    e.id = ev.length; ev.push(e);
  }
  const base = Object.entries(bases).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const e of ev) if (e.kind === "hotel" && e.stn === base) e.cat = "none";
  return ev;
}

// Crew Access calendar export (.ics). Times inside are UTC; dates shown are local.
const MON3 = {Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
function parseICS(text){
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const ev = [], unread = [], raw = [];
  // A flight line: optional airline code, number, times (with optional A/E marks or +days), route, role.
  const FL = /^(?:([A-Z]{2})\s?)?(\d{1,4}[A-Z]?)\s+(\d{1,2}):(\d{2})[A-Z]?\s+(\d{1,2}):(\d{2})[A-Z]?(?:\s*\/?\+(\d))?\s+([A-Z]{3})\s*(?:-|–|→)\s*([A-Z]{3})\b\s*([A-Z]{2,3})?/;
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
      const tr = l.match(/^trainings:\s*(?:\d{1,2}:\d{2}\s+\d{1,2}:\d{2}\s+)?([A-Z0-9_\-]+)(?:\s+(instructor)\b)?/i);
      const extra = !tr && last && l.match(/^\d{1,2}:\d{2}\s+\d{1,2}:\d{2}\s+([A-Z0-9_\-]+)(?:\s+(instructor)\b)?/i);
      if ((tr || extra) && last){ const m = tr || extra; if (m[2]) last.instr = true; if (!last.codes.includes(m[1])) last.codes.push(m[1]); continue; }
      const f = l.match(FL);
      if (!f && /\b[A-Z]{3}\s*(?:-|–|→)\s*[A-Z]{3}\b/.test(l) && /\d{1,2}:\d{2}/.test(l)) unread.push(sum + " | " + l);
      if (f){
        let mins = (+f[5]*60 + +f[6]) - (+f[3]*60 + +f[4]) + (f[7] ? 1440 * +f[7] : 0);
        if (mins < 0) mins += 1440;
        last = {start: at(+f[3], +f[4]), kind:"flight", name:(f[1] || "IX") + f[2], route: f[8] + "–" + f[9], role: f[10] || "", mins, instr:false, codes:[], stn: f[8], cat:"block"};
        ev.push(last); continue;
      }
      const t = l.match(/^(\S+)\s+(\d{1,2}):(\d{2})\s+(\d{1,2}):(\d{2})(?:\/\+(\d))?\s*(.*)$/);
      if (!t) continue;
      const start = at(+t[2], +t[3]);
      let mins = (+t[4]*60 + +t[5]) - (+t[2]*60 + +t[3]) + (t[6] ? 1440 * +t[6] : 0);
      if (mins < 0) mins += 1440;
      const rest = t[7], route = rest.match(/^([A-Z]{3})\s*-\s*([A-Z]{3})\s*([A-Z]{2,3})?/);
      last = null;
      if (/^\d{2,4}[A-Z]?$/.test(t[1]) && route){
        last = {start, kind:"flight", name:"IX" + t[1], route: route[1] + "–" + route[2], role: route[3] || "", mins, instr:false, codes:[], stn: route[1]};
        last.cat = "block";
      } else if (/^Ground$/i.test(t[1])){
        last = {start, kind:"ground", name:"Ground (" + (((rest.match(/\b([A-Z][A-Z0-9_]*DUTY|[A-Z][A-Z0-9_]{2,})\s*$/) || [])[1]) || "GROUND") + ")", route:"", role:"", mins, instr:false, codes:[], stn:(rest.match(/^[A-Z]{3}/) || [""])[0]};
      } else if (/^Hotel$/i.test(t[1])){
        last = {start, kind:"hotel", name:"Hotel", route:"", role:"", mins:0, instr:false, codes:[], stn:(sum.match(/\(([A-Z]{3})\)/) || [, ""])[1], cat:"lay"};
      }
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
  ev.forEach((e, i) => { e.id = i; e.date = new Date(e.start.getFullYear(), e.start.getMonth(), e.start.getDate()); if (e.kind === "ground") e.cat = e.instr ? "trg" : "none"; });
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
    const date = new Date(st.getFullYear(), st.getMonth(), st.getDate());
    const instr = /\binstructor\b/i.test(all);
    const pos = (desc.match(/Position:\s*([A-Z]{2,4})\b/i) || [])[1] || "";
    const dh = /^DH/i.test(pos) || /\b(DHP|DH|DEADHEAD|POSITIONING)\b/i.test(sum);
    const sby = /\b(T?SBY\d*|STANDBY|RESERVE)\b/i.test(all);
    const RT = /\b([A-Z]{3})\s*(?:-|–|→|to)\s*([A-Z]{3})\b/;
    const rt = sum.match(RT) || all.match(RT);
    const fnum = ((desc.match(/Flight Number:\s*([A-Z0-9]{2}\s?\d{1,4}[A-Z]?)/i) || [])[1] || (sum.match(/\b([A-Z]{2}\s?\d{2,4}[A-Z]?|\d{3,4})\b/) || [])[1] || "").replace(/\s/g, "");
    const codes = [...desc.matchAll(/Training Code:\s*([A-Z0-9_\-]+)/gi)].map(m => m[1]);
    let e = null;
    if (/\b(hotel|layover)\b/i.test(sum)) e = {kind:"hotel", name:"Hotel", mins:0, cat:"lay"};
    else if (sby || /\b(check.?in|check.?out|leave|day off|off|w-off|report|release)\b/i.test(sum)) e = null;
    else if (rt && (fnum || /\bflight\b/i.test(sum)) && !/\b(SIM|TRAINING|GROUND)\b/i.test(sum))
      e = {kind:"flight", name: fnum || "Flight", route:rt[1] + "–" + rt[2], role: dh ? (pos || "DHP") : pos, mins, cat:"block", instr: instr && !dh};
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
    const t = l.match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})\s+LT\s+(.*)$/);
    if (!t) continue;
    const s0 = +t[1]*60 + +t[2]; let mins = (+t[3]*60 + +t[4]) - s0; if (mins < 0) mins += 1440;
    const date = new Date(day[0], day[1], day[2] + (s0 < dutyStart ? 1 : 0));
    const rest = t[5]; last = null;
    const f = rest.match(/^([A-Z0-9]{2}\d{1,4}[A-Z]?)\b.*?([A-Z]{3})\s*→\s*([A-Z]{3})\b(.*?)(\d{1,2}):(\d{2}):\d{2}\s*$/);
    if (f){
      const dh = /\b(DHP|DH|DEADHEAD|POSITIONING)\b/i.test(rest);
      last = {date, kind:"flight", name:f[1], route:f[2] + "–" + f[3], role: dh ? "DHP" : "", mins: +f[5]*60 + +f[6], instr:false, codes:[], stn:f[2], cat:"block"};
    } else if (/^TRAINING\b/i.test(rest)){
      const code = (rest.match(/·\s*([A-Z][A-Z0-9_]+)\s*·/) || [, "TRAINING"])[1];
      last = {date, kind:"ground", name:"Ground (" + code + ")", route:"", role:"", mins, instr: /SIM/i.test(code), assumed:true, codes:[], stn:""};
    } else if (/^HOTEL\b/i.test(rest)){
      last = {date, kind:"hotel", name:"Hotel", route:"", role:"", mins:0, instr:false, codes:[], stn:"", cat:"lay"};
    }
    if (last) ev.push(last);
  }
  ev.forEach((e, i) => e.id = i);
  ev.source = "airroster";
  return ev;
}

const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const hm = m => `${Math.floor(m/60)}:${String(Math.round(m%60)).padStart(2,"0")}`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtD = d => d.toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"});

// Calendar feeds only show recent and upcoming days, so keep earlier days on this device.
// Anything newer than the start of a fresh import comes from that import.
const HIST_KEY = "srcdr-hist";
function mergeHistory(fresh){
  if (!fresh.length) return fresh;
  const first = Math.min(...fresh.map(e => +e.date)), cutoff = Date.now() - 400 * 864e5;
  let old = [];
  try { old = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){}
  old = old.map(o => Object.assign(o, {date: new Date(o.date), start: o.start ? new Date(o.start) : undefined}))
           .filter(o => +o.date < first && +o.date > cutoff);
  const all = [...old, ...fresh].sort((a, b) => (a.start || a.date) - (b.start || b.date));
  try { localStorage.setItem(HIST_KEY, JSON.stringify(all.map(({f, id, ...r}) => r))); } catch(e){}
  all.forEach((e, i) => e.id = i);
  all.kept = old.length; all.unread = fresh.unread; all.raw = fresh.raw; all.source = fresh.source;
  return all;
}
const keptNote = () => events.kept ? ` Includes ${events.kept} earlier ${events.kept === 1 ? "item" : "items"} saved on this phone from previous imports.` : "";

// If some flying duties couldn't be read, offer to copy their text for support.
function diag(){
  const u = (events && events.unread) || [], r = (events && events.raw) || [];
  $("rdiag").hidden = !u.length && !r.length;
  $("rdiagmsg").style.color = u.length ? "var(--pink)" : "";
  $("rdiagmsg").textContent = u.length
    ? `${u.length} flight ${u.length === 1 ? "line" : "lines"} couldn't be read, so some flights are missing above. Tap Copy details and send them to Claude to fix it.`
    : "If any flights look wrong, tap Copy details and send them to Claude. It copies the roster entries, not your calendar link.";
  $("rdiagtext").value = "UNREAD\n" + (u.join("\n") || "none") + "\n\n====\n\n" + r.join("\n\n----\n\n");
  $("rdiagcopy").textContent = "Copy details";
}
function inRange(){
  const f = $("rfrom").value, t = $("rto").value;
  return events.filter(e => { const k = ymd(e.date); return (!f || k >= f) && (!t || k <= t); });
}
function totals(list){
  const s = {block:0, sod:0, trg:0, lay:0, sim:0};
  for (const e of list){
    if (e.f.lay) s.lay++;
    for (const k of ["block", "sod", "trg"]) if (e.f[k]) s[k] += e.mins;
    if (e.kind === "ground" && e.f.block) s.sim += e.mins; // simulator duties counted as block
  }
  return s;
}
function render(){
  const list = inRange();
  $("rout").hidden = !events.length;
  if (!events.length) return;
  const s = totals(list);
  $("rtot").innerHTML = [["Block hours", hm(s.block)], ["Sim hours", hm(s.sim)], ["SOD hours", hm(s.sod)], ["Training hours", hm(s.trg)], ["Layovers", s.lay]]
    .map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join("");
  $("rtb").innerHTML = list.length ? list.map(e => {
    const what = e.kind === "flight" ? `${esc(e.name)} ${esc(e.route)}${e.role ? " · " + esc(e.role) : ""}${e.instr ? " · Instructor" : (e.trn || (e.codes && e.codes.length)) ? " · Training" : ""}`
      : e.kind === "hotel" ? `Hotel ${esc(e.stn)}` : `${esc(e.name)}${e.instr ? (e.assumed ? " · instructor?" : " · instructor") : ""}`;
    const codes = e.codes && e.codes.length ? `<br><small>${esc(e.codes.join(", "))}</small>` : "";
    const opts = (e.kind === "hotel" ? ["lay"] : ["block", "sod", "trg"])
      .map(c => `<label class="chk"><input type="checkbox" data-id="${e.id}" data-k="${c}"${e.f[c] ? " checked" : ""}>${CATS[c]}</label>`).join("");
    return `<tr><td>${esc(fmtD(e.date))}</td><td>${what}${codes}</td><td class="n">${e.kind === "hotel" ? "1 night" : hm(e.mins)}</td><td><div class="chks">${opts}</div></td></tr>`;
  }).join("") : `<tr><td colspan="4">Nothing on the roster between these dates.</td></tr>`;
}

function finish(lines, what){
    if (events.length) events = rules(mergeHistory(events));
    if (!events.length && /\bMonday\b[\s\S]*\bSunday\b/.test(lines.join("\n"))){ $("rmsg").textContent = "This is the month calendar view, which doesn't show flight times or which simulator duties you instructed. In Crew Access, download the Schedule Summary PDF or the calendar (.ics) file instead."; render(); return; }
    if (!events.length){ $("rmsg").textContent = what === "paste" ? "No flights, simulator duties or hotels were found in what you pasted. Open the Schedule Summary in Crew Access, select all of it, copy, and try again." : "No flights, simulator duties or hotels were found. Is this the Schedule Summary PDF or calendar (.ics) file from Crew Access?"; render(); return; }
    $("rfrom").value = ymd(events[0].date); $("rto").value = ymd(events[events.length-1].date);
    $("rmsg").textContent = `Found ${events.length} items from ${fmtD(events[0].date)} to ${fmtD(events[events.length-1].date)}. Check what each one counts as, then tap the button.` + keptNote() +
      (events.source === "airroster" ? " AirRoster doesn't show which duties you instructed: simulator duties are ticked as Training, so untick any you didn't instruct, and tick Training on any flight with training planned on it." : "");
  render(); diag();
}
async function load(file){
  $("rmsg").textContent = "Reading your roster…";
  try{
    const head = await file.slice(0, 64).text();
    let lines = [];
    if (/BEGIN:VCALENDAR/.test(head) || /\.ics$/i.test(file.name)) events = rules(readICS(await file.text()));
    else { lines = await pdfLines(await file.arrayBuffer()); events = rules(/AirRoster/.test(lines.join(" ")) ? parseAR(lines) : parse(lines)); }
    finish(lines, "file");
  } catch(err){ events = []; $("rmsg").textContent = "Could not read this file. " + (err.message || ""); render(); }
}
// Calendar subscription link (from Crew Access "Apple Calendar" or another roster app).
// The link is kept on this device only.
const LINK_KEY = "srcdr-callink";
const RELAY_KEY = "srcdr-relay";
const getLink = () => { try { return localStorage.getItem(LINK_KEY) || ""; } catch(e){ return ""; } };
const DEFAULT_RELAY = "https://roster-relay.sanjay7dudi.workers.dev";
const ownRelay = () => { try { return localStorage.getItem(RELAY_KEY) || ""; } catch(e){ return ""; } };
const getRelay = () => ownRelay() || DEFAULT_RELAY;
function showLink(){
  const l = getLink();
  $("rsync").hidden = !l;
  $("rlinkstate").textContent = l ? "A calendar link is saved on this device." : "No calendar link saved yet.";
  $("rlinkdel").hidden = !l;
  const own = ownRelay();
  $("rrelaystate").textContent = own ? "Your own relay address is saved on this device." : "Using the built-in relay. You don't need to enter anything here.";
  $("rrelaydel").hidden = !own;
}
function monthDefaults(){
  if ($("rfrom").value && $("rto").value) return;
  const n = new Date(), a = new Date(n.getFullYear(), n.getMonth(), 1), b = new Date(n.getFullYear(), n.getMonth() + 1, 0);
  $("rfrom").value = ymd(a); $("rto").value = ymd(b);
}
async function sync(){
  const link = getLink(); if (!link) return;
  $("rmsg").textContent = "Fetching your roster…";
  let text;
  try {
    const direct = link.replace(/^webcals?:\/\//i, "https://"), relay = getRelay();
    const url = relay ? relay.replace(/\/+$/, "") + "/?url=" + encodeURIComponent(direct) : direct;
    const r = await fetch(url, {cache: "no-store"});
    if (!r.ok) throw new Error((await r.text().catch(() => "")) || "HTTP " + r.status);
    text = await r.text();
  } catch(err){
    $("rmsg").textContent = navigator.onLine === false ? "You're offline. Connect to the internet and try again."
      : getRelay() ? "The relay couldn't fetch your calendar. " + (err && err.message && !/fetch|network|load/i.test(err.message) ? err.message + ". " : "") + "Check the calendar link (copy it again from Crew Access or AirRoster)."
      : "The app couldn't read this calendar link. The roster system doesn't allow other websites to read it directly. Add a relay address below, or use Paste roster or Choose file instead.";
    return;
  }
  if (!/BEGIN:VCALENDAR/.test(text)){ $("rmsg").textContent = "That link didn't return a calendar. Check it's the calendar subscription link, not a web page."; return; }
  events = rules(readICS(text));
  if (!events.length){ $("rmsg").textContent = "The calendar was read, but no flights, simulator duties or hotels were recognised in it."; render(); diag(); return; }
  events = rules(mergeHistory(events));
  monthDefaults();
  const n = inRange().length;
  $("rmsg").textContent = `Updated from your calendar link: ${events.length} items from ${fmtD(events[0].date)} to ${fmtD(events[events.length-1].date)}, ${n} between your dates. Check the ticks, then tap the button.` + keptNote();
  render(); diag();
}

// Text copied from the Crew Access Schedule Summary page (or a whole .ics file's text).
function loadText(text){
  text = String(text || "");
  if (!text.trim()){ $("rmsg").textContent = "Nothing to read yet. Copy your roster in Crew Access first."; return; }
  if (/BEGIN:VCALENDAR/.test(text)){ events = rules(readICS(text)); finish([], "paste"); return; }
  const lines = text.replace(/\u00a0/g, " ").split(/\r?\n/).map(l => l.replace(/[\t ]+/g, " ").replace(/[–—−]/g, "-").trim()).filter(Boolean);
  events = rules(/AirRoster/.test(text) ? parseAR(lines) : parse(lines)); finish(lines, "paste");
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
$("rtb").addEventListener("change", e => { const id = e.target.dataset.id; if (id != null){ events[+id].f[e.target.dataset.k] = e.target.checked; render(); } });
$("rapply").addEventListener("click", apply);
$("rpaste").addEventListener("click", async () => {
  try { const t = await navigator.clipboard.readText(); if (t && t.trim()){ $("rtext").value = ""; loadText(t); return; } } catch(e){}
  $("rpbox").open = true; $("rtext").focus();
  $("rmsg").textContent = "Paste your roster into the box below, then tap Read pasted roster.";
});
$("rread").addEventListener("click", () => loadText($("rtext").value));
$("rsync").addEventListener("click", sync);
$("rdiagcopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("rdiagtext").value); $("rdiagcopy").textContent = "Copied"; }
  catch(e){ $("rdiagtext").hidden = false; $("rdiagtext").select(); $("rdiagmsg").textContent = "Select the text below and copy it."; }
});
$("rlinksave").addEventListener("click", () => {
  const v = $("rlink").value.trim();
  if (!/^(webcals?|https?):\/\/\S+$/i.test(v)){ $("rmsg").textContent = "That doesn't look like a link. It should start with webcal:// or https://"; return; }
  try { localStorage.setItem(LINK_KEY, v); } catch(e){ $("rmsg").textContent = "This phone wouldn't save the link."; return; }
  $("rlink").value = ""; showLink(); sync();
});
$("rrelaysave").addEventListener("click", () => {
  const v = $("rrelay").value.trim();
  if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(v)){ $("rmsg").textContent = "The relay address should start with https://"; return; }
  try { localStorage.setItem(RELAY_KEY, v); } catch(e){ $("rmsg").textContent = "This phone wouldn't save the address."; return; }
  $("rrelay").value = ""; showLink(); if (getLink()) sync(); else $("rmsg").textContent = "Relay saved. Now save your calendar link.";
});
$("rrelaydel").addEventListener("click", () => { try { localStorage.removeItem(RELAY_KEY); } catch(e){} showLink(); $("rmsg").textContent = "Your relay address was removed. The built-in relay is used again."; });
$("rlinkdel").addEventListener("click", () => { try { localStorage.removeItem(LINK_KEY); localStorage.removeItem(HIST_KEY); } catch(e){} showLink(); $("rmsg").textContent = "Calendar link removed from this device."; });
showLink();
window.__roster = {parse, parseICS, parseGenericICS, parseAR, loadText}; // for testing
})();
