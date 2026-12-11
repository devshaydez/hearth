// Called by the app right after a transaction. It only reads the chain's log
// and sends alerts that were not sent yet, so it is safe for anyone to call.
import { alertOwner } from "../src/alerts.js";
import { ADDRESS_RE, cooldown } from "../src/store.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS" };

export async function GET(request: Request): Promise<Response> {
  const addr = new URL(request.url).searchParams.get("addr") ?? "";
  if (!ADDRESS_RE.test(addr)) return Response.json({ ok: false }, { status: 400, headers: CORS });
  try {
    if (!(await cooldown(`notify:${addr}`, 10))) return Response.json({ ok: true, skipped: true }, { headers: CORS });
    return Response.json({ ok: true, sent: await alertOwner(addr) }, { headers: CORS });
  } catch (err) {
    console.error("notify failed:", String(err).slice(0, 160));
    return Response.json({ ok: false }, { status: 500, headers: CORS });
  }
}
export const OPTIONS = () => new Response(null, { headers: CORS });
