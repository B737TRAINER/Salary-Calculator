// Documents: licences, medical, ratings, checks, training and travel documents with their expiry dates.
// Kept on this phone (and in the encrypted backup when signed in). No pictures or files are taken: only names and dates.
(function(){
"use strict";
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KEY = "cv-docs", DAY = 864e5;
const TYPES = [
  ["licence", "Licence", ["ATPL", "CPL", "FRTOL / RTR (A)"]],
  ["medical", "Medical", ["Class 1 medical", "Class 2 medical"]],
  ["rating", "Ratings and endorsements", ["IR", "Type rating", "ELP (English)"]],
  ["check", "Checks", ["PPC / LPC", "OPC", "Line check", "Route check"]],
  ["training", "Training", ["CRM", "DGR", "SEP", "AVSEC", "First aid", "Recurrent ground"]],
  ["travel", "Travel and ID", ["Passport", "Visa", "Airport entry pass", "Company ID"]],
  ["other", "Other", []]];
const TNAME = Object.fromEntries(TYPES.map(t => [t[0], t[1]]));
const VALID = [[0, "Not set"], [6, "6 months"], [12, "1 year"], [24, "2 years"], [36, "3 years"], [60, "5 years"], [120, "10 years"]];
const WARN = [30, 60, 90];

const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a : []; } catch(e){ return []; } };
const store = a => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch(e){} };
const two = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const parse = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const nice = s => { const d = parse(s); return d ? d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}) : ""; };
// Expiry from the date it was done: n months on (the day before), or to the end of that month.
function addValid(done, months, eom){
  const d = parse(done); if (!d || !months) return "";
  if (eom) return iso(new Date(d.getFullYear(), d.getMonth() + months + 1, 0));
  return iso(new Date(d.getFullYear(), d.getMonth() + months, d.getDate() - 1));
}
// Status of one item: days left, and how urgent.
function status(o, now = today()){
  const e = parse(o.expires); if (!e) return {k: "none", days: null, txt: "No expiry"};
  const days = Math.round((e - now) / DAY), warn = o.warn || 60;
  const k = days < 0 ? "exp" : days <= warn ? "due" : "ok";
  return {k, days, txt: left(days)};
}
function left(d){
  if (d < 0){ const a = -d; return a === 1 ? "Expired yesterday" : a < 60 ? `Expired ${a} days ago` : `Expired ${Math.round(a / 30.4)} months ago`; }
  if (d === 0) return "Expires today";
  if (d === 1) return "1 day left";
  if (d < 60) return `${d} days left`;
  if (d < 730) return `${Math.round(d / 30.4)} months left`;
  return `${Math.floor(d / 365.25)} years left`;
}
// Icons for the Vault rows, in CrewVault's line style
const G = p => `<g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</g>`;
const DICON = {
  licence: G('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h4M14.5 13.5h3"/>'),
  medical: G('<path d="M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M12 10.5v4M10 12.5h4"/>'),
  rating: G('<path d="M12 3.5 3.5 8 12 12.5 20.5 8zM3.5 12 12 16.5 20.5 12M3.5 16 12 20.5 20.5 16"/>'),
  check: G('<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.5 2.5 5-5.3"/>'),
  training: G('<path d="M12 4 2 9l10 5 10-5-10-5zM6 11.2V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.8"/>'),
  travel: G('<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10.5" r="3.3"/><path d="M8.7 10.5h6.6M12 7.2c-1.2 1.6-1.2 5 0 6.6M12 7.2c1.2 1.6 1.2 5 0 6.6M9 17h6"/>'),
  other: G('<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>')
};
const BADGE = {exp: "Expired", due: "Due soon", ok: "Valid", none: ""};
const sortKey = o => o.expires || "9999";

// ---------- The Documents page ----------
function render(){
  const box = $("docs-list"); if (!box) return;
  const a = load(), now = today(), n = {exp: 0, due: 0, ok: 0};
  a.forEach(o => { const s = status(o, now).k; if (n[s] != null) n[s]++; });
  $("docs-sum").hidden = !a.length; $("docs-empty").hidden = !!a.length;
  $("docs-sum").innerHTML = [["exp", "Expired"], ["due", "Due soon"], ["ok", "Valid"]].map(([k, l]) =>
    `<div class="dc-stat dc-${k}"><b class="num">${n[k]}</b><span>${l}</span></div>`).join("");
  box.innerHTML = TYPES.map(([t, name]) => {
    const g = a.filter(o => (TNAME[o.type] ? o.type : "other") === t).sort((x, y) => sortKey(x).localeCompare(sortKey(y)));
    if (!g.length) return "";
    return `<h2 class="group-h">${esc(name)}</h2><div class="list">` + g.map(o => {
      const s = status(o, now);
      const sub = o.expires ? `${s.days < 0 ? "Expired" : "Expires"} ${nice(o.expires)}` : "No expiry";
      const sub2 = o.expires ? `${s.days < 0 ? "Expired" : "Valid till"} ${nice(o.expires)}` : "No expiry";
      const cap = s.k === "ok" ? "Valid" : s.k === "exp" ? "Expired" : s.k === "due" ? s.txt.replace(" left", " left") : "";
      return `<button type="button" class="row link dc-row" data-doc="${esc(o.id)}"><span class="dc-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${DICON[TNAME[o.type] ? o.type : "other"] || DICON.other}</svg></span>` +
        `<span class="row-main"><span>${esc(o.name)}</span><small>${esc(sub2)}${s.k !== "none" && s.k !== "exp" ? " · " + esc(s.txt) : ""}</small></span>` +
        (cap ? `<span class="dc-cap dc-${s.k}">${s.k === "ok" ? "✓ " : s.k === "exp" ? "! " : ""}${esc(cap)}</span>` : "") +
        `<span class="chev" aria-hidden="true"></span></button>`; }).join("") + `</div>`;
  }).join("");
  home();
}
// ---------- Home: what has expired or is due soon, and the count on the shortcut ----------
function home(){
  const box = $("h-docs"); if (!box) return;
  const now = today(), a = load().map(o => [o, status(o, now)]).filter(([, s]) => s.k === "exp" || s.k === "due")
    .sort((x, y) => x[1].days - y[1].days);
  const c = $("sc-docs-n"); if (c){ c.textContent = a.length || ""; c.hidden = !a.length; }
  if (!a.length){ box.innerHTML = ""; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<a class="card dc-home" href="#docs"><div class="eyebrow"><svg aria-hidden="true"><use href="#i-doc"/></svg>Documents to Renew<span class="chev" aria-hidden="true"></span></div>` +
    a.slice(0, 4).map(([o, s]) => `<div class="dc-hrow"><span class="dc-dot dc-${s.k}" aria-hidden="true"></span><span class="dc-hn">${esc(o.name)}</span><span class="dc-ht dc-${s.k}">${esc(s.txt)}</span></div>`).join("") +
    (a.length > 4 ? `<div class="dc-more">and ${a.length - 4} more</div>` : "") + `</a>`;
}

// ---------- Add or change one ----------
let CUR = null;
function fillNames(t){
  const T = TYPES.find(x => x[0] === t) || TYPES[TYPES.length - 1];
  $("dc-names").innerHTML = T[2].map(n => `<option value="${esc(n)}">`).join("");
  $("dc-chips").innerHTML = T[2].map(n => `<button type="button" class="dc-chip" data-name="${esc(n)}">${esc(n)}</button>`).join("");
}
function open(o){
  CUR = o || null; const v = o || {type: "licence", warn: 60};
  $("dc-t").textContent = o ? "Edit document" : "Add document";
  $("dc-type").value = TNAME[v.type] ? v.type : "other"; fillNames($("dc-type").value);
  $("dc-name").value = v.name || ""; $("dc-done").value = v.done || ""; $("dc-exp").value = v.expires || "";
  $("dc-valid").value = String(v.valid || 0); $("dc-eom").checked = !!v.eom; $("dc-noexp").checked = !!o && !v.expires && !v.valid;
  $("dc-warn").value = String(v.warn || 60); $("dc-notes").value = v.notes || "";
  $("dc-del").hidden = !o; $("dc-renew").hidden = !(o && o.valid); $("dc-msg").textContent = "";
  sync(); $("dc-ed").showModal(); if (!o) setTimeout(() => $("dc-name").focus(), 60);
}
// Valid for + date done work out the expiry; "No expiry" hides the dates.
function sync(){
  const no = $("dc-noexp").checked, m = +$("dc-valid").value;
  $("dc-exp-f").hidden = no; $("dc-valid-f").hidden = no; $("dc-eom-f").hidden = no || !m; $("dc-warn-f").hidden = no;
  $("dc-exp").readOnly = !!m && !!$("dc-done").value;
  if (!no && m && $("dc-done").value) $("dc-exp").value = addValid($("dc-done").value, m, $("dc-eom").checked);
  $("dc-hint").textContent = no ? "" : m ? ($("dc-done").value ? `Worked out: ${m >= 12 && m % 12 === 0 ? m / 12 + (m === 12 ? " year" : " years") : m + " months"} from the date done${$("dc-eom").checked ? ", to the end of that month" : ""}.` : "Enter the date it was done to work out the expiry.") : "";
}
function save(){
  const name = $("dc-name").value.trim(), no = $("dc-noexp").checked, exp = no ? "" : $("dc-exp").value;
  if (!name){ $("dc-msg").textContent = "Enter a name, or tap one of the suggestions."; $("dc-name").focus(); return; }
  if (!no && !exp){ $("dc-msg").textContent = "Enter the expiry date, or tick No expiry."; return; }
  const o = {id: CUR ? CUR.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: $("dc-type").value, name,
    done: $("dc-done").value || "", expires: exp, valid: no ? 0 : +$("dc-valid").value, eom: !no && $("dc-eom").checked,
    warn: +$("dc-warn").value || 60, notes: $("dc-notes").value.trim().slice(0, 500)};
  const a = load().filter(x => x.id !== o.id); a.push(o); store(a);
  $("dc-ed").close(); render();
}
// Renewed today: the date done becomes today and the expiry moves on by the same validity.
function renew(){
  $("dc-done").value = iso(today()); sync();
  $("dc-msg").textContent = `New expiry ${nice($("dc-exp").value)}. Tap Save to keep it.`;
}
async function remove(){
  if (!CUR) return;
  const D = window.__app && window.__app.dialog;
  const ok = D ? await D({title: `Delete ${CUR.name}?`, text: "It is removed from this phone.", buttons: [{label: "Cancel", value: false}, {label: "Delete", value: true, cls: "pri danger"}]}) : confirm(`Delete ${CUR.name}?`);
  if (!ok) return;
  store(load().filter(x => x.id !== CUR.id)); $("dc-ed").close(); render();
}
function quickAdd(name, type){ open(null); $("dc-type").value = type; fillNames(type); $("dc-name").value = name; sync(); }

function init(){
  if (!$("dc-ed")) return;
  $("dc-type").innerHTML = TYPES.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("");
  $("dc-valid").innerHTML = VALID.map(([m, n]) => `<option value="${m}">${n}</option>`).join("");
  $("dc-warn").innerHTML = WARN.map(d => `<option value="${d}">${d} days before</option>`).join("");
  $("dc-type").addEventListener("change", () => fillNames($("dc-type").value));
  ["dc-done", "dc-valid", "dc-eom", "dc-noexp"].forEach(id => $(id).addEventListener("change", sync));
  $("dc-done").addEventListener("input", sync);
  $("dc-chips").addEventListener("click", e => { const b = e.target.closest("[data-name]"); if (b){ $("dc-name").value = b.dataset.name; $("dc-msg").textContent = ""; } });
  $("dc-f").addEventListener("submit", e => { e.preventDefault(); save(); });
  $("dc-x").addEventListener("click", () => $("dc-ed").close());
  $("dc-del").addEventListener("click", remove);
  $("dc-renew").addEventListener("click", renew);
  document.addEventListener("click", e => {
    const r = e.target.closest("[data-doc]"); if (r){ const o = load().find(x => x.id === r.dataset.doc); if (o) open(o); return; }
    if (e.target.closest("[data-doc-add]")) open(null);
    const q = e.target.closest("[data-doc-quick]"); if (q) quickAdd(q.dataset.docQuick, q.dataset.type);
  });
  render();
}
addEventListener("hashchange", render);
addEventListener("storage", render);
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
window.__docs = {render, status, addValid, load};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
