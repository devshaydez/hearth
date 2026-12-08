// Hearth keeper: calls Harvest, then Tick for every depositor. It needs a key
// only to pay gas. Both functions are permissionless and the contract enforces
// every rule itself, so a leaked or offline keeper cannot break a rule:
// payments are only delayed.

import { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";
import { TransactionEndpoint } from "@gnolang/tm2-js-client";

const RPC_URL = process.env.RPC_URL ?? "https://rpc.onyx.testnets.gno.land:443";
const VAULT_PATH =
  process.env.VAULT_PATH ??
  "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault";
const MNEMONIC = process.env.KEEPER_MNEMONIC ?? "";
const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
const TG_CHAT = process.env.TELEGRAM_CHAT_ID ?? "";
const GAS_WANTED = 200_000_000n;
const GAS_FEE = "1000000ugnot";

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
      case "DepositsPaused":
        lines.push(`Deposits paused for ${short(attr(e, "owner"))}: ${attr(e, "rule")}.`);
        break;
    }
  }
  return lines;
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

async function notify(text: string): Promise<void> {
  console.log(text);
  if (!TG_TOKEN || !TG_CHAT) return;
  try {
    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: TG_CHAT, text }),
    });
  } catch (err) {
    console.error("telegram failed:", err);
  }
}

function parseOwners(expr: string): string[] {
  // evaluateExpression returns something like: ("g1a,g1b" string)
  const m = expr.match(/"([^"]*)"/);
  if (!m || m[1] === "") return [];
  return m[1].split(",");
}

export async function runOnce(): Promise<void> {
  if (!MNEMONIC) throw new Error("KEEPER_MNEMONIC is not set");
  const provider = await GnoJSONRPCProvider.create(RPC_URL);
  const wallet = await GnoWallet.fromMnemonic(MNEMONIC);
  wallet.connect(provider);
  const fee = { gas_wanted: GAS_WANTED, gas_fee: GAS_FEE };

  const call = (method: string, args: string[] | null) =>
    wallet.callMethod(
      VAULT_PATH,
      method,
      args,
      TransactionEndpoint.BROADCAST_TX_COMMIT,
      undefined,
      undefined,
      fee,
    );

  const lines: string[] = [];

  try {
    lines.push(...describe(extractEvents(await call("Harvest", []))));
  } catch (err) {
    lines.push(`Harvest failed: ${String(err).slice(0, 160)}`);
  }

  const owners = parseOwners(await provider.evaluateExpression(VAULT_PATH, "Owners()"));
  for (const owner of owners) {
    try {
      lines.push(...describe(extractEvents(await call("Tick", [owner]))));
    } catch (err) {
      const msg = String(err);
      // Ticking twice inside the minimum interval is normal, not an error.
      if (!msg.includes("ticked too recently")) {
        lines.push(`Tick for ${short(owner)} failed: ${msg.slice(0, 160)}`);
      }
    }
  }

  // One message per run, and only if something happened.
  if (lines.length > 0) await notify(["Hearth", ...lines].join("\n"));
  else console.log(`[${new Date().toISOString()}] nothing to report`);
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
