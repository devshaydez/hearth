// Runs one keeper pass. Vercel Cron sends "Authorization: Bearer $CRON_SECRET".
import { runOnce } from "../src/keeper.js";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("forbidden", { status: 403 });
  }
  await runOnce();
  return new Response("done");
}
