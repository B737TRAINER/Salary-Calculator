// CrewVault — the pilot's airline and rank.
// Asked once on first open (airline, then rank) and changed only in Settings → Airline and rank.
// The Calculator no longer shows every rank: it works out pay for the rank chosen here.
// Air India and Air India Express use the same contract figures (engine.js). Everything stays on this device.
(() => {
"use strict";
const $ = id => document.getElementById(id);
const R = window.Engine.RANKS;
const AIRLINES = {ai: "Air India", aix: "Air India Express"};
const AKEY = "aix-airline", DONE = "cv-profile";
const TEST = !!document.getElementById("airline"); // the test app has its own airline setting and first-open questions
const raw = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
const put = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
// Ranks first; Senior Commander and Commander are then asked Line Captain or Trainer (TRI, TRE, LTC, DE).
const RANKS = Object.keys(R).filter(k => !R[k].soon).map(k => ({v: k, label: R[k].name}));
const ROLES = [{v: "line", label: "Line Captain"}, {v: "trainer", label: "Trainer (TRI, TRE, LTC, DE)"}];
// Ranks by airline, for sign-up and Settings: "Choose your rank", then Pilots, then Cabin crew (when listed).
// Air India and Air India Express pilots use the built-in pay ranks; other airlines' ranks are kept for reference.
const CAB = "cvt-cabin-rank", CREW = "cvt-crew", CON = "cvt-con-rank";
const AI_CABIN = [["cc-cci", "Cabin Crew Instructor"], ["cc-cic", "Cabin In-charge"], ["cc-scc", "Senior Cabin Crew"], ["cc-cc", "Cabin Crew"], ["cc-tcc", "Trainee Cabin Crew"]];
// Trainer ranks, the same for every airline (Indian or foreign): they show Trainer recency
const TRAINER_PILOTS = [["de", "Designated Examiner"], ["tre", "Type Rating Examiner"], ["tri", "Type Rating Instructor"], ["ltc", "Line Training Captain"]];
const AKASA_PILOTS = [...TRAINER_PILOTS, ["scapt", "Senior Captain"],
  ["capt", "Captain"], ["tcapt", "Trainee Captain"], ["sfo", "Senior First Officer"], ["fo", "First Officer"]];
// Akasa ranks were once listed twice (Standard and Lifestyle): a rank saved that way is kept, as the one rank.
{ const v = raw(CON); if (/-(std|life)$/.test(v || "")) put(CON, v.replace(/-(std|life)$/, "")); }
const AKASA_CABIN = [["cc-cic", "Cabin In-charge"], ["cc-cc", "Cabin Crew"]];
const OTHER_PILOTS = [...TRAINER_PILOTS, ["scapt", "Senior Captain"],
  ["capt", "Captain"], ["tcapt", "Trainee Captain"], ["sfo", "Senior First Officer"], ["fo", "First Officer"], ["jfo", "Junior First Officer"]];
const OTHER_CABIN = [["cc-cic", "Cabin In-charge"], ["cc-scc", "Senior Cabin Crew"], ["cc-cc", "Cabin Crew"], ["cc-tcc", "Trainee Cabin Crew"]];
const builtInAl = a => a === "ai" || a === "aix";
// IndiGo and Others: Pilot or Cabin crew, then the rank as the person writes it.
// Every airline now picks its rank from a list (IndiGo and Others once typed it in): a typed rank is matched to the list once.
const TXT = "cvt-rank-text", freeAl = a => false;
{ const t = raw(TXT), al = raw("aix-airline");
  if (t && (al === "indigo" || al === "other") && !raw(CON) && !raw(CAB)){
    const M = [[/\bDE\b|examiner/i, "de"], [/\bTRE\b/i, "tre"], [/\bTRI\b|instructor/i, "tri"], [/\bLTC\b|line training/i, "ltc"], [/senior cap/i, "scapt"], [/trainee cap/i, "tcapt"],
      [/\bcapt|cmdr|commander/i, "capt"], [/senior first|\bSFO\b/i, "sfo"], [/junior first|\bJFO\b/i, "jfo"], [/first officer|\bFO\b/i, "fo"]];
    const C = [[/in-?charge|purser|\bCIC\b|lead/i, "cc-cic"], [/senior/i, "cc-scc"], [/trainee/i, "cc-tcc"], [/./, "cc-cc"]];
    const hit = (raw(CREW) === "cabin" ? C : M).find(([re]) => re.test(t)); if (hit) put(raw(CREW) === "cabin" ? CAB : CON, hit[1]); } }
const rankText = () => raw(TXT) || "";
function freeApply(kind, text){ put(CREW, kind === "cabin" ? "cabin" : "pilot"); put(TXT, String(text || "").trim().slice(0, 60));
  document.body.classList.toggle("cabin", kind === "cabin"); document.dispatchEvent(new Event("cv-crew")); show(); }
function rankLists(a){
  const pilots = builtInAl(a) ? Object.keys(R).filter(k => !R[k].soon).map(k => [k, R[k].name]) : a === "akasa" ? AKASA_PILOTS : OTHER_PILOTS;
  return {pilots, cabin: builtInAl(a) ? AI_CABIN : a === "akasa" ? AKASA_CABIN : OTHER_CABIN};
}
const isCabin = v => /^cc-/.test(v || "");
function rankCurrent(a){
  if (raw(CREW) === "cabin" && rankLists(a).cabin.some(c => c[0] === raw(CAB))) return raw(CAB);
  if (builtInAl(a)) return R[raw("aix-rank")] ? raw("aix-rank") : "";
  return rankLists(a).pilots.some(c => c[0] === raw(CON)) ? raw(CON) : "";
}
function rankOptions(a, cur){
  const L = rankLists(a), o = l => l.map(([v, n]) => `<option value="${v}"${v === cur ? " selected" : ""}>${n}</option>`).join("");
  return `<option value="" disabled${cur ? "" : " selected"}>Choose your rank</option><optgroup label="Pilots">${o(L.pilots)}</optgroup>` + (L.cabin.length ? `<optgroup label="Cabin crew">${o(L.cabin)}</optgroup>` : "");
}
const rankName = (a, v) => { const L = rankLists(a); return ([...L.pilots, ...L.cabin].find(x => x[0] === v) || [])[1] || ""; };
// Save a choice: pilots on built-in pay switch the app's rank; cabin crew and other airlines' pilots are kept for reference.
function rankApply(a, v){
  if (!v) return;
  if (isCabin(v)){ put(CREW, "cabin"); put(CAB, v); }
  else { put(CREW, "pilot"); if (builtInAl(a)) setRank(v); else put(CON, v); }
  document.body.classList.toggle("cabin", isCabin(v)); document.dispatchEvent(new Event("cv-crew")); show();
}
const rankNow = () => R[raw("aix-rank")] && !R[raw("aix-rank")].soon ? raw("aix-rank") : "sc";
const roleNow = () => raw("aix-sc-sub") === "trainer" ? "trainer" : "line";
const label = () => TEST && !builtInAl($("airline").value) && raw(CREW) !== "cabin" && rankName($("airline").value, raw(CON)) ? rankName($("airline").value, raw(CON)) : raw(CREW) === "cabin" && rankName(airline(), raw(CAB)) ? rankName(airline(), raw(CAB)) : R[rankNow()].name + (R[rankNow()].trainer ? " · " + (roleNow() === "trainer" ? "Trainer" : "Line Captain") : "");
const airline = () => AIRLINES[raw(AKEY)] ? raw(AKEY) : "aix";
const contract = () => document.body.classList.contains("con");

// The app's own rank and role buttons (now hidden) do the switch, so pay and saved figures follow as before.
function setRank(k, s){
  const rb = document.querySelector(`#ranks .rank[data-k="${k}"]`); if (rb) rb.click();
  if (s){ const sb = document.querySelector(`#sub button[data-sub="${s}"]`); if (sb) sb.click(); }
  put("aix-rank", k); if (s) put("aix-sc-sub", s); // saved even when it was already the app's default
  show();
}
function setAirline(a){ if (AIRLINES[a]){ put(AKEY, a); show(); } }

function show(){
  const lead = document.querySelector("#v-calc .lead");
  if (lead && !contract()) lead.textContent = `Monthly pay for ${AIRLINES[airline()]} pilots: ${label()}. Worked out from your hours and allowances. Change your airline or rank in Settings.`;
  const a = $("pf-al"); if (a) a.value = airline();
  const now = $("pf-now");
  if (now) now.textContent = TEST ? ($("airline").selectedOptions[0] || {}).text + (contract() ? " · my own contract" : " · " + label()) : AIRLINES[airline()] + " · " + label();
  const bs = raw("cv-base"); if (now && TEST && /^[A-Z]{3}$/.test(bs || "")) now.textContent += " · " + bs; // base, for Flight & Leave Swap
  const r = $("pf-rank");
  if (r && TEST){ const a = $("airline").value, free = freeAl(a), cur = rankCurrent(a); r.innerHTML = rankOptions(a, cur);
    r.closest(".field").classList.toggle("pf-hide", free);
    $("pf-kind").closest(".field").classList.toggle("pf-hide", !free); $("pf-txt").closest(".field").classList.toggle("pf-hide", !free);
    if (free){ $("pf-kind").value = raw(CREW) === "cabin" ? "cabin" : "pilot"; if (document.activeElement !== $("pf-txt")) $("pf-txt").value = rankText(); } }
  else if (r) r.value = rankNow();
  const ro = $("pf-role"); if (ro){ ro.value = roleNow(); ro.closest(".field").classList.toggle("pf-hide", !R[rankNow()].trainer || (TEST && (raw(CREW) === "cabin" || !builtInAl($("airline").value) || document.body.classList.contains("con")))); }
}

const DISC = `<p class="pf-disc" role="note"><b>Disclaimer:</b> Your rosters, contracts and pay details are stored only on this phone and are not collected by CrewVault. Pay figures are estimates, not an official airline statement.</p>`;
function setup(){
  // Calculator: hide the rank and role pickers, and number the remaining steps from 1.
  const ranks = $("ranks");
  if (ranks){ const h = ranks.previousElementSibling; if (h && h.classList.contains("group-h")) h.classList.add("pf-hide");
    ranks.classList.add("pf-hide"); for (const id of ["rank-soon", "sub-wrap"]) { const el = $(id); if (el) el.classList.add("pf-hide"); }
    for (const st of document.querySelectorAll("#frm .step")) if (!st.closest(".pf-hide")) st.textContent = String(+st.textContent - 1); }
  // Home: the rank row opens Settings, where the rank is changed.
  const hr = $("h-rank"); if (hr){ const a = hr.closest("a"); if (a) a.setAttribute("href", "#settings"); }
  // Settings: airline and rank at the top.
  const set = $("theme") || document.querySelector("#v-settings .lt-head"); // Appearance stays at the top; the disclaimer and settings follow
  if (set && TEST && !$("pf-rank")){
    set.insertAdjacentHTML("afterend", DISC);
    const al = $("airline").closest(".list");
    al.insertAdjacentHTML("beforeend", `
        <div class="field"><label for="pf-rank">My rank</label><div class="ctl"><select id="pf-rank" class="pf-sel"></select></div></div>
        <div class="field"><label for="pf-kind">I am</label><div class="ctl"><select id="pf-kind" class="pf-sel"><option value="pilot">Pilot</option><option value="cabin">Cabin crew</option></select></div></div>
        <div class="field"><label for="pf-txt">My rank</label><div class="ctl"><input id="pf-txt" type="text" maxlength="60" autocomplete="off" placeholder="e.g. Captain"></div></div>
        <div class="field"><label for="pf-role">Role</label><div class="ctl"><select id="pf-role" class="pf-sel">${ROLES.map(o => `<option value="${o.v}">${o.v === "line" ? "Line Captain" : "Trainer"}</option>`).join("")}</select></div></div>`); // in the same box as the airline, as before
    $("pf-rank").addEventListener("change", e => rankApply($("airline").value, e.target.value));
    $("pf-kind").addEventListener("change", e => freeApply(e.target.value, $("pf-txt").value || rankText()));
    $("pf-txt").addEventListener("change", e => freeApply($("pf-kind").value, e.target.value));
    $("pf-role").addEventListener("change", e => setRank(rankNow(), e.target.value));
    $("airline").addEventListener("change", () => setTimeout(show, 0));
    document.addEventListener("cv-paymode", () => setTimeout(show, 0));
  }
  if (set && !TEST && !$("pf-al")){
    set.insertAdjacentHTML("afterend", DISC + `
      <h2 class="group-h">Airline and rank</h2>
      <div class="list fields">
        <div class="field"><label for="pf-al">I fly for</label><div class="ctl"><select id="pf-al" class="pf-sel">${Object.entries(AIRLINES).map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div></div>
        <div class="field"><label for="pf-rank">My rank</label><div class="ctl"><select id="pf-rank" class="pf-sel">${RANKS.map(o => `<option value="${o.v}">${o.label}</option>`).join("")}</select></div></div>
        <div class="field"><label for="pf-role">Role</label><div class="ctl"><select id="pf-role" class="pf-sel">${ROLES.map(o => `<option value="${o.v}">${o.v === "line" ? "Line Captain" : "Trainer"}</option>`).join("")}</select></div></div>
      </div>
      <p class="foot">Your salary is worked out for this rank. Trainer covers TRI, TRE, LTC and DE.</p>`);
    $("pf-al").addEventListener("change", e => setAirline(e.target.value));
    $("pf-rank").addEventListener("change", e => setRank(e.target.value));
    $("pf-role").addEventListener("change", e => setRank(rankNow(), e.target.value));
  }
  show();
}

function ask(title, text, opts, done){
  const d = document.createElement("dialog"); d.className = "pf-dlg";
  d.innerHTML = `<h2></h2><p></p><div class="pf-btns"></div>`;
  d.querySelector("h2").textContent = title; d.querySelector("p").textContent = text;
  const box = d.querySelector(".pf-btns");
  for (const o of opts){ const b = document.createElement("button"); b.type = "button"; b.textContent = o.label; b.dataset.v = o.v; box.appendChild(b); }
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; d.close(); d.remove(); done(b.dataset.v); });
  d.addEventListener("cancel", e => e.preventDefault()); // an answer is needed
  document.body.appendChild(d); d.showModal();
}
function firstOpen(){
  if (TEST || raw(DONE)) return;
  if (/[?&](restore|add)=1/.test(location.search)) return; // moving from an old icon: asked on the next open
  if (!document.createElement("dialog").showModal) return;
  ask("Which airline do you fly for?", "You can change this later in Settings.", Object.entries(AIRLINES).map(([v, label]) => ({v, label})), a => {
    setAirline(a);
    const done = () => { put(DONE, "1"); if (window.toast) toast("All set. Your airline and rank are in Settings."); };
    ask("What's your rank?", "CrewVault works out your salary for this rank. You can change it later in Settings.", RANKS, k => {
      setRank(k);
      if (!R[k].trainer){ done(); return; }
      ask("Line Captain or Trainer?", "Trainer covers TRI, TRE, LTC and DE. It adds training hours and your monthly trainer allowance.", ROLES, v => { setRank(k, v); done(); });
    });
  });
}
// Settings → Calendar link and Pilots' phone numbers are fold-away too: the closed row says whether each is set.
function links(){
  const st = (id, del, on, off) => { const el = $(id), d = $(del); if (el && d) el.textContent = d.hidden ? off : on; };
  const upd = () => { st("lk-cal", "rlinkdel", "Saved: your roster updates by itself", "Not set"); st("lk-ph", "ccdel", "Crew code saved", "Not set"); };
  for (const id of ["rlinkdel", "ccdel"]) { const d = $(id); if (d) new MutationObserver(upd).observe(d, {attributes: true, attributeFilter: ["hidden"]}); }
  upd();
}
setup(); links(); setTimeout(firstOpen, 300);
document.body.classList.toggle("cabin", raw(CREW) === "cabin");
window.__profile = {setRank, setAirline, label, airline, show};
window.__ranks = {lists: rankLists, options: rankOptions, apply: rankApply, current: rankCurrent, name: rankName, isCabin, free: freeAl, freeApply};
})();
