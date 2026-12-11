// Public and read-only: is any Telegram chat linked to this address?
// Used by the app to show "Telegram connected". Returns only a boolean.
import { ADDRESS_RE, isLinked } from "../src/store.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS" };

export async function GET(request: Request): Promise<Response> {
  const addr = new URL(request.url).searchParams.get("addr") ?? "";
  if (!ADDRESS_RE.test(addr)) return Response.json({ ok: false }, { status: 400, headers: CORS });
  try {
    return Response.json({ ok: true, linked: await isLinked(addr) }, { headers: CORS });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: CORS });
  }
}
export const OPTIONS = () => new Response(null, { headers: CORS });
