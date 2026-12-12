// Public and read-only: the keeper's recent transactions (hash, kind, note).
// Everything here is already public on the chain.
import { listTxs } from "../src/store.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS" };

export async function GET(request: Request): Promise<Response> {
  const owner = new URL(request.url).searchParams.get("owner") ?? "";
  try {
    const all = await listTxs(40);
    const rows = all.filter((r) => r.kind === "Harvest" || !owner || r.owner === owner);
    return Response.json({ ok: true, txs: rows }, { headers: CORS });
  } catch {
    return Response.json({ ok: false, txs: [] }, { status: 503, headers: CORS });
  }
}
export const OPTIONS = () => new Response(null, { headers: CORS });
