import type { Position, Order, Payee, FeedItem, Mandate, VaultStatus, CheckResult } from './types';
// Reads: Gno JS client (ABCI queries / render). Writes: Adena only. The app never holds keys.
export interface HearthReads { position(addr: string): Promise<Position>; orders(addr: string): Promise<Order[]>; payees(addr: string): Promise<Payee[]>; feed(limit?: number): Promise<FeedItem[]>; mandate(addr: string): Promise<Mandate>; status(): Promise<VaultStatus>; runCheck(): Promise<CheckResult[]>; }
export interface HearthWrites { deposit(amount: string, reserve: string): Promise<string>; withdraw(amount: string): Promise<string>; claim(): Promise<string>; moveReserve(amount: string, toReserve: boolean): Promise<string>; addPayee(v: string): Promise<string>; addOrder(o: Omit<Order, 'id' | 'status' | 'arrears' | 'nextDueAt'>): Promise<string>; setOrderStatus(id: number, s: 'Active' | 'Paused' | 'Cancelled'): Promise<string>; saveMandate(m: Mandate): Promise<string>; runVault(): Promise<string>; }
// Each write returns a tx hash. The Transaction modal shows: signature, sent, done or failed, with the reason.
export const telegramLink = (addr: string) => {
  const bot = (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_TG_BOT) || (import.meta as any).env?.VITE_TG_BOT;
  return bot ? `https://t.me/${bot}?start=${addr}` : null; // null disables the button
};
