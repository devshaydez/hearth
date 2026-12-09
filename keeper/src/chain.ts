// Reads one owner's position from the vault, and runs Tick for one owner.
// Reads need no key. Tick uses the keeper wallet only to pay gas.

import { GnoJSONRPCProvider, GnoWallet } from "@gnolang/gno-js-client";
import { TransactionEndpoint } from "@gnolang/tm2-js-client";

const RPC_URL = process.env.RPC_URL ?? "https://rpc.onyx.testnets.gno.land:443";
const VAULT_PATH =
  process.env.VAULT_PATH ??
  "gno.land/r/g1a9m8nsyyzxzgarp3nafykn0msvz8rak5rejcax/hearth_vault";

export type Yield = { token: string; available: number; spent: number };
export type Order = {
  id: string;
  payee: string;
  token: string;
  kind: "fixed" | "percent";
  amount: number;
  periodSecs: number;
  nextDue: number;
  state: "active" | "paused" | "cancelled";
  owed: number;
  paid: number;
};
export type Position = {
  staked: number;
  reserve: number;
  exiting: number;
  exitReadyAt: number;
  frozen: boolean;
  yields: Yield[];
  orders: Order[];
};

// Parses the string returned by the vault's Position(owner). null = no account.
export function parsePosition(raw: string): Position | null {
  if (raw === "none") return null;
  const p: Position = { staked: 0, reserve: 0, exiting: 0, exitReadyAt: 0, frozen: false, yields: [], orders: [] };
  for (const rec of raw.split(";")) {
    const f = rec.split("|");
    if (f[0] === "A") {
      p.staked = Number(f[1]);
      p.reserve = Number(f[2]);
      p.exiting = Number(f[3]);
      p.exitReadyAt = Number(f[4]);
      p.frozen = f[5] === "1";
    } else if (f[0] === "Y") {
      p.yields.push({ token: f[1], available: Number(f[2]), spent: Number(f[3]) });
    } else if (f[0] === "O") {
      p.orders.push({
        id: f[1],
        payee: f[2],
        token: f[3],
        kind: f[4] === "1" ? "percent" : "fixed",
        amount: Number(f[5]),
        periodSecs: Number(f[6]),
        nextDue: Number(f[7]),
        state: (["active", "paused", "cancelled"][Number(f[8])] ?? "active") as Order["state"],
        owed: Number(f[9]),
        paid: Number(f[10]),
      });
    }
  }
  return p;
}

export async function readPosition(owner: string): Promise<Position | null> {
  const provider = await GnoJSONRPCProvider.create(RPC_URL);
  const res = await provider.evaluateExpression(VAULT_PATH, `Position("${owner}")`);
  const m = res.match(/"([^"]*)"/);
  if (!m) throw new Error("unexpected reply from the chain");
  return parsePosition(m[1]);
}

// Runs Tick for one owner. Anyone may call it; the contract enforces every rule
// and rejects calls that come too soon.
export async function tickOwner(owner: string): Promise<unknown> {
  const mnemonic = process.env.KEEPER_MNEMONIC ?? "";
  if (!mnemonic) throw new Error("keeper wallet is not configured");
  const provider = await GnoJSONRPCProvider.create(RPC_URL);
  const wallet = await GnoWallet.fromMnemonic(mnemonic);
  wallet.connect(provider);
  return wallet.callMethod(
    VAULT_PATH,
    "Tick",
    [owner],
    TransactionEndpoint.BROADCAST_TX_COMMIT,
    undefined,
    undefined,
    { gas_wanted: 200_000_000n, gas_fee: "1000000ugnot" },
  );
}
