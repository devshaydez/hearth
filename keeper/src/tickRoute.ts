// Source of api/tick.js (a single bundled file, see package.json "build").
// Vercel Cron and the pinger send "Authorization: Bearer $CRON_SECRET".
// "?owner=g1..." runs just that owner (used by the bot's /payout).
import { runOnce, listOwners } from "./keeper.js";
import { alertAll } from "./alerts.js";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("forbidden", { status: 403 });
  }
  const owner = new URL(request.url).searchParams.get("owner") ?? undefined;
  if (owner !== undefined && !/^g1[0-9a-z]{38}$/.test(owner)) {
    return new Response("bad owner", { status: 400 });
  }
  try {
    const lines = await runOnce(owner);
    // Alerts come from the vault's on-chain log, whoever started the run.
    await alertAll(await listOwners());
    return Response.json({ ok: true, lines });
  } catch (err) {
    console.error("tick failed:", String(err).slice(0, 300));
    return Response.json({ ok: false, error: String(err).slice(0, 200) }, { status: 500 });
  }
}
