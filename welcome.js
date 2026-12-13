// CrewVault: the first open of a new install. After the airline (asked by contract.js), ask the rank, then
// Line Captain or Trainer; for airlines without built-in pay, offer to read the salary contract on this phone.
// Pilots who already use the app are never asked.
(() => {
"use strict";
const $ = id => document.getElementById(id);
function ask(title, text, opts, done){
  const d = document.createElement("dialog"); d.className = "al-dlg";
  d.innerHTML = `<h2></h2><p></p><div class="al-btns"></div>`;
  d.querySelector("h2").textContent = title; d.querySelector("p").textContent = text;
  const box = d.querySelector(".al-btns");
  for (const o of opts){ const b = document.createElement("button"); b.type = "button"; b.textContent = o.label; b.dataset.v = o.v; box.appendChild(b); }
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; d.close(); d.remove(); done(b.dataset.v); });
  d.addEventListener("cancel", e => e.preventDefault()); // an answer is needed
  document.body.appendChild(d); d.showModal();
}
const CON_RANKS = [["capt", "Captain"], ["sfo", "Senior First Officer"], ["fo", "First Officer"], ["jfo", "Junior First Officer"]];
function onboard(){
  try { if (localStorage.getItem("cv-onboarded") || localStorage.getItem("cv-profile") || window.__freshInstall === false) return; } catch(e){} // existing pilots: nothing asked
  const C = window.__contract || {};
  const airline = () => C.airline ? C.airline() || "aix" : "aix";
  const builtIn = () => C.builtIn ? C.builtIn(airline()) : airline() === "aix" || airline() === "ai";
  const mark = msg => { try { localStorage.setItem("cv-onboarded", "1"); localStorage.setItem("cv-profile", "1"); } catch(e){} if (window.toast) toast(msg || "All set. You can change your airline, rank and role in Settings."); };
  const pick = () => { // the file picker must open straight from the tap
    const f = $("ax-file"); if (f) f.click();
    location.hash = "#calc";
    mark("Reading happens on this phone. Check each pay item on the Calculator page when it's done.");
  };
  const contract = rankName => {
    if (builtIn()){
      const al = airline() === "ai" ? "Air India" : "Air India Express";
      ask("Your salary contract", `${al} pay figures${rankName ? " for " + rankName + "s" : ""} are built in. You can also read your own salary annexure from a photo or PDF and work out your pay from it instead. It is read on this phone: nothing is uploaded or saved.`,
        [{label: "Use the built-in figures", v: "built"}, {label: "Read my contract (photo or PDF)", v: "own"}], v => {
          if (v !== "own"){ mark(); return; }
          if (C.setOwn) C.setOwn(true); pick(); });
      return;
    }
    ask("Upload your salary contract", "Take clear, straight photos of your salary annexure (several pages at once is fine), or choose its PDF. It is read on this phone: the picture is not uploaded or saved. CrewVault then fills in your pay items for you to check.",
      [{label: "Choose photos or PDF", v: "pick"}, {label: "Later", v: "later"}], v => {
        if (v === "pick") pick(); else mark("All set. Add your contract any time on the Calculator page."); });
  };
  const go = () => {
    if (!builtIn()){ // Akasa, IndiGo, Others: pay comes from My contract; the rank is kept for reference
      ask("What's your rank?", "You can change it later in Settings.", CON_RANKS.map(([v, label]) => ({label, v})), k => {
        try { localStorage.setItem("cv-con-rank", k); } catch(e){}
        contract((CON_RANKS.find(r => r[0] === k) || [])[1]); });
      return;
    }
    const R = (window.Engine && window.Engine.RANKS) || {};
    const ranks = Object.keys(R).filter(k => !R[k].soon);
    if (!ranks.length){ contract(); return; }
    ask("What's your rank?", "CrewVault uses it for your pay rates. You can change it later in Settings.", ranks.map(k => ({label: R[k].name, v: k})), k => {
      const rb = document.querySelector(`#ranks .rank[data-k="${k}"]`); if (rb) rb.click();
      try { localStorage.setItem("aix-rank", k); } catch(e){}
      if (!R[k].trainer){ contract(R[k].name); return; }
      ask("Line Captain or Trainer?", "Trainer covers TRI, TRE, LTC and DE. It adds training hours (simulator duties and training flights are ticked as Training by themselves) and your monthly trainer allowance.",
        [{label: "Line Captain", v: "line"}, {label: "Trainer (TRI, TRE, LTC, DE)", v: "trainer"}], v => {
          const sb = document.querySelector(`#sub button[data-sub="${v}"]`); if (sb) sb.click();
          try { localStorage.setItem("aix-sc-sub", v); } catch(e){} contract(R[k].name); });
    });
  };
  const al = $("al-dlg");
  if (al && al.open) al.addEventListener("close", () => setTimeout(go, 250), {once: true}); else setTimeout(go, 400);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onboard); else onboard();
})();
