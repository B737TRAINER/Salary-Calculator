// Calendar relay and error reports for CrewVault (Cloudflare Worker).
// GET  /?url=…  fetches your roster calendar link and passes it straight back to the app.
//               Nothing is stored or logged. Only calendar hosts in HOSTS can be fetched,
//               so it can't be used as an open proxy.
// POST /report  takes an automatic error report from the app and keeps it in the ReportBox
//               (a Durable Object on Cloudflare's free plan) until it is collected.
// GET  /reports and POST /reports/ack  let the daily job in the private repository
//               B737TRAINER/Salary-Calculator-Reports collect the reports and file them together
//               as one GitHub issue a day. The job proves who it is with GitHub's own sign-in token (OIDC),
//               so no password or token is stored anywhere.
// POST /crew    the app asks for the phone numbers of the pilots on one flight. It must send the crew code;
//               each phone (by a hash of its address) may ask 60 times an hour and get the code wrong 10 times an hour.
//               Only the pilots asked about are answered, never the whole directory.
// POST /sync    the iPhone "CrewVault Sync" shortcut leaves a roster here, already encrypted on the phone with a key only
//               that phone's CrewVault holds (the relay can't read it). GET /sync/<id> from CrewVault takes it and deletes it;
//               anything not taken is deleted after 15 minutes.
// POST /directory/load  the private repository B737TRAINER/Salary-Calculator-Reports loads the pilots' phone directory
//               and the crew code (as a hash) into the CrewBook, signed in with GitHub's own token (OIDC) as above.
//               The directory is never in this public repository.
// GET  /wx?ids=… METAR and TAF for the airports of a sector, from aviationweather.gov (relay/wx.js).
// GET  /notam?ids=… NOTAMs for the airports of a sector, from the FAA NOTAM API (relay/notam.js).
// POST /swap/…  Flight & Leave Swap boards (relay/swaps.js): offers shown to crew of the same airline, rank group and base.
import { accounts, AccountGate, AccountVault } from "./accounts.js";
import { swaps, SwapBoard } from "./swaps.js";
import { wx } from "./wx.js";
import { notam } from "./notam.js";
export { AccountGate, AccountVault, SwapBoard };
// Only the app's websites may send reports or use the calendar relay.
const APPS = ["https://crewvault.pages.dev", "https://b737trainer.github.io"];
// The Android test app runs from https://localhost (Capacitor); it may use accounts too.
const APP_ORIGINS = [...APPS, "https://localhost"];
const HOSTS = [/(^|\.)icloud\.com$/i, /^calendar\.google\.com$/i, /(^|\.)cae\.com$/i, /(^|\.)airroster\.com$/i];

// The only GitHub repository allowed to collect reports (its permanent id, so a renamed or
// recreated repository can't take over).
const REPORT_REPO_ID = "1486774294"; // B737TRAINER/Salary-Calculator-Reports (private)
const AUDIENCE = "roster-relay";

export default {
  async fetch(req, env = {}, ctx) {
    const origin = req.headers.get("Origin"), ok = APPS.includes(origin);
    const cors = { "Access-Control-Allow-Origin": ok ? origin : APPS[0], "Vary": "Origin", "Cache-Control": "no-store" };
    const path = new URL(req.url).pathname;
    // Accounts, backup and family view (relay/accounts.js).
    if (path.startsWith("/acct/") || path === "/family/view" || path.startsWith("/swap/")) {
      const allowed = APP_ORIGINS.includes(origin);
      const c = { "Access-Control-Allow-Origin": allowed ? origin : APPS[0], "Vary": "Origin", "Cache-Control": "no-store" };
      if (req.method === "OPTIONS") return new Response(null, { headers: { ...c, "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Family-Code, X-CV-Test", "Access-Control-Max-Age": "86400" } });
      if (origin && !allowed) return new Response("Forbidden", { status: 403 });
      return path.startsWith("/swap/") ? swaps(req, env, path, c) : accounts(req, env, path, c);
    }
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" } });
    if (path === "/reports" || path === "/reports/ack") return collect(req, env, path);
    if (path === "/directory/load"){
      if (req.method !== "POST" || !(await githubJob(req))) return new Response(JSON.stringify({ error: "Not allowed" }), { status: 401, headers: { "Content-Type": "application/json" } });
      if (!env.CREWBOOK) return new Response("No storage", { status: 500 });
      return book(env).fetch("https://book/load", { method: "POST", body: await req.text() });
    }
    if (path === "/sync" || path.startsWith("/sync/")) return sync(req, env, path, origin);
    if (path === "/notam") {
      const app = APP_ORIGINS.includes(origin), c = { "Access-Control-Allow-Origin": app ? origin : APPS[0], "Vary": "Origin" };
      if (req.method === "OPTIONS") return new Response(null, { headers: { ...c, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
      if (!app) return new Response("Forbidden", { status: 403, headers: c });
      return notam(req, env, ctx, c);
    }
    if (path === "/wx") {
      const app = APP_ORIGINS.includes(origin), c = { "Access-Control-Allow-Origin": app ? origin : APPS[0], "Vary": "Origin" };
      if (req.method === "OPTIONS") return new Response(null, { headers: { ...c, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
      if (!app) return new Response("Forbidden", { status: 403, headers: c });
      return wx(req, ctx, c);
    }
    if (origin && !ok) return new Response("Forbidden", { status: 403 });
    if (req.method === "POST" && path === "/report") {
      if (!ok) return new Response("Forbidden", { status: 403 });
      const text = await req.text(); // read now: the body can't be read once the answer has gone back
      const job = fileReport(req, env, text).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return new Response(null, { status: 204, headers: cors });
    }
    if (req.method === "POST" && path === "/crew") {
      if (!ok || !env.CREWBOOK) return new Response("Forbidden", { status: 403, headers: cors });
      const body = await req.text(); if (body.length > 4000) return new Response("Too long", { status: 413, headers: cors });
      const ip = await hash(req.headers.get("CF-Connecting-IP") || "?");
      const r = await book(env).fetch("https://book/find", { method: "POST", body: JSON.stringify({ ip, q: body }) });
      return new Response(await r.text(), { status: r.status, headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: cors });

    let target;
    try {
      const raw = new URL(req.url).searchParams.get("url") || "";
      target = new URL(raw.replace(/^webcals?:\/\//i, "https://"));
    } catch { return new Response("Bad link", { status: 400, headers: cors }); }
    if (target.protocol !== "https:" || !HOSTS.some(h => h.test(target.hostname)))
      return new Response("This calendar host isn't allowed", { status: 403, headers: cors });

    let r;
    try { r = await fetch(target.toString(), { headers: { "Accept": "text/calendar" }, redirect: "follow" }); }
    catch { return new Response("Couldn't reach the calendar", { status: 502, headers: cors }); }
    const body = await r.text();
    if (!r.ok || !body.includes("BEGIN:VCALENDAR")) return new Response("That link didn't return a calendar", { status: 502, headers: cors });
    return new Response(body, { headers: { ...cors, "Content-Type": "text/calendar; charset=utf-8" } });
  }
};

// ---------- Error reports ----------
// Remove anything that could be personal, whatever the app sent.
const scrub = (v, n = 300) => String(v == null ? "" : v)
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
  .replace(/\b(?:https?|webcals?):\/\/(?!b737trainer\.github\.io|crewvault\.pages\.dev)[^\s)"'`]+/gi, "[link]")
  .replace(/\d{6,}/g, "[number]")
  .replace(/[`<>]/g, "'")
  .slice(0, n);
// Roster lines arrive as their layout only (letters A, digits 9); anything else is dropped.
// A line's layout only: every letter (any alphabet) becomes A, every digit 9, and any symbol outside a short safe list
// becomes ?, so nothing readable can get through, but a line with an arrow or other symbol is still kept.
const shapeOnly = v => typeof v === "string" ? v.replace(/\p{L}/gu, "A").replace(/\p{N}/gu, "9").replace(/[^A9\s:.,\-–\/|()+*#'&]/g, "?").slice(0, 200) || null : null;

async function fileReport(req, env, text) {
  if (text.length > 6000) return;
  let r; try { r = JSON.parse(text); } catch { return; }
  if (!r || typeof r !== "object") return;
  const kind = ["crash", "roster", "calendar"].includes(r.kind) ? r.kind : "other";
  const msg = scrub(r.msg, 300) || "(no message)";
  const rep = {
    kind, msg, where: scrub(r.where, 300), ver: scrub(r.ver, 10), device: scrub(r.device, 80), page: scrub(r.page, 20),
    source: scrub(r.source, 40), items: Number.isFinite(+r.items) ? +r.items : 0,
    unread: Array.isArray(r.unread) ? r.unread.map(shapeOnly).filter(Boolean).slice(0, 6) : []
  };
  // One error type is filed at most once an hour, and each sender at most 20 times an hour.
  const sig = await hash(kind + "|" + msg.replace(/\d+/g, "9") + "|" + rep.where.split(" ")[0]);
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  if (await seen("sig/" + sig, 3600, 1) || await seen("ip/" + await hash(ip), 3600, 20)) return;
  rep.sig = sig; rep.at = Date.now();
  if (env.REPORTS) await box(env).fetch("https://box/add", { method: "POST", body: JSON.stringify(rep) });
}
const box = env => env.REPORTS.get(env.REPORTS.idFromName("reports"));

// The scheduled job collects reports: GET /reports lists them, POST /reports/ack {ids} removes the filed ones.
async function collect(req, env, path) {
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (!(await githubJob(req))) return new Response(JSON.stringify({ error: "Not allowed" }), { status: 401, headers: { "Content-Type": "application/json", "X-Relay-Version": "4" } });
  if (!env.REPORTS) return json({ reports: [] });
  if (path === "/reports" && req.method === "GET") return box(env).fetch("https://box/list");
  if (path === "/reports/ack" && req.method === "POST") return box(env).fetch("https://box/ack", { method: "POST", body: await req.text() });
  return json({ error: "Method not allowed" }, 405);
}
// Checks the GitHub Actions sign-in token (OIDC): signed by GitHub, for this relay, from the reports repository.
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function githubJob(req) {
  try {
    const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const [h, p, sig] = t.split(".");
    if (!h || !p || !sig) return false;
    const head = JSON.parse(new TextDecoder().decode(b64(h))), claims = JSON.parse(new TextDecoder().decode(b64(p)));
    const now = Date.now() / 1000;
    if (head.alg !== "RS256" || claims.iss !== "https://token.actions.githubusercontent.com" || claims.aud !== AUDIENCE ||
        String(claims.repository_id) !== REPORT_REPO_ID || !(claims.exp > now) || (claims.nbf && claims.nbf > now + 60)) return false;
    const jwks = await (await fetch("https://token.actions.githubusercontent.com/.well-known/jwks", { cf: { cacheTtl: 3600 } })).json();
    const jwk = (jwks.keys || []).find(k => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(sig), new TextEncoder().encode(h + "." + p));
  } catch { return false; }
}

// Where reports wait to be collected. The same error within an hour is counted, not stored again;
// at most 30 new reports an hour are kept, and 300 in all (the oldest go first).
export class ReportBox {
  constructor(state) { this.storage = state.storage; }
  async fetch(req) {
    const u = new URL(req.url), json = v => new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/add") {
      const rep = await req.json(), now = Date.now(), hour = Math.floor(now / 3600e3);
      const last = await this.storage.get("s:" + rep.sig);
      if (last && now - last.at < 3600e3) {
        const old = await this.storage.get("r:" + last.id);
        if (old) { old.count = (old.count || 1) + 1; await this.storage.put("r:" + last.id, old); return json({ ok: true, counted: true }); }
      }
      const n = (await this.storage.get("h:" + hour)) || 0;
      if (n >= 30) return json({ ok: false, full: true });
      await this.storage.put("h:" + hour, n + 1);
      await this.storage.delete("h:" + (hour - 1));
      const id = String(now).padStart(15, "0") + "-" + Math.random().toString(36).slice(2, 8);
      await this.storage.put("r:" + id, rep);
      await this.storage.put("s:" + rep.sig, { at: now, id });
      const all = await this.storage.list({ prefix: "r:" });
      if (all.size > 300) await this.storage.delete([...all.keys()].slice(0, all.size - 300));
      return json({ ok: true });
    }
    if (u.pathname === "/list") {
      const all = await this.storage.list({ prefix: "r:", limit: 300 });
      return json({ reports: [...all].map(([k, v]) => ({ id: k.slice(2), ...v })) });
    }
    if (u.pathname === "/ack") {
      const { ids } = await req.json();
      const keys = Array.isArray(ids) ? ids.slice(0, 300).map(i => "r:" + String(i)) : [];
      for (let i = 0; i < keys.length; i += 128) await this.storage.delete(keys.slice(i, i + 128));
      const sigs = await this.storage.list({ prefix: "s:" }), old = [...sigs].filter(([, v]) => Date.now() - v.at > 3600e3).map(([k]) => k);
      if (old.length) await this.storage.delete(old.slice(0, 128));
      return json({ ok: true });
    }
    return new Response("Not found", { status: 404 });
  }
}

// ---------- Pilots' phone directory ----------
const book = env => env.CREWBOOK.get(env.CREWBOOK.idFromName("crew"));
const normId = v => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+/, "");
const TITLES = new Set(["capt", "captain", "mr", "ms", "mrs", "miss", "dr", "fo", "sfo", "jfo", "cdr", "sr", "cmdr"]);
const words = n => String(n || "").toLowerCase().replace(/\(.*?\)/g, " ").split(/[^a-z]+/).filter(w => w.length > 1 && !TITLES.has(w));
// A name matches when all the words of the shorter name (at least two) are in the longer one, in any order.
const sameName = (a, b) => { const [s, l] = a.length <= b.length ? [a, b] : [b, a]; return s.length >= 2 && s.every(w => l.includes(w)); };
const exactName = (a, b) => a.length === b.length && sameName(a, b);
// Exact names (same words, any order) first; a shorter or longer form of the name only when there is no exact one.
const byName = (people, w) => { const ex = people.filter(p => exactName(w, p.w)); return (ex.length ? ex : people.filter(p => sameName(w, p.w))).slice(0, 8); };
async function sha(s) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); }

export class CrewBook {
  constructor(state) { this.storage = state.storage; this.people = null; }
  async all() {
    if (this.people) return this.people;
    const parts = await this.storage.list({ prefix: "p:" }); this.people = [];
    for (const [, v] of parts) this.people.push(...v);
    this.people.forEach(p => { p.w = words(p.name); p.k = (p.ids || []).map(normId).filter(Boolean); });
    return this.people;
  }
  async fetch(req) {
    const u = new URL(req.url), json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
    if (u.pathname === "/load") { // {code_sha256, people: [{ids: [...], name, airline, phone}]}
      const d = await req.json();
      if (!/^[0-9a-f]{64}$/.test(d.code_sha256 || "") || !Array.isArray(d.people)) return json({ error: "Bad directory" }, 400);
      const phonesOf = p => (Array.isArray(p.phones) ? p.phones : [p.phone]).filter(Boolean).map(x => String(x).slice(0, 30)).slice(0, 4);
      const people = d.people.filter(p => p && p.name && phonesOf(p).length).map(p => ({ ids: (Array.isArray(p.ids) ? p.ids : [p.ids]).filter(Boolean).map(String).slice(0, 4), name: String(p.name).slice(0, 80), rank: String(p.rank || "").slice(0, 40), airline: String(p.airline || "").slice(0, 60), phones: phonesOf(p) }));
      await this.storage.delete([...(await this.storage.list({ prefix: "p:" })).keys()]);
      for (let i = 0, n = 0; i < people.length; i += 400, n++) await this.storage.put("p:" + String(n).padStart(4, "0"), people.slice(i, i + 400));
      await this.storage.put("code", d.code_sha256); this.people = null;
      return json({ ok: true, people: people.length });
    }
    if (u.pathname === "/find") {
      const { ip, q } = await req.json(); let ask;
      try { ask = JSON.parse(q); } catch { return json({ error: "Bad request" }, 400); }
      const hour = Math.floor(Date.now() / 3600e3), useK = "u:" + ip + ":" + hour, badK = "b:" + ip + ":" + hour;
      const used = (await this.storage.get(useK)) || 0, bad = (await this.storage.get(badK)) || 0;
      if (used >= 60 || bad >= 10) return json({ error: "Too many requests. Try again in an hour." }, 429);
      await this.storage.put(useK, used + 1);
      if (Math.random() < 0.05) { const old = [...(await this.storage.list({ prefix: "u:" })).keys(), ...(await this.storage.list({ prefix: "b:" })).keys()].filter(k => +k.split(":").pop() < hour); for (let i = 0; i < old.length; i += 128) await this.storage.delete(old.slice(i, i + 128)); }
      const code = await this.storage.get("code");
      if (!code || await sha(String(ask.code || "").trim().toUpperCase()) !== code) { await this.storage.put(badK, bad + 1); return json({ error: "The crew code isn't right." }, 401); }
      const people = await this.all(), out = [];
      for (const a of (Array.isArray(ask.pilots) ? ask.pilots : []).slice(0, 6)) {
        const id = normId(a.sid), w = words(a.name);
        const byId = id ? people.filter(p => p.k.includes(id)) : [];
        const found = byId.length ? byId.map(p => ({ by: "id", p })) : w.length >= 2 ? byName(people, w).map(p => ({ by: "name", p })) : [];
        out.push({ sid: a.sid || "", name: a.name || "", matches: found.map(({ by, p }) => ({ by, name: p.name, rank: p.rank || "", airline: p.airline, phones: p.phones })) });
      }
      return json({ pilots: out });
    }
    return new Response("Not found", { status: 404 });
  }
}

async function hash(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 4).map(b => b.toString(16).padStart(2, "0")).join("");
}
// Counts recent uses with the Worker's cache; true once `max` is reached within `secs`.
async function seen(key, secs, max) {
  if (typeof caches === "undefined" || !caches.default) return false;
  const k = new Request("https://relay.internal/" + key);
  const hit = await caches.default.match(k), n = hit ? +(await hit.text()) || 0 : 0;
  if (n >= max) return true;
  await caches.default.put(k, new Response(String(n + 1), { headers: { "Cache-Control": "max-age=" + secs } }));
  return false;
}

// ---------- iPhone sync mailbox ----------
// The shortcut posts "CVS1.<id>.<iv>.<ciphertext>": AES-GCM, encrypted on the phone. Only that text is kept, for 15 minutes at most.
const SYNC_RE = /^CVS1\.([0-9a-f]{32})\.[A-Za-z0-9+/=]{16}\.[A-Za-z0-9+/=]{24,}$/;
async function sync(req, env, path, origin) {
  const app = APP_ORIGINS.includes(origin);
  const c = { "Access-Control-Allow-Origin": app ? origin : APPS[0], "Vary": "Origin", "Cache-Control": "no-store" };
  if (req.method === "OPTIONS") return new Response(null, { headers: { ...c, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
  if (!env.SYNCBOX) return new Response("No storage", { status: 500, headers: c });
  const slot = id => env.SYNCBOX.get(env.SYNCBOX.idFromName(id));
  if (req.method === "POST" && path === "/sync") {
    // Sent through crewvault.pages.dev/sync (functions/sync.js): limit by the pilot's own address, which the site passes on,
    // and cap everything that comes that way, as the passed-on address can't be checked.
    const fwd = req.headers.get("X-CV-Client-IP");
    if (fwd && await seen("sync/fwd", 3600, 5000)) return new Response("Too many syncs: try again in an hour.", { status: 429 });
    const ip = await hash(fwd || req.headers.get("CF-Connecting-IP") || "?");
    if (await seen("sync/" + ip, 3600, 60)) return new Response("Too many syncs: try again in an hour.", { status: 429 });
    const body = (await req.text()).trim();
    if (body.length > 3000000) return new Response("Too large", { status: 413 });
    const m = SYNC_RE.exec(body);
    if (!m) return new Response(/^CVSYNC-NOCODE/.test(body) ? "No sync code: open CrewVault, tap Open Crew Access in Safari, then run CrewVault Sync again." : "Not a CrewVault sync", { status: 400 });
    await slot(m[1]).fetch("https://sync/put", { method: "POST", body });
    return new Response("Sent to CrewVault", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  if (req.method === "GET" && path.startsWith("/sync/")) {
    if (!app) return new Response("Forbidden", { status: 403, headers: c });
    const id = path.slice(6);
    if (!/^[0-9a-f]{32}$/.test(id)) return new Response("Bad id", { status: 400, headers: c });
    const r = await slot(id).fetch("https://sync/take");
    return new Response(r.status === 200 ? await r.text() : null, { status: r.status, headers: { ...c, "Content-Type": "text/plain" } });
  }
  return new Response("Method not allowed", { status: 405, headers: c });
}
export class SyncBox {
  constructor(state) { this.state = state; this.storage = state.storage; }
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/put") {
      const body = await req.text(), parts = [];
      for (let i = 0; i < body.length; i += 100000) parts.push(body.slice(i, i + 100000));
      await this.storage.deleteAll();
      const o = { n: parts.length, at: Date.now() }; parts.forEach((p, i) => o["c" + i] = p);
      await this.storage.put(o);
      await this.storage.setAlarm(Date.now() + 15 * 60000);
      return new Response(null, { status: 204 });
    }
    if (u.pathname === "/take") {
      const n = await this.storage.get("n");
      if (!n) return new Response(null, { status: 204 });
      const got = await this.storage.get(Array.from({ length: n }, (_, i) => "c" + i));
      const body = Array.from({ length: n }, (_, i) => got.get("c" + i) || "").join("");
      await this.storage.deleteAll(); await this.storage.deleteAlarm();
      return new Response(body, { status: 200 });
    }
    return new Response("Not found", { status: 404 });
  }
  async alarm() { await this.storage.deleteAll(); }
}
