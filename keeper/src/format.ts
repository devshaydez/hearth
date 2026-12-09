// Turns a Position into the plain-language text the bot sends.
import type { Order, Position } from "./chain.js";

const sym = (tok: string) => tok.split(".").pop() ?? tok;
export const amt = (units: number, tok = "GNS") =>
  `${(units / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 })} ${sym(tok)}`;

function when(unix: number, now = Date.now() / 1000): string {
  const d = unix - now;
  const abs = Math.abs(d);
  const t = abs < 3600 ? `${Math.max(1, Math.round(abs / 60))} min` : abs < 172800 ? `${Math.round(abs / 3600)} h` : `${Math.round(abs / 86400)} days`;
  return d >= 0 ? `in ${t}` : `${t} ago (due now)`;
}

const every = (s: number) => (s % 86400 === 0 ? `${s / 86400} day(s)` : s % 3600 === 0 ? `${s / 3600} hour(s)` : `${s} s`);

function line(o: Order): string {
  const size = o.kind === "fixed" ? amt(o.amount, o.token) : `${o.amount / 100}% of new yield`;
  const state = o.state === "active" ? `next ${when(o.nextDue)}` : o.state;
  return `#${o.id}: ${size} every ${every(o.periodSecs)} to ${o.payee.slice(0, 8)}…${o.payee.slice(-4)} (${state})` +
    (o.owed > 0 ? `, still owed ${amt(o.owed, o.token)}` : "");
}

export const positionText = (p: Position) =>
  `Staked: ${amt(p.staked)} (keeps earning)\n` +
  `Reserve: ${amt(p.reserve)}\n` +
  (p.exiting ? `Withdrawing: ${amt(p.exiting)}, ready ${when(p.exitReadyAt)}\n` : "") +
  (p.frozen ? "Account is FROZEN (break-glass used).\n" : "") +
  `Standing orders: ${p.orders.filter((o) => o.state === "active").length} active`;

export const yieldText = (p: Position) =>
  p.yields.map((y) => `${sym(y.token)}: ${amt(y.available, y.token)} spendable, ${amt(y.spent, y.token)} paid out so far`).join("\n") +
  "\n(as of the last payout run)";

export const ordersText = (p: Position) => (p.orders.length ? p.orders.map(line).join("\n") : "No standing orders.");

export function nextText(p: Position): string {
  const a = p.orders.filter((o) => o.state === "active").sort((x, y) => x.nextDue - y.nextDue)[0];
  return a ? `Next payout: ${line(a)}` : "No active standing orders.";
}
