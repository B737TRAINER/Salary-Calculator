// Salary calculation engine. Pure functions only: no page, no storage.
// The formulas and figures here are moved unchanged from the earlier single-page version;
// regression tests compare this engine with that version for identical inputs.
(function (root) {
"use strict";

// Per-rank pay. base = Total Fixed Pay ÷ 12 (includes the 40-hour Guaranteed Flying Allowance).
// rates = flying allowance per hour for 0–40, 40–70, 70–80, 80–90, 90+ (PAC/SOP/27, from 1 Oct 2026).
// SOD = 65% of the 0–40 hourly rate. pfm and grm are monthly; bonus and sr are annual.
// trg = training allowance per instructor hour: TRG_SHARE (25%) of the rank's 0–40 hourly rate, worked out below,
// so a new 0–40 rate changes it too. trgShare 0 = not paid for this rank.
// intl = international layover allowance in USD for each 24 hours (Captain 150, First Officers 115).
// trainer = whether a fixed monthly trainer allowance applies. sr = annual Service Reward (entered monthly).
const TRG_SHARE = 0.25; // training allowance = 25% of the 0–40 hourly rate (7,800 × 25% = 1,950 an hour)
const RANKS = {
  sc:  {name:"Senior Commander", short:"Sr Commander", base:731042, rates:[7800,8200,8300,8875,9230], lay:2200, intl:150, trgShare:TRG_SHARE,
        pfm:19189, grm:7692, bonus:180000, store:"srcdr3", trainer:true},
  cmdr:{name:"Commander", short:"Commander", base:7561404/12, rates:[7800,8200,8300,8875,9230], lay:2200, intl:150, trgShare:TRG_SHARE,
        pfm:147731/12, grm:59215/12, bonus:132000, store:"aix-cmdr", trainer:true},
  sfo: {name:"Senior First Officer", short:"Senior First Officer", base:(4847851-300000)/12, sr:300000, rates:[4600,4900,5000,5400,5600], lay:1600, intl:115, trgShare:0,
        pfm:93234/12, grm:37371/12, bonus:60000, store:"aix-sfo", trainer:false},
  fo:  {name:"First Officer", short:"First Officer", base:3303486/12, rates:[3100,3300,3400,3700,3800], lay:1600, intl:115, trgShare:0,
        pfm:71210/12, grm:28544/12, bonus:60000, store:"aix-fo", trainer:false},
  // Junior First Officer: Annexure A (Total Fixed Pay 24,51,700 a year, includes the 40-hour GFA of 64,000 a month).
  // Layover, international rate and SOD rule as for First Officers; no training or trainer allowance.
  jfo: {name:"Junior First Officer", short:"Junior First Officer", base:2451700/12, rates:[1600,1700,1800,1900,2000], lay:1600, intl:115, trgShare:0,
        pfm:64588/12, grm:25889/12, bonus:42000, store:"aix-jfo", trainer:false}
};
for (const k in RANKS) RANKS[k].trg = RANKS[k].rates[0] * RANKS[k].trgShare;
const FIELDS = ["bh","sod","lay","intl","trh","ta","sr","ded","add","tax"];

// Accept "85.5", "85:30" (hh:mm). Returns decimal hours; anything unreadable counts as 0.
function hrs(s){ s = String(s).trim(); if (!s) return 0;
  const m = s.match(/^(\d+)[:h ](\d{1,2})$/); if (m) return +m[1] + +m[2]/60;
  const v = parseFloat(s.replace(/,/g, "")); return isFinite(v) && v > 0 ? v : 0; }
const amt = s => { const v = parseFloat(String(s).replace(/,/g, "")); return isFinite(v) ? v : 0; };

function defaults(key){
  const RK = RANKS[key];
  const ded = Math.round(RK.pfm) + Math.round(RK.grm);
  return {bh:"70", sod:"0", lay:"0", intl:"0", trh:"0", ta:"0", sr:"0", ded:String(ded), add:"0", tax:"33"};
}

function flying(RK, h){
  const R = RK.rates;
  const s = [["40–70", Math.min(Math.max(h-40,0),30), R[1]], ["70–80", Math.min(Math.max(h-70,0),10), R[2]],
             ["80–90", Math.min(Math.max(h-80,0),10), R[3]], ["90+", Math.max(h-90,0), R[4]]];
  return {total: RK.base + s.reduce((a,x) => a + x[1]*x[2], 0), slabs: s};
}

// v: the raw text of each field, as typed. Returns every component of the month's pay.
function compute(key, v){
  const RK = RANKS[key];
  const R = RK.rates, SOD = R[0]*0.65, LAY = RK.lay, TRG = RK.trg;
  const bh = hrs(v.bh), sodh = hrs(v.sod), trh = hrs(v.trh), lay = Math.max(0, Math.floor(amt(v.lay)));
  const srA = RK.sr ? amt(v.sr) : 0, ta = amt(v.ta), ded = amt(v.ded), add = amt(v.add), tax = Math.min(Math.max(amt(v.tax),0),100);
  // International layovers: days (with the last part-day as 0.3, 0.7 or 1) × the rank's USD a day.
  // Paid in US dollars, so it is shown in USD and kept out of the rupee totals.
  const intl = Math.max(0, amt(v.intl)), usd = RK.intl || 0, intlUSD = intl*usd;
  const f = flying(RK, bh), sodA = sodh*SOD, layA = lay*LAY, trgA = RK.trg ? trh*TRG : 0, taA = RK.trainer ? ta : 0;
  const gross = f.total + sodA + layA + trgA + taA + srA - ded + add, taxA = gross*tax/100, net = gross - taxA;
  return {rank:key, bh, sodh, trh, lay, tax, sodRate:SOD, layRate:LAY, trgRate:TRG,
    fixed: RK.base, slabs: f.slabs, flyingAbove40: f.total - RK.base, basicFlying: f.total,
    sodA, layA, intl, usd, intlUSD, trgA, taA, srA, ded, add, gross, taxA, net};
}

// Basic + flying allowance at set hours, for the salary table.
function matrix(key){ const RK = RANKS[key]; return [40,50,60,65,70,75,80,85,90,95,100,105].map(h => [h, flying(RK, h).total]); }

// Field checks. Text that compute() would quietly read as 0 is reported here instead.
const HRS_RE = /^\s*(\d+(?:\.\d+)?|\d+[:h ]\d{1,2})\s*$/;
function validate(key, v, use){
  const RK = RANKS[key], e = {}, w = {};
  const hours = (k, label, max) => {
    const s = String(v[k] ?? "").trim();
    if (!s){ if (k === "bh") e[k] = "Enter your block hours."; return; }
    if (/^-/.test(s)){ e[k] = `${label} can't be negative.`; return; }
    if (!HRS_RE.test(s.replace(/,/g, ""))){ e[k] = `Type ${label.toLowerCase()} as a number (85.5) or hours:minutes (85:30).`; return; }
    const m = s.match(/^(\d+)[:h ](\d{1,2})$/); if (m && +m[2] > 59){ e[k] = "Minutes must be 59 or less."; return; }
    const h = hrs(s); if (h > max) e[k] = `${h.toFixed(2)} hours is more than ${max} in a month. Check the number.`;
    else if (k === "bh" && h > 125) w[k] = "That's a lot of flying for one month. Double-check the hours.";
  };
  const money = (k, label, max) => {
    const s = String(v[k] ?? "").trim(); if (!s) return;
    if (!/^-?\d[\d,]*(\.\d+)?$/.test(s) && !/^-?\.\d+$/.test(s)){ e[k] = `Enter ${label.toLowerCase()} as a number.`; return; }
    const a = amt(s); if (a < 0) e[k] = `${label} can't be negative.`; else if (max != null && a > max) e[k] = `${label} must be ${max} or less.`;
  };
  hours("bh", "Block hours", 300); hours("sod", "SOD hours", 300);
  if (use.trainer && RK.trg) hours("trh", "Training hours", 300);
  const ls = String(v.lay ?? "").trim();
  if (ls){ if (!/^\d+$/.test(ls)) e.lay = /^-/.test(ls) ? "Layovers can't be negative." : "Enter layovers as a whole number."; else if (+ls > 31) w.lay = "More than 31 layovers in a month. Check the number."; }
  const is = String(v.intl ?? "").trim();
  if (is){ if (!/^\d+(\.\d+)?$/.test(is)) e.intl = "Enter international days as a number, like 1.3."; else if (+is > 31) w.intl = "More than 31 days in a month. Check the number."; }
  if (use.trainer && RK.trainer) money("ta", "Trainer allowance");
  if (RK.sr) money("sr", "Service Reward");
  money("ded", "PF + Gratuity"); money("add", "Variable Pay"); money("tax", "Tax", 100);
  return {errors: e, warnings: w, ok: !Object.keys(e).length};
}

const api = {RANKS, FIELDS, hrs, amt, defaults, flying, compute, matrix, validate};
if (typeof module === "object" && module.exports) module.exports = api; else root.Engine = api;
})(this);
