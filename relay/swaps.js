// Flight & Leave Swap boards for CrewVault (part of the roster-relay Worker).
// A pilot offers one flight or some leave days; crew of the same airline, the same rank group (Captains & Commanders,
// or First Officers) and the same base see it. It is only an offer: every swap still goes through the company.
//
// A "flight" offer can also be a simulator duty (flight.kind "sim").
// POST /swap/<op>  with JSON {board: {al, grp, base}, ...}
//   list      offers on the board (each pilot's own offers come with the requests on them)
//   offer     post an offer: {offer: {mode: "flight"|"leave", flight|leave, want, note, name, wa}}
//   withdraw, done   remove one's own offer: {id}
//   interest  "I'm interested" on someone's offer: {id, msg, name, wa}
//   reply, decline, seen   the poster answers a request: {id, rid, msg}
//   contact   a WhatsApp link to the other pilot, only if they turned their WhatsApp button on: {id, rid?}
// Who is asking: a signed-in CrewVault account (Authorization: Bearer, checked with the accounts gate), or, for the
// test app only, a random id kept on the test phone (X-CV-Test), whose offers live on separate test boards.
// Only what a pilot types into the offer is kept: never the roster, staff ID or phone number in the list.
// Offers are removed when withdrawn, marked as swapped, or once their dates have passed.

const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const GROUPS = new Set(["cap", "fo", "cc"]);
const AIRLINES = new Set(["ai", "aix", "akasa", "indigo", "other"]);
const WANTS = new Set(["any", "dates", "off", "leave", "similar"]);
const MAX_DAYS = 15, MAX_ITEMS = 8; // a pattern: up to 15 days, each with up to 8 flights or sims
const MAX_OPEN = 10, MAX_BOARD = 300, MAX_REQS = 30, PER_DAY = 40;

const str = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const day = s => { s = String(s || ""); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z")) ? s : ""; };
const iso = s => { const t = Date.parse(String(s || "")); return isNaN(t) ? "" : new Date(t).toISOString(); };
const today = () => new Date().toISOString().slice(0, 10);
const okPhone = p => /^\+[1-9]\d{7,14}$/.test(p);
const normPhone = s => { const d = String(s || "").replace(/[^\d+]/g, ""); return d.startsWith("+") ? "+" + d.slice(1).replace(/\+/g, "") : /^[6-9]\d{9}$/.test(d) ? "+91" + d : "+" + d; };

async function seen(key, secs, max) { // counts recent uses with the Worker's cache
  if (typeof caches === "undefined" || !caches.default) return false;
  const k = new Request("https://relay.internal/" + key);
  const hit = await caches.default.match(k), n = hit ? +(await hit.text()) || 0 : 0;
  if (n >= max) return true;
  await caches.default.put(k, new Response(String(n + 1), { headers: { "Cache-Control": "max-age=" + secs } }));
  return false;
}

export async function swaps(req, env, path, cors) {
  const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!env.SWAPS) return json({ error: "Swaps aren't switched on yet." }, 503);
  const op = path.slice(6);
  if (!/^(list|offer|withdraw|done|interest|reply|decline|seen|contact)$/.test(op)) return json({ error: "Not found" }, 404);
  const ip = await sha("swapip|" + (req.headers.get("CF-Connecting-IP") || "?"));
  if (await seen("swap/" + ip.slice(0, 16), 3600, 600)) return json({ error: "Too many requests: try again in a while." }, 429);
  const t = await req.text();
  if (t.length > 8000) return json({ error: "That's too long." }, 413);
  let body; try { body = JSON.parse(t || "{}"); } catch { return json({ error: "Bad request" }, 400); }

  // Who is asking.
  let uid = "", ns = "";
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const testId = req.headers.get("X-CV-Test") || "";
  if (token && env.ACCOUNTS && env.ACCOUNT_SECRET) {
    const gate = env.ACCOUNTS.get(env.ACCOUNTS.idFromName("gate"));
    const r = await gate.fetch("https://do/whoami", { method: "POST", body: JSON.stringify({ tok: await sha("tok|" + token) }) });
    if (r.status !== 200) return json({ error: "You've been signed out. Please sign in again.", signin: true }, 401);
    uid = await sha("swap|" + (await r.json()).acct); ns = "l";
  } else if (/^[0-9a-f]{32}$/.test(testId) && body.test === true) {
    uid = await sha("swapt|" + testId); ns = "t";
  } else return json({ error: "Sign in to use Swaps.", signin: true }, 401);

  const b = body.board || {}, al = String(b.al || ""), grp = String(b.grp || ""), base = String(b.base || "").toUpperCase();
  if (!AIRLINES.has(al) || !GROUPS.has(grp) || !/^[A-Z]{3}$/.test(base)) return json({ error: "Add your airline, rank and base in Settings first." }, 400);
  const board = env.SWAPS.get(env.SWAPS.idFromName([ns, al, grp, base].join("|")));
  const r = await board.fetch("https://board/" + op, { method: "POST", body: JSON.stringify({ ...body, uid, now: Date.now() }) });
  return new Response(await r.text(), { status: r.status, headers: { ...cors, "Content-Type": "application/json" } });
}

// One board: offers kept as "o:<id>", and a daily count of each pilot's posts and requests as "n:<uid>".
export class SwapBoard {
  constructor(state) { this.storage = state.storage; }
  async fetch(req) {
    const op = new URL(req.url).pathname.slice(1), q = await req.json(), uid = q.uid, now = q.now || Date.now();
    const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });
    const all = await this.prune();
    const get = id => all.find(o => o.id === String(id || ""));
    const save = o => this.storage.put("o:" + o.id, o);
    const count = async () => { const k = "n:" + uid, d = today(), c = (await this.storage.get(k)) || { d, n: 0 };
      if (c.d !== d) { c.d = d; c.n = 0; } if (c.n >= PER_DAY) return false; c.n++; await this.storage.put(k, c); return true; };

    if (op === "list") return json({ offers: all.map(o => this.view(o, uid)) });

    if (op === "offer") {
      const x = q.offer || {}, mode = x.mode === "leave" ? "leave" : "flight";
      if (all.filter(o => o.uid === uid).length >= MAX_OPEN) return json({ error: `You can have up to ${MAX_OPEN} offers at a time. Withdraw one first.` }, 429);
      if (all.length >= MAX_BOARD) return json({ error: "This board is full right now. Try again later." }, 429);
      const o = { id: hex(crypto.getRandomValues(new Uint8Array(8))), uid, mode, at: now, name: str(x.name, 40), note: str(x.note, 200), reqs: [] };
      if (!o.name) return json({ error: "Add your name first." }, 400);
      if (mode === "flight") {
        // One duty (flight.*), or a pattern of days (days: [{date, lay, items: [flight or sim]}]): a 3- to 7-day pattern, several sims.
        const one = f => { const sim = f.kind === "sim";
          const fl = { kind: sim ? "sim" : "flight", no: str(f.no, 16).toUpperCase().replace(/\s/g, ""), date: day(f.date), route: str(f.route, 40).toUpperCase(), stn: str(f.stn, 3).toUpperCase(),
            dep: iso(f.dep), arr: iso(f.arr), rep: iso(f.rep), blk: Math.max(0, Math.min(1440, Math.round(+f.blk || 0))), ac: str(f.ac, 12) };
          if (sim) { if (!fl.no) fl.no = "SIM"; if (!/^([A-Z]{3})?$/.test(fl.stn) || (fl.route && !/^[A-Z]{3}([–-][A-Z]{3}){0,8}$/.test(fl.route))) fl.route = fl.stn = ""; }
          return fl.no && fl.date && (sim || /^[A-Z]{3}([–-][A-Z]{3}){1,8}$/.test(fl.route)) ? fl : null; };
        const raw = Array.isArray(x.days) ? x.days : x.flight ? [{ date: (x.flight || {}).date, items: [x.flight] }] : [];
        const seen = new Set(), days = [];
        for (const d0 of raw.slice(0, MAX_DAYS + 1)) {
          const d = day((d0 || {}).date); if (!d || seen.has(d)) continue; seen.add(d);
          const items = (Array.isArray(d0.items) ? d0.items : []).slice(0, MAX_ITEMS).map(f => one({ ...f, date: d }));
          if (items.some(i => !i)) return json({ error: "Choose flights or simulator duties from your roster." }, 400);
          const lay = /^[A-Z]{3}$/.test(String(d0.lay || "").toUpperCase()) ? String(d0.lay).toUpperCase() : "";
          days.push({ date: d, items, lay });
        }
        days.sort((a, b) => (a.date < b.date ? -1 : 1));
        if (!days.length || !days.some(d => d.items.length)) return json({ error: "Choose a flight or simulator duty from your roster." }, 400);
        if (days.length > MAX_DAYS || Date.parse(days[days.length - 1].date) - Date.parse(days[0].date) > 30 * 864e5) return json({ error: `Choose up to ${MAX_DAYS} days at a time.` }, 400);
        o.days = days; o.flight = days.find(d => d.items.length).items[0]; o.until = days[days.length - 1].date;
      } else {
        const l = x.leave || {}, from = day(l.from), to = day(l.to);
        if (!from || !to || to < from || Date.parse(to) - Date.parse(from) > 60 * 864e5) return json({ error: "Choose the leave dates (up to 60 days)." }, 400);
        o.leave = { type: str(l.type, 8).toUpperCase() || "Leave", from, to }; o.until = to;
      }
      if (o.until < today()) return json({ error: "That date has already passed." }, 400);
      const w = x.want || {}, kind = WANTS.has(w.kind) ? w.kind : "any", wf = day(w.from), wt = day(w.to);
      o.want = { kind };
      if (kind === "dates") { if (!wf) return json({ error: "Choose the dates you'd like instead." }, 400); o.want.from = wf; o.want.to = wt && wt >= wf ? wt : wf; }
      const wa = x.wa ? normPhone(x.wa) : "";
      if (x.wa && !okPhone(wa)) return json({ error: "That WhatsApp number doesn't look right. Include the country code, e.g. +91." }, 400);
      o.wa = wa;
      if (!(await count())) return json({ error: "That's a lot for one day. Try again tomorrow." }, 429);
      await save(o);
      return json({ ok: true, offer: this.view(o, uid) });
    }

    const o = get(q.id);
    if (!o) return json({ error: "This offer has been withdrawn or has passed." }, 404);
    const mine = o.uid === uid, rq = rid => o.reqs.find(r => r.rid === String(rid || ""));

    if (op === "withdraw" || op === "done") {
      if (!mine) return json({ error: "Not your offer." }, 403);
      await this.storage.delete("o:" + o.id);
      return json({ ok: true });
    }
    if (op === "interest") {
      if (mine) return json({ error: "That's your own offer." }, 400);
      const name = str(q.name, 40), msg = str(q.msg, 200), wa = q.wa ? normPhone(q.wa) : "";
      if (!name) return json({ error: "Add your name first." }, 400);
      if (q.wa && !okPhone(wa)) return json({ error: "That WhatsApp number doesn't look right. Include the country code, e.g. +91." }, 400);
      let r = o.reqs.find(r => r.uid === uid);
      if (!r) { if (o.reqs.length >= MAX_REQS) return json({ error: "This offer already has many requests." }, 429);
        if (!(await count())) return json({ error: "That's a lot for one day. Try again tomorrow." }, 429);
        r = { rid: hex(crypto.getRandomValues(new Uint8Array(6))), uid }; o.reqs.push(r); }
      Object.assign(r, { name, msg, wa, at: now, state: "new", reply: "" });
      await save(o);
      return json({ ok: true, offer: this.view(o, uid) });
    }
    if (op === "reply" || op === "decline" || op === "seen") {
      if (!mine) return json({ error: "Not your offer." }, 403);
      if (op === "seen") { o.reqs.forEach(r => { if (r.state === "new") r.state = "seen"; }); await save(o); return json({ ok: true }); }
      const r = rq(q.rid); if (!r) return json({ error: "That request was withdrawn." }, 404);
      if (op === "decline") r.state = "declined";
      else { const msg = str(q.msg, 200); if (!msg) return json({ error: "Write a reply first." }, 400); r.state = "replied"; r.reply = msg; r.rat = now; }
      await save(o);
      return json({ ok: true, offer: this.view(o, uid) });
    }
    if (op === "contact") {
      const to = mine ? (rq(q.rid) || {}).wa : o.wa;
      if (!to) return json({ error: "This pilot hasn't turned on their WhatsApp button. Tap I'm interested instead." }, 404);
      const nd = (o.days || []).length, what = o.mode === "flight" ? (nd > 1 ? `${nd}-day ${o.days.every(d => d.items.every(i => i.kind === "sim")) ? "simulator duties" : "pattern"} from ${o.days[0].date} to ${o.days[nd - 1].date}` : `${o.flight.kind === "sim" ? "simulator duty" : o.flight.no} on ${o.flight.date}`) : `${o.leave.type} leave ${o.leave.from} to ${o.leave.to}`;
      const text = mine ? `Hi, about your interest in my swap offer (${what}) on CrewVault.` : `Hi, I saw your swap offer on CrewVault: ${what}.`;
      return json({ link: "https://wa.me/" + to.slice(1) + "?text=" + encodeURIComponent(text) });
    }
    return json({ error: "Not found" }, 404);
  }
  // What a pilot sees: never another pilot's id or number, only whether they have a WhatsApp button.
  view(o, uid) {
    const v = { id: o.id, mode: o.mode, mine: o.uid === uid, at: o.at, name: o.name, note: o.note, hasWa: !!o.wa, want: o.want, flight: o.flight, days: o.days, leave: o.leave };
    const pub = r => ({ rid: r.rid, name: r.name, msg: r.msg, at: r.at, state: r.state, reply: r.reply || "", hasWa: !!r.wa });
    if (v.mine) v.reqs = o.reqs.map(pub);
    else { const r = o.reqs.find(r => r.uid === uid); if (r) v.myReq = pub(r); }
    return v;
  }
  // Offers whose dates have passed are deleted (a day's grace for time zones).
  async prune() {
    const m = await this.storage.list({ prefix: "o:" }), old = [], out = [];
    const cut = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    for (const [k, o] of m) (o.until < cut ? old : out).push(o.until < cut ? k : o);
    if (old.length) await this.storage.delete(old);
    return out.sort((a, b) => (a.until < b.until ? -1 : a.until > b.until ? 1 : b.at - a.at));
  }
}
