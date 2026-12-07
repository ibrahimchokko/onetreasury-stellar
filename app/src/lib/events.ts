import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { NETWORK } from "../config";

export type Kind = "deposit" | "move" | "payout" | "stream" | "withdraw" | "cancel" | "proposal" | "invest" | "divest";
export interface Activity {
  id: string;
  kind: Kind;
  /** Businesses this entry touches. */
  businesses: number[];
  amount: bigint;
  /** Signed effect per business id. */
  effect: Record<number, bigint>;
  counterparty?: string;
  ref?: number;
  ledger: number;
  at: number;
  tx: string;
}

type Raw = { id: string; topic: unknown[]; value: unknown; ledger: number; at: number; tx: string };

/** Pure: turn decoded event topics/values into an Activity row. */
export function parseEvent(e: Raw): Activity | null {
  const [name, ...t] = e.topic as [string, ...unknown[]];
  const v = (Array.isArray(e.value) ? e.value : [e.value]) as unknown[];
  const base = { id: e.id, ledger: e.ledger, at: e.at, tx: e.tx };
  const n = (x: unknown) => Number(x);
  const b = (x: unknown) => BigInt(x as bigint);
  switch (name) {
    case "deposit": { const biz = n(t[0]); const amt = b(v[1]);
      return { ...base, kind: "deposit", businesses: [biz], amount: amt, effect: { [biz]: amt }, counterparty: String(v[0]) }; }
    case "move": { const f = n(t[0]), to = n(t[1]), amt = b(v[0]);
      return { ...base, kind: "move", businesses: [f, to], amount: amt, effect: { [f]: -amt, [to]: amt } }; }
    case "payout": { const biz = n(t[0]); const amt = b(v[1]);
      return { ...base, kind: "payout", businesses: [biz], amount: amt, effect: { [biz]: -amt }, counterparty: String(v[0]) }; }
    case "stream": { const biz = n(v[0]); const amt = b(v[2]);
      return { ...base, kind: "stream", businesses: [biz], amount: amt, effect: { [biz]: -amt }, counterparty: String(v[1]), ref: n(t[0]) }; }
    case "withdraw": return { ...base, kind: "withdraw", businesses: [], amount: b(v[0]), effect: {}, ref: n(t[0]) };
    case "cancel": return { ...base, kind: "cancel", businesses: [], amount: b(v[0]), effect: {}, ref: n(t[0]) };
    case "proposal": { const biz = n(v[0]);
      return { ...base, kind: "proposal", businesses: [biz], amount: b(v[2]), effect: {}, counterparty: String(v[1]), ref: n(t[0]) }; }
    // Cash effect only: invested money still belongs to the business, held as vault shares.
    case "invest": { const biz = n(t[0]); const amt = b(v[0]);
      return { ...base, kind: "invest", businesses: [biz], amount: amt, effect: { [biz]: -amt }, ref: Number(b(v[1])) }; }
    case "divest": { const biz = n(t[0]); const amt = b(v[1]);
      return { ...base, kind: "divest", businesses: [biz], amount: amt, effect: { [biz]: amt }, ref: Number(b(v[0])) }; }
    default: return null;
  }
}

/** The RPC scans at most this many ledgers per request. */
const WINDOW = 10_000;

/** Fetch the contract's events still kept by the RPC (about 7 days on testnet).
 *  The retention range is split into windows fetched in parallel; a window that
 *  fills a page follows its cursor. */
export async function fetchActivity(contractId: string): Promise<Activity[]> {
  const server = new rpc.Server(NETWORK.rpcUrl);
  const latest: any = await server.getLatestLedger();
  const filters = [{ type: "contract" as const, contractIds: [contractId] }];
  let oldest = Math.max(1, latest.sequence - 120_000);
  // Ask once for the true retention floor so no window starts before it.
  try {
    const probe: any = await server.getEvents({ startLedger: oldest, endLedger: oldest + 1, filters, limit: 1 } as any);
    if (probe.oldestLedger) oldest = Math.max(oldest, Number(probe.oldestLedger));
  } catch (err) {
    const m = (err as Error).message.match(/(\d{5,})\s*-\s*\d+/);
    if (m) oldest = +m[1] + 1; else throw err;
  }
  const starts: number[] = [];
  for (let s = oldest; s <= latest.sequence; s += WINDOW) starts.push(s);

  const windows = await Promise.all(starts.map(async start => {
    const end = Math.min(start + WINDOW, latest.sequence + 1);
    const evs: rpc.Api.EventResponse[] = [];
    let res = await server.getEvents({ startLedger: start, endLedger: end, filters, limit: 200 } as any);
    evs.push(...res.events);
    while (res.events.length === 200) {
      res = await server.getEvents({ cursor: res.cursor, filters, limit: 200 } as any);
      evs.push(...res.events.filter(e => e.ledger < end));
      if (res.events.some(e => e.ledger >= end)) break;
    }
    return evs;
  }));

  const out: Activity[] = [];
  for (const ev of windows.flat()) {
    const topic = ev.topic.map((x: xdr.ScVal) => scValToNative(x));
    const a = parseEvent({ id: ev.id, topic, value: scValToNative(ev.value), ledger: ev.ledger,
      at: Math.floor(new Date(ev.ledgerClosedAt).getTime() / 1000), tx: ev.txHash });
    if (a) out.push(a);
  }
  return out.sort((x, y) => y.ledger - x.ledger || (y.id > x.id ? 1 : -1));
}
