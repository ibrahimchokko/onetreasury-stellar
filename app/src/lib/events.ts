import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { NETWORK } from "../config";

export type Kind = "deposit" | "move" | "payout" | "stream" | "withdraw" | "cancel" | "proposal";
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
    default: return null;
  }
}

/** Fetch the contract's events still kept by the RPC (about 7 days on testnet).
 *  The RPC scans a limited ledger window per request, so empty pages are normal:
 *  keep following the cursor until it stops moving. */
export async function fetchActivity(contractId: string): Promise<Activity[]> {
  const server = new rpc.Server(NETWORK.rpcUrl);
  const latest = await server.getLatestLedger();
  const filters = [{ type: "contract" as const, contractIds: [contractId] }];
  let startLedger = Math.max(1, latest.sequence - 120_000);
  const out: Activity[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 40; page++) {
    let res: rpc.Api.GetEventsResponse;
    try {
      res = await server.getEvents(cursor ? { cursor, filters, limit: 200 } : { startLedger, filters, limit: 200 });
    } catch (err) {
      // Retention window moved under us: restart from the oldest ledger the server names.
      const m = (err as Error).message.match(/(\d{5,})/);
      if (cursor || !m || page > 0) throw err;
      startLedger = +m[1] + 1;
      continue;
    }
    for (const ev of res.events) {
      const topic = ev.topic.map((x: xdr.ScVal) => scValToNative(x));
      const a = parseEvent({ id: ev.id, topic, value: scValToNative(ev.value), ledger: ev.ledger,
        at: Math.floor(new Date(ev.ledgerClosedAt).getTime() / 1000), tx: ev.txHash });
      if (a) out.push(a);
    }
    if (!res.cursor || res.cursor === cursor) break;
    cursor = res.cursor;
  }
  return out.reverse();
}
