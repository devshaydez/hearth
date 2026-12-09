// What the bot says back to /start, /stop and /status. Pure logic over the
// store, so it is the same on Vercel or any other host.

import { ADDRESS_RE, addressesOf, link, unlinkChat } from "./store.js";
import { parseCommand, sendMessage, type Update } from "./telegram.js";

const HELP =
  "Hearth alerts.\n\n" +
  "Open the Hearth app and tap Connect Telegram, or send:\n" +
  "/start <your g1... address>\n" +
  "/status  see which addresses this chat follows\n" +
  "/stop    stop all alerts in this chat";

export async function handleUpdate(u: Update): Promise<void> {
  const c = parseCommand(u);
  if (!c) return;
  if (c.cmd === "/start") {
    if (!ADDRESS_RE.test(c.arg)) return void (await sendMessage(c.chatId, HELP));
    await link(c.chatId, c.arg);
    await sendMessage(
      c.chatId,
      `Connected. You will get alerts for ${c.arg} here: payments sent, ` +
        "missed or short payments, and safety rules that trigger.\n\n" +
        "Note: alerts mirror public chain data. Linking an address does not prove you own it.",
    );
  } else if (c.cmd === "/stop") {
    const n = await unlinkChat(c.chatId);
    await sendMessage(c.chatId, n ? "Stopped. No more alerts in this chat." : "Nothing was connected.");
  } else if (c.cmd === "/status") {
    const a = await addressesOf(c.chatId);
    await sendMessage(c.chatId, a.length ? `Following:\n${a.join("\n")}` : "Not following any address.");
  } else {
    await sendMessage(c.chatId, HELP);
  }
}
