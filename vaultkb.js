// CrewVault — Vault.ai knowledge: short expert answers on flying, rules and pilot tax, written for crew and kept in
// the app (no internet needed). General guidance from ICAO, DGCA and Boeing practice: the company's OM, the DGCA CARs
// and the Income Tax Act are what count, and figures that vary by operator say so.
(() => {
"use strict";
const S = (t, rows) => `<div class="va-card">${t ? `<b class="va-ct">${t}</b>` : ""}${rows.map(r => `<div class="va-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join("")}</div>`;
const P = t => `<p>${t}</p>`, UL = a => `<ul class="va-ul">${a.map(x => `<li>${x}</li>`).join("")}</ul>`;
const OM = `<small class="va-note">General guidance. Your OM and the DGCA CARs give the figures approved for your airline.</small>`;

// keys: words that point to the topic (each match scores); any: at least one must be present
const KB = [
{id: "cat", title: "CAT I, II and III approaches", any: ["cat", "category", "categories", "lvo", "autoland", "low visibility", "cat2", "cat3", "catiii", "catii", "cat ii", "cat iii", "cat 2", "cat 3", "cat i", "cat 1"],
 keys: ["approach", "minima", "minimum", "dh", "decision", "height", "rvr", "ils", "difference", "what", "iiia", "iiib", "3a", "3b", "fail", "passive", "operational", "requirement", "qualified", "current", "currency", "b737", "737"],
 html: () => P("Precision approach categories are set by the decision height (DH) and the runway visual range (RVR) they allow:") +
  S("ICAO / DGCA minima", [["CAT I", "DH ≥ 200 ft · RVR ≥ 550 m (or visibility 800 m)"], ["CAT II", "DH 100–200 ft · RVR ≥ 300 m"],
    ["CAT IIIA", "DH < 100 ft or no DH · RVR ≥ 175 m <small>(200 m under EASA)</small>"], ["CAT IIIB", "DH < 50 ft or no DH · RVR 50–175 m"], ["CAT IIIC", "No DH, no RVR limit (not in use)"]]) +
  P("<b>On the B737</b> the autoland is <b>fail-passive</b>: if a fault occurs the autopilot disconnects without a hard-over, and the crew land or go around manually. That allows <b>CAT IIIA with a DH</b> (commonly 50 ft); CAT IIIB needs a fail-operational system. Your OM gives your company's approved DH and RVR.") +
  S("For a CAT II/III approach you need", [["Crew", "Both pilots trained, checked and current for LVO (recurrent sim check, typically every 6 months)"], ["Aircraft", "Certified and serviceable for the category: check the MEL and the status annunciation"],
    ["Aerodrome", "CAT II/III ILS and lighting, LVP in force"], ["RVR", "Touchdown RVR is controlling; mid and roll-out RVR also required for CAT III"], ["Approach ban", "Don't continue below 1000 ft above the aerodrome (or past the FAF) if reported RVR is below minima"]]) +
  `<small class="va-note">Since ICAO's 2022 update, approaches are grouped as Type A (DH ≥ 250 ft) and Type B (DH < 250 ft: CAT I, II, III); the IIIA/B/C split is dropped there, but most OMs still use it.</small>` + OM},
{id: "lvto", title: "Low visibility take-off (LVTO)", any: ["lvto", "low visibility take", "take-off rvr", "takeoff rvr", "take off rvr", "lvp", "low vis takeoff", "low visibility takeoff"],
 keys: ["minimum", "rvr", "take", "off", "takeoff", "approval"],
 html: () => P("A take-off with RVR <b>below 400 m</b> is a low visibility take-off. It needs LVP in force, an approved operator and trained crew.") +
  S("Typical minima", [["RVR ≥ 400 m", "Normal take-off"], ["150–400 m", "LVTO with runway lights and centreline marking/lights"], ["125 m", "With high-intensity centreline lights at 15 m spacing, approved operators"], ["75 m", "Only with an approved guidance system (e.g. HUD)"]]) +
  P("All relevant RVRs (touchdown, mid, end) must be at or above the minimum, and a take-off alternate within one hour is required if the departure is below landing minima.") + OM},
{id: "fuel", title: "Fuel policy", any: ["fuel", "contingency", "reserve", "final reserve", "alternate fuel", "trip fuel", "extra fuel", "discretionary"],
 keys: ["minimum", "policy", "taxi", "trip", "planning", "how", "much", "calculate", "holding", "30"],
 html: () => P("Minimum block fuel is built up from these parts (ICAO / DGCA basic fuel policy):") +
  S("", [["Taxi", "Start-up and taxi, by the airport's typical taxi time"], ["Trip", "Take-off to landing at destination, including the arrival procedure"], ["Contingency", "5% of trip fuel (3% with an en-route alternate), not less than 5 min holding at 1500 ft"],
    ["Alternate", "Missed approach at destination, climb, cruise and approach at the alternate"], ["Final reserve", "30 min holding at 1500 ft above the alternate (jets)"], ["Additional", "Only if needed, e.g. for ETOPS/critical-point or no alternate"], ["Extra / discretionary", "Weather, ATC delays, tankering: the commander's decision"]]) +
  P("Declare <b>MINIMUM FUEL</b> when any change would mean landing with less than final reserve, and <b>MAYDAY FUEL</b> when you'll land with less than final reserve.") + OM},
{id: "fdtl", title: "FDTL rules (DGCA)", any: ["fdtl", "fdp", "duty time", "flight time limit", "rest period", "minimum rest", "weekly rest", "wocl", "night duty", "duty limit", "cumulative limit", "car 7"],
 keys: ["rule", "rules", "explain", "what", "how", "limit", "limits", "landings", "table", "rest", "night", "weekly", "max", "maximum"],
 html: () => P("CrewVault checks your roster against DGCA CAR Section 7, Series J, Part III (two-pilot operations):") +
  S("Max FDP and flight time by landings", [["1 landing", "FDP 13:00 · FT 10 h"], ["2", "13:00 · 9 h"], ["3", "12:30 · 8 h"], ["4", "12:00 · 8 h"], ["5", "11:30 · 8 h"], ["6", "11:00 · 8 h"]]) +
  S("Reductions", [["Starts 02:00–05:59 (WOCL)", "FDP reduced up to 2 h"], ["Ends in the WOCL", "Half the overlap"], ["Night duty (00:00–06:00)", "FDP 10:00 · FT 8 h · 2 landings"]]) +
  S("Cumulative flight time / duty", [["7 days", "35 h / 60 h"], ["14 days", "65 h / 100 h"], ["28 days", "100 h / 190 h"], ["90 days", "300 h / 600 h"], ["365 days", "1000 h / 1800 h"]]) +
  S("Rest", [["Before a flight duty", "12 h, or as long as the preceding duty if longer"], ["After positioning or standby", "12 h"], ["Duty over 18 h", "Rest must include a local night"],
    ["Weekly rest", "48 h with 2 local nights (60 h after more than 3 night duties in 168 h), at most 168 h apart"], ["Nights in a row", "Max 2 (3 once in 168 h)"]]) +
  P(`Ask "Am I legal for my next flight?" to check your own roster. <a class="va-link" href="#fdtl">Open FDTL ›</a>`) + OM},
{id: "taxrules", title: "Income tax for pilots (India)", any: ["tax", "taxes", "income tax", "tds", "regime", "itr", "slab", "slabs", "80c", "form 16", "rebate", "87a", "surcharge"],
 keys: ["new", "old", "regime", "slab", "slabs", "how", "rate", "rates", "save", "saving", "deduction", "nps", "hra", "pilot", "allowance", "flying", "which", "better", "rebate", "standard"],
 html: () => P("Salaried pilots pay tax through monthly TDS by the airline, on all pay including flying, layover and training allowances. The <b>new regime is the default</b>:") +
  S("New regime slabs (from FY 2025-26)", [["Up to ₹4 lakh", "Nil"], ["₹4–8 lakh", "5%"], ["₹8–12 lakh", "10%"], ["₹12–16 lakh", "15%"], ["₹16–20 lakh", "20%"], ["₹20–24 lakh", "25%"], ["Above ₹24 lakh", "30%"]]) +
  S("Also", [["Standard deduction", "₹75,000 (new) · ₹50,000 (old)"], ["Rebate 87A", "No tax up to ₹12 lakh taxable income (new regime)"], ["Health & education cess", "4% on the tax"], ["Surcharge", "10% above ₹50 lakh, 15% above ₹1 crore, 25% above ₹2 crore (new regime cap)"]]) +
  P("<b>Old regime</b> (0–2.5 lakh nil, 2.5–5 lakh 5%, 5–10 lakh 20%, above 10 lakh 30%) only wins if your deductions are large: 80C (₹1.5 lakh), 80D, HRA, home-loan interest (₹2 lakh). At pilot salaries, run both before choosing.") +
  UL(["Employer's NPS contribution (80CCD(2)) up to 14% of basic is deductible in the new regime: often the best saving.", "Pay advance tax if you have other income (interest, capital gains, rent) not covered by TDS.", "Foreign layover allowances are taxable salary unless your employer treats part as an exempt travel allowance: check your Form 16."]) +
  `<small class="va-note">Slabs as set by Budget 2025. Check each year's Budget and a CA for your own return.</small>`},
{id: "dhsod", title: "Deadhead (SOD) and positioning", any: ["deadhead", "sod", "positioning", "dhp", "dh "],
 keys: ["what", "count", "duty", "flight", "time", "paid", "fdtl", "rest"],
 html: () => P("A <b>deadhead (DHP / SOD)</b> sector is travel as a passenger on company business.") +
  S("", [["Flight time (FDTL)", "Not counted"], ["Duty / FDP", "Counted as duty; positioning just before a flight counts in the FDP"], ["Rest after", "12 h after positioning before a flight duty"], ["Pay (AIX)", "Paid as SOD hours, separate from block hours"]]) + OM},
{id: "standby", title: "Standby", any: ["standby", "sby", "reserve", "asby", "tsby"],
 keys: ["count", "duty", "fdp", "rest", "rule", "what", "called", "callout"],
 html: () => P("Standby counts as duty time for the cumulative duty limits (CrewVault counts 100% by default, as Crew Access does; you can change the share for your airline on the FDTL tab).") +
  S("", [["Called out", "The duty that follows: the part already covered isn't counted twice"], ["Airport standby", "Counts fully, and typically in the FDP if called out"], ["Rest after standby", "12 h before a flight duty"]]) + OM},
{id: "metar", title: "Reading a METAR", any: ["metar", "taf", "speci", "cavok", "nosig", "tempo", "becmg"],
 keys: ["read", "decode", "what", "mean", "means"],
 html: () => P("Example: <b>VIDP 190530Z 27008KT 1500 BR FEW020 18/14 Q1016 NOSIG</b>") +
  S("", [["VIDP", "Delhi"], ["190530Z", "19th, 05:30 UTC"], ["27008KT", "Wind 270° at 8 kt"], ["1500 BR", "Visibility 1500 m in mist"], ["FEW020", "Few clouds at 2000 ft"], ["18/14", "Temperature 18 °C, dew point 14 °C"], ["Q1016", "QNH 1016 hPa"], ["NOSIG", "No significant change expected in 2 h"]]) +
  P(`CAVOK = visibility 10 km or more, no cloud below 5000 ft or CB/TCU, no significant weather. TEMPO = temporary changes under 1 h each; BECMG = a lasting change. The weather button on a flight decodes them for you.`)},
{id: "crosswind", title: "Crosswind (B737)", any: ["crosswind", "cross wind", "tailwind", "tail wind", "wind limit"],
 keys: ["limit", "max", "maximum", "b737", "737", "wet", "dry", "landing", "takeoff"],
 html: () => P("Boeing gives the B737 <b>maximum demonstrated crosswind as 33 kt</b> (take-off and landing, dry runway) and guidance values that fall with runway condition. Operators set their own limits, usually lower for first officers and on wet or contaminated runways.") +
  S("Typical guidance", [["Dry", "33–34 kt"], ["Wet", "~25 kt"], ["Standing water / slush", "~15 kt"], ["Tailwind", "10 kt (15 kt where certified and approved)"]]) + OM},
{id: "app", title: "What Vault.ai can do", any: ["what can you", "help", "how do i use", "features", "who are you", "what are you"],
 keys: [],
 html: () => P("I answer from what's saved in CrewVault on this phone, and from built-in guidance:") +
  UL(["<b>Your roster</b>: next duty, any date, flights, standby, off days, layovers", "<b>Hours</b>: any month or range, sim, deadhead, training", "<b>FDTL</b>: am I legal, limits left, next duty's FDP and rest",
    "<b>Crew</b>: who's on a flight, when you flew with someone", "<b>Sims and training</b>: next sim, checks, codes", "<b>Pay and tax</b>: take-home, tax this year, new vs old regime",
    "<b>Documents</b>: licence and medical expiry", "<b>Logbook</b>: totals, PIC, night, by registration or airport", "<b>Rules and know-how</b>: CAT II/III, LVTO, fuel policy, FDTL rules, METARs", "<b>Your company manual</b>, once you add it"])}
];

const norm = s => " " + String(s).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9.\s-]/g, " ").replace(/\s+/g, " ") + " ";
function find(q){
  const t = norm(q); let best = null;
  for (const k of KB){
    if (!k.any.some(a => t.includes(" " + a + " ") || t.includes(" " + a) && a.length > 3)) continue;
    const sc = 2 + k.keys.filter(w => t.includes(" " + w + " ")).length;
    if (!best || sc > best.sc) best = {k, sc};
  }
  return best ? {id: best.k.id, title: best.k.title, html: best.k.html(), score: best.sc} : null;
}
window.__vaikb = {find, KB};
})();
