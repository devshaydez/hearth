// Telegram webhook. Register it once with setWebhook (see docs/TELEGRAM.md).
import { handleUpdate } from "../src/bot.js";

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return new Response("forbidden", { status: 403 });
  }
  try {
    await handleUpdate(await request.json());
  } catch (err) {
    console.error("update failed:", err);
  }
  // Always 200 so Telegram does not retry a bad update forever.
  return new Response("ok");
}
