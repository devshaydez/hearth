// Hearth keeper: calls Harvest, then Tick for every depositor. It needs a key
// only to pay gas. Both functions are permissionless and the contract enforces
// every rule itself, so a leaked or offline keeper cannot break a rule:
// payments are only delayed.

import { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";
import { TransactionEndpoint } from "@gnolang/tm2-js-client";
import { hasClaimable, qevalString } from "./chain.js";
import { sendMessage } from "./telegram.js";
import { pushTx } from "./store.js";

const RPC_URL = process.env.RPC_URL ?? "https://rpc.onyx.testnets.gno.land:443";
const VAULT_PATH =
  process.env.VAULT_PATH ??
  "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault";
const MNEMONIC = process.env.KEEPER_MNEMONIC ?? "";
// Optional public feed. Per-user DMs do not need it.
const TG_CHAT = process.env.TELEGRAM_CHAT_ID ?? "";
// Onyx charges at least 1 ugnot per 1000 gas ("block gas price"), and the price
// can move, so the fee is the floor plus a 50% margin. Tick used about 21M gas
// and Harvest about 46M in testing; the limits below leave room above that.
const GAS_HARVEST = 60_000_000n;
const GAS_TICK = 40_000_000n;
const feeFor = (gas: bigint) => ({
  gas_wanted: gas,
  gas_fee: `${Math.ceil((Number(gas) / 1000) * 1.5)}ugnot`,
});

type Attr = { key: string; value: string };
type ChainEvent = { type?: string; attrs?: Attr[] };

function gns(units: string | undefined): string {
  const n = Number(units ?? "0") / 1e6;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 6 })} GNS`;
}

function short(addr: string | undefined): string {
  return addr ? `${addr.slice(0, 8)}…${addr.slice(-4)}` : "?";
}

function attr(e: ChainEvent, key: string): string | undefined {
  return e.attrs?.find((a) => a.key === key)?.value;
}

// Turns the events of a Tick or Harvest transaction into plain-language lines.
export function describe(events: ChainEvent[]): string[] {
  const lines: string[] = [];
  for (const e of events) {
    switch (e.type) {
      case "OrderPaid":
        lines.push(
          `Paid order ${attr(e, "id")}: ${gns(attr(e, "amount"))}` +
            (attr(e, "fromCapital") !== "0" ? " (part from reserve)" : " (from yield)"),
        );
        break;
      case "OrderPartial":
        lines.push(
          `Paid ${gns(attr(e, "paid"))} on order ${attr(e, "id")}. ` +
            `${gns(attr(e, "owed"))} still owed. Yield was short.`,
        );
        break;
      case "OrderFailed":
        lines.push(`Order ${attr(e, "id")} not paid: ${attr(e, "reason")}.`);
        break;
      case "Harvested":
        lines.push(`Harvested ${attr(e, "amount")} of ${attr(e, "token")}.`);
        break;
      case "GuardTriggered":
        lines.push(
          `Safety rule triggered for ${short(attr(e, "owner"))}: ${attr(e, "rule")}. ` +
            `Action: ${attr(e, "action")}.`,
        );
        break;
      case "GuardAlert":
        lines.push(`Safety alert for ${short(attr(e, "owner"))}: ${attr(e, "reason")}.`);
        break;
      case "BreakGlass":
        lines.push(`BREAK-GLASS used on ${short(attr(e, "owner"))}. Funds go to ${short(attr(e, "destination"))}.`);
        break;
      case "PanicCommitted":
        lines.push(`Break-glass commitment recorded for ${short(attr(e, "owner"))}. If this was not you, act now.`);
        break;
      case "DepositsPaused":
        lines.push(`Deposits paused for ${short(attr(e, "owner"))}: ${attr(e, "rule")}.`);
        break;
    }
  }
  return lines;
}

// The commit result carries the transaction hash; its shape varies by library
// version, so look for a "hash" field and normalise it to base64.
function hashOf(result: unknown): string {
  let out = "";
  const walk = (v: unknown, depth: number) => {
    if (out || depth > 6 || v === null || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const h = o.hash ?? o.txHash;
    if (typeof h === "string" && h) { out = h; return; }
    if (h && typeof h === "object") {
      const bytes = Array.isArray(h) ? h : Object.values(h as object);
      if (bytes.length && bytes.every((b) => typeof b === "number")) { out = Buffer.from(bytes as number[]).toString("base64"); return; }
    }
    for (const k of Object.keys(o)) walk(o[k], depth + 1);
  };
  walk(result, 0);
  return out;
}

async function record(kind: string, owner: string, result: unknown, lines: string[]): Promise<void> {
  if (lines.length === 0) return;
  const hash = hashOf(result);
  if (!hash) return;
  try { await pushTx({ t: Date.now(), kind, hash, owner, note: lines.join(" ").slice(0, 160) }); } catch { /* proof list is best effort */ }
}

function extractEvents(result: unknown): ChainEvent[] {
  // The exact result shape varies by library version, so search defensively.
  const found: ChainEvent[] = [];
  const walk = (v: unknown, depth: number) => {
    if (depth > 8 || v === null || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    const o = v as Record<string, unknown>;
    if (typeof o.type === "string" && Array.isArray(o.attrs)) found.push(o as ChainEvent);
    for (const k of Object.keys(o)) walk(o[k], depth + 1);
  };
  walk(result, 0);
  return found;
}

// Public feed (optional) and console. Per-user DMs go through dm().
async function notify(text: string): Promise<void> {
  console.log(text);
  if (TG_CHAT) await sendMessage(TG_CHAT, text);
}

function ownerOf(events: ChainEvent[], fallback: string): string {
  return events.map((e) => attr(e, "owner")).find((o) => o) ?? fallback;
}

// Owners with a vault account, read with a plain RPC call (no signing library).
export async function listOwners(): Promise<string[]> {
  const s = await qevalString("Owners()");
  return s === "" ? [] : s.split(",");
}

function parseOwners(expr: string): string[] {
  // evaluateExpression returns something like: ("g1a,g1b" string)
  const m = expr.match(/"([^"]*)"/);
  if (!m || m[1] === "") return [];
  return m[1].split(",");
}

// Runs one pass. With `only`, ticks just that owner (used by /payout) and
// skips Harvest. Returns the lines that describe what happened.
export async function runOnce(only?: string): Promise<string[]> {
  if (!MNEMONIC) throw new Error("KEEPER_MNEMONIC is not set");
  const provider = await GnoJSONRPCProvider.create(RPC_URL);
  const wallet = await GnoWallet.fromMnemonic(MNEMONIC);
  wallet.connect(provider);

  const call = (method: string, args: string[] | null) =>
    wallet.callMethod(
      VAULT_PATH,
      method,
      args,
      TransactionEndpoint.BROADCAST_TX_COMMIT,
      undefined,
      undefined,
      feeFor(method === "Harvest" ? GAS_HARVEST : GAS_TICK),
    );

  const lines: string[] = [];
  const byOwner = new Map<string, string[]>();
  const add = (owner: string, l: string[]) => {
    if (l.length === 0) return;
    lines.push(...l);
    byOwner.set(owner, [...(byOwner.get(owner) ?? []), ...l]);
  };

  // Harvest costs a fee even when nothing is claimable, so check first. If the
  // check itself fails, harvest anyway.
  let doHarvest = !only;
  if (doHarvest) {
    try {
      doHarvest = await hasClaimable();
    } catch {
      doHarvest = true;
    }
  }
  if (doHarvest) {
    try {
      // Harvest is global (no owner), so it only goes to the public feed.
      const res = await call("Harvest", []);
      const l = describe(extractEvents(res));
      lines.push(...l);
      await record("Harvest", "", res, l);
    } catch (err) {
      lines.push(`Harvest failed: ${String(err).slice(0, 160)}`);
    }
  }

  const owners = only
    ? [only]
    : parseOwners(await provider.evaluateExpression(VAULT_PATH, "Owners()"));
  for (const owner of owners) {
    try {
      const res = await call("Tick", [owner]);
      const ev = extractEvents(res);
      const l = describe(ev);
      add(ownerOf(ev, owner), l);
      await record("Tick", owner, res, l);
    } catch (err) {
      const msg = String(err);
      // Ticking twice inside the minimum interval is normal, not an error.
      if (msg.includes("ticked too recently")) {
        if (only) lines.push("Payouts already ran a moment ago. Try again shortly.");
      } else {
        add(owner, [`Tick for ${short(owner)} failed: ${msg.slice(0, 160)}`]);
      }
    }
  }

  // /payout reports to the person who asked, so no extra DM or feed post.
  if (only) return lines;

  // One public-feed message per run, and only if something happened.
  if (lines.length > 0) await notify(["Hearth", ...lines].join("\n"));
  else console.log(`[${new Date().toISOString()}] nothing to report`);
  return lines;
}

async function main() {
  if (process.argv.includes("--loop")) {
    const every = Number(process.env.INTERVAL_SECS ?? "900") * 1000;
    for (;;) {
      try {
        await runOnce();
      } catch (err) {
        console.error("run failed:", err);
      }
      await new Promise((r) => setTimeout(r, every));
    }
  } else {
    await runOnce();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
