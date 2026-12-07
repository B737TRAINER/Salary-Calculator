// Calendar relay and error reports for Salary Calculator (Cloudflare Worker).
// GET  /?url=…  fetches your roster calendar link and passes it straight back to the app.
//               Nothing is stored or logged. Only calendar hosts in HOSTS can be fetched,
//               so it can't be used as an open proxy.
// POST /report  takes an automatic error report from the app and keeps it in the ReportBox
//               (a Durable Object on Cloudflare's free plan) until it is collected.
// GET  /reports and POST /reports/ack  let the daily job in the private repository
//               B737TRAINER/Salary-Calculator-Reports collect the reports and file them together
//               as one GitHub issue a day. The job proves who it is with GitHub's own sign-in token (OIDC),
//               so no password or token is stored anywhere.
// Only the app's website may send reports or use the calendar relay.
const APP = "https://b737trainer.github.io";
const HOSTS = [/(^|\.)icloud\.com$/i, /^calendar\.google\.com$/i, /(^|\.)cae\.com$/i, /(^|\.)airroster\.com$/i];

// The only GitHub repository allowed to collect reports (its permanent id, so a renamed or
// recreated repository can't take over).
const REPORT_REPO_ID = "1486774294"; // B737TRAINER/Salary-Calculator-Reports (private)
const AUDIENCE = "roster-relay";

export default {
  async fetch(req, env = {}, ctx) {
    const cors = { "Access-Control-Allow-Origin": APP, "Vary": "Origin", "Cache-Control": "no-store" };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" } });
    const path = new URL(req.url).pathname;
    if (path === "/reports" || path === "/reports/ack") return collect(req, env, path);
    const origin = req.headers.get("Origin");
    if (origin && origin !== APP) return new Response("Forbidden", { status: 403 });
    if (req.method === "POST" && path === "/report") {
      if (origin !== APP) return new Response("Forbidden", { status: 403 });
      const text = await req.text(); // read now: the body can't be read once the answer has gone back
      const job = fileReport(req, env, text).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      return new Response(null, { status: 204, headers: cors });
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
  .replace(/\b(?:https?|webcals?):\/\/(?!b737trainer\.github\.io)[^\s)"'`]+/gi, "[link]")
  .replace(/\d{6,}/g, "[number]")
  .replace(/[`<>]/g, "'")
  .slice(0, n);
// Roster lines arrive as their layout only (letters A, digits 9); anything else is dropped.
const shapeOnly = v => typeof v === "string" && /^[A9\s:.,\-–\/|()+*#'&]*$/.test(v) ? v.slice(0, 200) : null;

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
