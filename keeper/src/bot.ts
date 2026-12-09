// What the bot says back to /start, /stop and /status. Pure logic over the
// store, so it is the same on Vercel or any other host.

import { ADDRESS_RE, addressesOf, cooldown, link, unlinkChat } from "./store.js";
import { nextText, ordersText, positionText, yieldText } from "./format.js";
import { parseCommand, sendMessage, type Update } from "./telegram.js";

const HELP =
  "Hearth alerts.\n\n" +
  "Open the Hearth app and tap Connect Telegram, or send:\n" +
  "/start <your g1... address>\n" +
  "/status    which addresses this chat follows\n" +
  "/position  your stake, reserve and orders\n" +
  "/yield     spendable yield\n" +
  "/orders    your standing orders\n" +
  "/next      the next payout\n" +
  "/payout    run your payouts now\n" +
  "Add an address after a command to look at another one. Deposits and withdrawals are signed in the Hearth app.\n" +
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
  } else if (["/position", "/yield", "/orders", "/next", "/payout"].includes(c.cmd)) {
    await account(c.chatId, c.cmd, c.arg);
  } else {
    await sendMessage(c.chatId, HELP);
  }
}

async function account(chatId: string, cmd: string, arg: string): Promise<void> {
  const addr = arg || (await addressesOf(chatId))[0] || "";
  if (!ADDRESS_RE.test(addr)) {
    return void (await sendMessage(chatId, "Tell me which address: " + cmd + " g1... (or /start g1... first)."));
  }
  try {
    if (cmd === "/payout") {
      // Only for addresses this chat follows, and at most once a minute.
      if (!(await addressesOf(chatId)).includes(addr)) {
        return void (await sendMessage(chatId, "Connect this address first with /start " + addr));
      }
      if (!(await cooldown(`payout:${chatId}`, 60))) {
        return void (await sendMessage(chatId, "Please wait a minute between payout runs."));
      }
      await sendMessage(chatId, "Running payouts for " + addr + "…");
      // Loaded only when needed, so a problem in the chain library can never
      // stop /start, /stop or /status from working.
      const { tickOwner } = await import("./chain.js");
      const { describe } = await import("./keeper.js");
      const res = await tickOwner(addr);
      const walk: unknown[] = [res];
      const lines: string[] = [];
      const seen = (v: unknown, d: number): void => {
        if (d > 8 || v === null || typeof v !== "object") return;
        if (Array.isArray(v)) return v.forEach((x) => seen(x, d + 1));
        const o = v as Record<string, unknown>;
        if (typeof o.type === "string" && Array.isArray(o.attrs)) lines.push(...describe([o as never]));
        Object.values(o).forEach((x) => seen(x, d + 1));
      };
      walk.forEach((x) => seen(x, 0));
      return void (await sendMessage(chatId, lines.length ? lines.join("\n") : "Nothing was due yet."));
    }
    const { readPosition } = await import("./chain.js");
    const p = await readPosition(addr);
    if (!p) return void (await sendMessage(chatId, "No Hearth account for " + addr + " yet."));
    const text = { "/position": positionText, "/yield": yieldText, "/orders": ordersText, "/next": nextText }[cmd]!(p);
    await sendMessage(chatId, text);
  } catch (err) {
    const msg = String(err);
    await sendMessage(
      chatId,
      msg.includes("too recently") ? "Payouts already ran a moment ago. Try again shortly." : "Could not do that right now. Try again in a minute.",
    );
    console.error(cmd, msg.slice(0, 200));
  }
}
