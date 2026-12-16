// crewvault.pages.dev/sync: the address the iPhone CrewVault Sync shortcut sends to, so iPhone's
// "Allow … to send" question names CrewVault's own site. It passes the already-encrypted roster on to
// the relay (relay/worker.js, /sync), which keeps it for CrewVault to collect. Nothing is read or kept here.
const RELAY = "https://roster-relay.sanjay7dudi.workers.dev/sync";
export async function onRequestPost({ request }) {
  const body = await request.text();
  if (body.length > 3000000) return new Response("Too large", { status: 413 });
  const r = await fetch(RELAY, { method: "POST", body,
    headers: { "Content-Type": "text/plain", "X-CV-Client-IP": request.headers.get("CF-Connecting-IP") || "" } });
  return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
}
