// Address <-> Telegram chat links, kept in Upstash Redis over plain HTTPS.
// Two sets, so both directions are one lookup:
//   hearth:addr:<g1...>  -> chat ids that receive that address's alerts
//   hearth:chat:<id>     -> addresses that chat follows

// Set NET_TAG (for example "main") on a second deployment that serves another
// network. It keeps that deployment's cursors and transaction list apart while the
// chat links stay shared, so one bot and one database serve both networks.
export const NET_TAG = process.env.NET_TAG ?? "";
const TAG = NET_TAG ? `${NET_TAG}:` : "";
const URL_ = process.env.UPSTASH_REDIS_REST_URL ?? "";
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";

export const ADDRESS_RE = /^g1[0-9a-z]{38}$/;

async function redis(cmd: (string | number)[]): Promise<unknown> {
  if (!URL_ || !TOKEN) throw new Error("UPSTASH_REDIS_REST_URL/TOKEN not set");
  const res = await fetch(URL_, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(cmd),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const body = (await res.json()) as { result?: unknown; error?: string };
  if (body.error) throw new Error(body.error);
  return body.result;
}

export async function link(chatId: string, addr: string): Promise<void> {
  await redis(["SADD", `hearth:addr:${addr}`, chatId]);
  await redis(["SADD", `hearth:chat:${chatId}`, addr]);
}

export async function unlinkChat(chatId: string): Promise<number> {
  const addrs = await addressesOf(chatId);
  for (const a of addrs) await redis(["SREM", `hearth:addr:${a}`, chatId]);
  await redis(["DEL", `hearth:chat:${chatId}`]);
  return addrs.length;
}

export async function chatsFor(addr: string): Promise<string[]> {
  return ((await redis(["SMEMBERS", `hearth:addr:${addr}`])) as string[]) ?? [];
}

export async function addressesOf(chatId: string): Promise<string[]> {
  return ((await redis(["SMEMBERS", `hearth:chat:${chatId}`])) as string[]) ?? [];
}

// True if this key was free, and reserves it for `secs` seconds. Used so one
// chat cannot trigger the keeper wallet in a loop.
export async function cooldown(key: string, secs: number): Promise<boolean> {
  return (await redis(["SET", `hearth:${TAG}cd:${key}`, "1", "NX", "EX", secs])) === "OK";
}

// Last on-chain log time already alerted, per owner.
export async function getSeen(owner: string): Promise<number | null> {
  const v = (await redis(["GET", `hearth:${TAG}seen:${owner}`])) as string | null;
  return v === null ? null : Number(v);
}
export async function setSeen(owner: string, at: number): Promise<void> {
  await redis(["SET", `hearth:${TAG}seen:${owner}`, String(at)]);
}

export async function unlinkOne(chatId: string, addr: string): Promise<void> {
  await redis(["SREM", `hearth:addr:${addr}`, chatId]);
  await redis(["SREM", `hearth:chat:${chatId}`, addr]);
}
export async function isLinked(addr: string): Promise<boolean> {
  return Number(await redis(["SCARD", `hearth:addr:${addr}`])) > 0;
}

// Recent transactions the keeper sent, newest first. Public chain data, kept so
// the app can show a proof list with hashes.
export type TxRec = { t: number; kind: string; hash: string; owner: string; note: string };
export async function pushTx(rec: TxRec): Promise<void> {
  await redis(["LPUSH", `hearth:${TAG}txs`, JSON.stringify(rec)]);
  await redis(["LTRIM", `hearth:${TAG}txs`, 0, 59]);
}
export async function listTxs(limit = 30): Promise<TxRec[]> {
  const rows = (await redis(["LRANGE", `hearth:${TAG}txs`, 0, limit - 1])) as string[] | null;
  return (rows ?? []).map((r) => JSON.parse(r) as TxRec);
}
