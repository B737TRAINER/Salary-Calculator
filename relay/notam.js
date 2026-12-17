// NOTAMs for a sector (part of the roster-relay Worker), from the FAA NOTAM API (free, worldwide, India included).
// GET /notam?ids=VIDP,OMDB,OMSJ  (up to 6 ICAO codes) → {at, ap: {VIDP: [{n, q, from, to, est, sched, txt, lo, hi}], …}, miss: [ids that failed]}
// The FAA key is set in Cloudflare (Workers > roster-relay > Settings > Variables and Secrets) as the secrets
// FAA_CLIENT_ID and FAA_CLIENT_SECRET, never here and never in the app. Only the app's own websites may ask.
// Each airport's list is kept in the Worker's cache for 15 minutes, so the FAA is asked once per airport however many
// pilots look. Nothing about the pilot is sent or kept.
const FAA = "https://external-api.faa.gov/notamapi/v1/notams";
const TTL = 900;
const okIds = s => [...new Set(String(s || "").toUpperCase().split(",").map(x => x.trim()).filter(x => /^[A-Z]{4}$/.test(x)))].slice(0, 6);

// "2026-12-17T21:30:00.000Z" or "PERM" (or with "EST") → ms since 1970, or null for permanent
const when = v => { if (!v || /PERM/i.test(v)) return null; const t = Date.parse(String(v).replace(/EST$/i, "")); return isNaN(t) ? null : t; };

// One FAA item → the few fields the app uses
export function slim(item) {
  const core = (item && item.properties && item.properties.coreNOTAMData) || {}, n = core.notam || {};
  const icao = (core.notamTranslation || []).find(t => t && t.type === "ICAO");
  let txt = String(n.text || "").trim();
  if (!txt && icao && icao.formattedText) { const m = String(icao.formattedText).match(/E\)\s*([\s\S]*?)(?:\n[FG]\)|$)/); txt = (m ? m[1] : icao.formattedText).trim(); }
  if (!txt) return null;
  const end = String(n.effectiveEnd || "");
  return {
    n: String(n.number || n.id || "").trim(), q: String(n.selectionCode || "").toUpperCase().trim(),
    from: when(n.effectiveStart), to: when(end), est: /EST/i.test(end), sched: String(n.schedule || "").trim(),
    txt: txt.replace(/\s+\n/g, "\n").slice(0, 2000),
    lo: n.minimumFL != null && n.minimumFL !== "" ? String(n.minimumFL) : "", hi: n.maximumFL != null && n.maximumFL !== "" ? String(n.maximumFL) : ""
  };
}

async function one(id, env) {
  const out = [];
  for (let page = 1; page <= 3; page++) {
    const r = await fetch(`${FAA}?icaoLocation=${id}&pageSize=1000&pageNum=${page}`, { headers: { client_id: env.FAA_CLIENT_ID, client_secret: env.FAA_CLIENT_SECRET, Accept: "application/json", "User-Agent": "CrewVault-relay" } });
    if (!r.ok) throw new Error("faa " + r.status);
    const j = await r.json();
    for (const it of j.items || []) { const s = slim(it); if (s) out.push(s); }
    if (!j.totalPages || page >= j.totalPages) break;
  }
  // Newest first; the same NOTAM can come back twice across pages
  const seen = new Set();
  return out.filter(x => { const k = x.n + "|" + x.txt.slice(0, 60); if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => (b.from || 0) - (a.from || 0));
}

export async function notam(req, env, ctx, cors) {
  const json = (v, status = 200, age = 0) => new Response(JSON.stringify(v), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": age ? "public, max-age=" + age : "no-store" } });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  if (!env.FAA_CLIENT_ID || !env.FAA_CLIENT_SECRET) return json({ error: "NOTAMs are coming soon.", setup: false }, 503);
  const ids = okIds(new URL(req.url).searchParams.get("ids"));
  if (!ids.length) return json({ error: "No airports" }, 400);
  const cache = typeof caches !== "undefined" && caches.default, ap = {}, miss = [];
  await Promise.all(ids.map(async id => {
    const key = new Request("https://relay.internal/notam/" + id);
    if (cache) { const hit = await cache.match(key); if (hit) { ap[id] = await hit.json(); return; } }
    try {
      ap[id] = await one(id, env);
      if (cache) { const job = cache.put(key, new Response(JSON.stringify(ap[id]), { headers: { "Cache-Control": "max-age=" + TTL } })); if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job; }
    } catch (e) { miss.push(id); }
  }));
  if (miss.length === ids.length) return json({ error: "NOTAMs couldn't be loaded from the FAA. Try again in a minute." }, 502);
  return json({ at: Date.now(), ap, miss }, 200, miss.length ? 0 : 300);
}
