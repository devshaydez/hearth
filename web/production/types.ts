// Data contract between the UI and the chain. Every field is read from Gno, never invented.
export type Token = 'GNS' | 'wugnot' | 'tUSD' | string;
export interface Position { deposited: string; staked: string; reserve: string; exiting: string; exitClaimableAt?: number; capitalUsed: string; yieldByToken: Record<Token, string>; }
export interface Order { id: number; payee: string; kind: 'fixed' | 'percent'; amount: string; token: Token; periodMinutes: number; funding: 'yield_only' | 'yield_then_capital'; capPerPeriod?: string; reserveFloor?: string; status: 'Active' | 'Paused' | 'Cancelled'; pausedBy?: 'guard' | 'depositor'; arrears: string; nextDueAt: number; }
export interface Payee { address: string; name: string; username?: string; status: 'Pending' | 'Accepted' | 'Declined'; usernameMovedTo?: string; }
export type FeedType = 'Paid' | 'Paid in part' | 'Failed' | 'Harvested' | 'Guard triggered' | 'Deposit' | 'Withdraw requested' | 'Withdraw claimed';
export interface FeedItem { time: number; type: FeedType; text: string; amount?: string; txHash: string; fromCapital?: boolean; failureReason?: 'INSUFFICIENT_YIELD' | 'CAPITAL_NOT_ALLOWED' | 'CAPITAL_CAP_REACHED' | 'RESERVE_EMPTY' | 'PAYEE_INVALID' | 'TOKEN_ERROR' | 'PAUSED_BY_GUARD'; }
export interface Mandate { maxLockupDays: number; stallWindowHours: number; }
export interface VaultStatus { lastTickAt: number; keeper: 'Healthy' | 'Stale'; nextTickAt: number; gnoswapLockupDays: number; withdrawalsHalted: boolean; }
export interface CheckResult { label: string; ok: boolean; }
