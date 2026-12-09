// Reads one owner's position from the vault, and runs Tick for one owner.
// Reads need no key. Tick uses the keeper wallet only to pay gas.

// Reads use one plain JSON-RPC request, with no chain library, so they work
// anywhere fetch works. Only Tick (which signs) loads the libraries, on demand.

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

// Calls an exported vault function through the node's abci_query (vm/qeval)
// and returns the first string in the reply, e.g. ("...." string) -> ....
export async function qevalString(expr: string): Promise<string> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "abci_query",
      params: { path: "vm/qeval", data: Buffer.from(`${VAULT_PATH}.${expr}`).toString("base64"), height: "0", prove: false },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`rpc http ${res.status}`);
  const body = (await res.json()) as {
    error?: { message?: string };
    result?: { response?: { ResponseBase?: { Error?: unknown; Data?: string | null; Log?: string } } };
  };
  if (body.error) throw new Error(`rpc error ${body.error.message ?? ""}`);
  const base = body.result?.response?.ResponseBase;
  if (base?.Error) throw new Error(`vm error ${String(base.Log ?? "").slice(0, 160)}`);
  const text = Buffer.from(base?.Data ?? "", "base64").toString("utf8");
  const m = text.match(/"((?:[^"\\]|\\.)*)"/);
  if (!m) throw new Error("unexpected reply from the chain");
  return m[1];
}

export async function readPosition(owner: string): Promise<Position | null> {
  return parsePosition(await qevalString(`Position("${owner}")`));
}

const VAULT_ADDR = process.env.VAULT_ADDR ?? "g1ka8p0yf39ec7zpndalekvfgx4w5yxhc00hyuad";

// True if GnoSwap shows anything claimable for the vault, in any token.
export async function hasClaimable(): Promise<boolean> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "abci_query",
      params: {
        path: "vm/qeval",
        data: Buffer.from(`gno.land/r/gnoswap/gov/staker.GetClaimableRewardByAddress("${VAULT_ADDR}")`).toString("base64"),
        height: "0",
        prove: false,
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`rpc http ${res.status}`);
  const body = (await res.json()) as { result?: { response?: { ResponseBase?: { Error?: unknown; Data?: string | null } } } };
  const base = body.result?.response?.ResponseBase;
  if (base?.Error || !base?.Data) throw new Error("claimable query failed");
  const text = Buffer.from(base.Data, "base64").toString("utf8");
  const map = text.slice(text.indexOf("map{"));
  return [...map.matchAll(/\((\d+) int64\)/g)].some((m) => Number(m[1]) > 0);
}
