// Telegram alerts are driven by the vault's own on-chain log, not by who
// started the run. That way a payout started from the app, the keeper or
// anyone else is announced exactly once, to the chats linked to that owner.
import { qevalString } from "./chain.js";
import { NET_TAG, chatsFor, cooldown, getSeen, setSeen } from "./store.js";
import { sendMessage } from "./telegram.js";

const sym = (tok: string) => tok.split(".").pop() ?? tok;
const amt = (units: string | number, tok: string) =>
  `${(Number(units) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 })} ${sym(tok)}`;

type Entry = { at: number; kind: string; id: string; amount: string; token: string; extra: string };

export function parseFeed(raw: string): Entry[] {
  if (!raw) return [];
  return raw
    .split(";")
    .map((r) => r.split("|"))
    .filter((f) => f.length >= 7)
    .map((f) => ({ at: Number(f[0]), kind: f[1], id: f[3], amount: f[4], token: f[5], extra: f[6] }))
    .sort((a, b) => a.at - b.at);
}

// Returns the alert text for one log entry, or null if it is not alert-worthy.
export function alertText(e: Entry): string | null {
  switch (e.kind) {
    case "Paid": {
      const cap = Number(e.extra.split(" ")[0] || 0);
      return `Paid ${amt(e.amount, e.token)} on order #${e.id}` + (cap > 0 ? ` (${amt(cap, e.token)} from your deposit).` : " from yield.");
    }
    case "Paid in part": {
      const [cap, left] = e.extra.split(" ").map(Number);
      return `Paid ${amt(e.amount, e.token)} on order #${e.id}. ${amt(left || 0, e.token)} still owed, because yield was short.` + (cap > 0 ? ` ${amt(cap, e.token)} came from your deposit.` : "");
    }
    case "Failed":
      return `Order #${e.id} was not paid: ${e.extra.replace(/_/g, " ").toLowerCase()}.`;
    case "Guard triggered":
      return `Safety rule triggered: ${e.extra.replace(/_/g, " ").toLowerCase()}. An exit was started to protect your deposit.`;
    case "Harvested":
      return `New yield arrived: ${amt(e.amount, e.token)}.`;
    default:
      return null;
  }
}

// Sends alerts for entries newer than the owner's saved cursor. The first time
// an owner is seen, it looks back one day so recent activity still reaches them.
export async function alertOwner(owner: string): Promise<number> {
  const chats = await chatsFor(owner);
  if (chats.length === 0) return 0;
  const entries = parseFeed(await qevalString(`Feed("${owner}", 40)`));
  const now = Math.floor(Date.now() / 1000);
  const cursor = (await getSeen(owner)) ?? now - 86400;
  const fresh = entries.filter((e) => e.at > cursor);
  let sent = 0;
  for (const e of fresh) {
    const text = alertText(e);
    if (!text) continue;
    // A failed order repeats every period; tell the owner once per few hours.
    if (e.kind === "Failed" && !(await cooldown(`fail:${owner}:${e.id}`, 6 * 3600))) continue;
    for (const chat of chats) await sendMessage(chat, `Hearth${NET_TAG ? " (mainnet)" : ""}\n${text}`);
    sent++;
  }
  if (entries.length > 0) await setSeen(owner, Math.max(cursor, ...entries.map((e) => e.at)));
  else await setSeen(owner, now);
  return sent;
}

export async function alertAll(owners: string[]): Promise<void> {
  for (const o of owners) {
    try {
      await alertOwner(o);
    } catch (err) {
      console.error("alerts failed for", o.slice(0, 10), String(err).slice(0, 120));
    }
  }
}
