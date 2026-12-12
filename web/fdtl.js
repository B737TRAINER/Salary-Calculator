// CrewVault — FDTL: block time flown in the last 7, 14, 28, 90 and 365 days against the flight time limits.
// Worked out on the phone from the roster saved here (srcdr-hist). Positioning (DH) sectors are not flight time.
// A guide only: the operator's own FDTL records are what count.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const HIST_KEY = "srcdr-hist";
const LIMITS = [[7, 35], [14, 65], [28, 100], [90, 300], [365, 1000]]; // days, hours
const hm = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, "0")}`;
const day = d => d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"});
const items = () => { try { return JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch(e){ return []; } };
const when = e => new Date(e.start || e.date);
const counts = e => e.kind === "flight" && !/^DH/i.test(e.role || "") && (e.mins || 0) > 0;

function render(){
  const box = $("ftl-list"); if (!box) return;
  const now = new Date(), all = items(), fl = all.filter(counts).filter(e => when(e) <= now);
  const first = all.length ? new Date(Math.min(...all.map(e => +when(e)))) : null;
  box.innerHTML = LIMITS.map(([d, h]) => {
    const from = new Date(now); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (d - 1)); // today and the d − 1 days before it
    const used = fl.filter(e => when(e) >= from).reduce((a, e) => a + e.mins, 0), lim = h * 60;
    const pct = Math.round(used / lim * 100), left = lim - used;
    const lvl = pct >= 100 ? "over" : pct >= 85 ? "near" : "ok";
    const short = first && first > from; // the saved roster doesn't reach back to the start of this window
    return `<div class="ftl-row ftl-${lvl}">
      <div class="ftl-top"><b>${d} days</b><span class="num">${hm(used)} <small>/ ${h}:00</small></span></div>
      <div class="ftl-bar" role="progressbar" aria-label="${d} days: ${pct}% of ${h} hours" aria-valuenow="${Math.min(pct, 100)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(pct, 100)}%"></i></div>
      <div class="ftl-sub"><span>${pct}% used</span><span>${left >= 0 ? hm(left) + " left" : hm(-left) + " over the limit"}</span></div>
      ${short ? `<small class="ftl-note">Your saved roster starts on ${day(first)}, so flying before that isn't counted.</small>` : ""}
    </div>`;
  }).join("");
  $("ftl-empty").hidden = fl.length > 0;
}
function start(){
  addEventListener("hashchange", () => { if (location.hash === "#fdtl") render(); });
  addEventListener("storage", e => { if (e.key === HIST_KEY) render(); });
  render();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__fdtl = {render, LIMITS};
})();
