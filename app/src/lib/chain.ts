import { Client, type Business, type Stream, type Proposal, type MultiSig, type Membership, type Position } from "../contract";
import { NETWORK, WASM_HASH, XLM_SAC } from "../config";
import type { Signer } from "./wallet";
import { friendlyError } from "./errors";

export type { Business, Stream, Proposal, MultiSig, Membership };

export interface Snapshot {
  contractId: string;
  owner: string;
  total: bigint;
  businesses: Business[];
  streams: (Stream & { id: number; withdrawable: bigint })[];
  proposals: (Proposal & { id: number })[];
  multisig: MultiSig | null;
  /** Connected DeFindex vault, or null. */
  vault: string | null;
  /** False for treasuries created before reserves existed (older contract code). */
  reservesSupported: boolean;
  /** Per business: keep-liquid policy and invested position. */
  reserves: Reserve[];
  loadedAt: number;
}

export interface Reserve {
  keepLiquid: bigint | null;
  shares: bigint;
  /** Current value of the shares in XLM stroops, priced by the vault. */
  value: bigint;
}

/** Cash plus invested value across all businesses. */
export function netWorth(s: Pick<Snapshot, "total" | "reserves">): bigint {
  return s.reserves.reduce((t, r) => t + r.value, s.total);
}

async function loadReserves(c: Client, n: number): Promise<Pick<Snapshot, "vault" | "reservesSupported" | "reserves">> {
  const none = Array.from({ length: n }, () => ({ keepLiquid: null, shares: 0n, value: 0n }));
  let vault: string | null;
  try { vault = (val<string | undefined>(await c.vault())) ?? null; }
  catch { return { vault: null, reservesSupported: false, reserves: none }; }
  const reserves = await Promise.all(none.map(async (_, business) => {
    const [k, p] = await Promise.all([c.reserve({ business }), c.position({ business })]);
    const keep = val<bigint | undefined>(k);
    const pos = val<Position>(p);
    return { keepLiquid: keep === undefined || keep === null ? null : BigInt(keep), shares: BigInt(pos.shares), value: BigInt(pos.value) };
  }));
  return { vault, reservesSupported: true, reserves };
}

export function client(contractId: string, publicKey?: string, signTransaction?: Signer) {
  return new Client({ contractId, networkPassphrase: NETWORK.passphrase, rpcUrl: NETWORK.rpcUrl, publicKey, signTransaction } as any);
}

/** Read a simulated call's value, unwrapping contract Result types.
 *  On a contract error the code lives in the simulation's error text, e.g. "Error(Contract, #9)". */
function val<T>(tx: { result: unknown; simulation?: unknown }): T {
  const r = tx.result as any;
  if (r && typeof r === "object" && typeof r.isErr === "function") {
    if (r.isErr()) {
      const sim = String((tx.simulation as any)?.error ?? "");
      const code = sim.match(/Error\(Contract, #(\d+)\)/)?.[1] ?? r.unwrapErr()?.code;
      throw new Error(code ? `Error(Contract, #${code})` : sim || "The contract rejected this call");
    }
    return r.unwrap() as T;
  }
  return r as T;
}

/** Seconds the network clock is ahead of this device. Transactions carry an expiry
 *  based on the local clock, so a slow clock would make them arrive "too late". */
let skew: number | null = null;
export async function clockSkew(): Promise<number> {
  if (skew !== null) return skew;
  try {
    const { rpc } = await import("@stellar/stellar-sdk");
    const l: any = await new rpc.Server(NETWORK.rpcUrl).getLatestLedger();
    const net = Number(l.closeTime ?? 0);
    skew = net ? Math.round(net - Date.now() / 1000) : 0;
  } catch { skew = 0; }
  return skew;
}

/** Current time by the network's clock (unix seconds). */
export function networkNow(): number {
  return Date.now() / 1000 + (skew ?? 0);
}

export async function loadSnapshot(contractId: string): Promise<Snapshot> {
  const c = client(contractId);
  const [owner, total, bc, sc, pc, ms] = await Promise.all([
    c.owner(), c.total(), c.business_count(), c.stream_count(), c.proposal_count(), c.multisig(),
  ]);
  const nb = val<number>(bc), ns = val<number>(sc), np = val<number>(pc);
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const [businesses, streams, withdrawable, proposals, res] = await Promise.all([
    Promise.all(range(nb).map(async id => val<Business>(await c.business({ id })))),
    Promise.all(range(ns).map(async id => val<Stream>(await c.stream({ id })))),
    Promise.all(range(ns).map(async id => val<bigint>(await c.withdrawable({ id })))),
    Promise.all(range(np).map(async id => val<Proposal>(await c.proposal({ id })))),
    loadReserves(c, nb),
  ]);
  return {
    contractId,
    owner: val<string>(owner),
    total: BigInt(val<bigint>(total)),
    businesses,
    streams: streams.map((s, id) => ({ ...s, id, withdrawable: BigInt(withdrawable[id]) })),
    proposals: proposals.map((p, id) => ({ ...p, id })),
    multisig: (val<MultiSig | undefined>(ms)) ?? null,
    ...res,
    loadedAt: Date.now(),
  };
}

export async function membership(contractId: string, who: string): Promise<Membership | null> {
  return (val<Membership | undefined>(await client(contractId).member({ member: who }))) ?? null;
}

type Method = keyof Client & string;

/** Simulate, sign with the wallet, send and wait. Returns the call's value. */
export async function invoke<T = unknown>(
  contractId: string, address: string, sign: Signer, method: Method, args: Record<string, unknown> = {},
): Promise<T> {
  const c = client(contractId, address, sign) as any;
  try {
    const ahead = await clockSkew();
    const tx = await c[method](args, { timeoutInSeconds: 300 + Math.max(0, ahead) });
    val(tx); // surface contract errors from simulation before asking for a signature
    // Calls such as extend_ttl change only storage lifetimes, so the SDK sees them as reads.
    const sent = await tx.signAndSend({ force: tx.isReadCall });
    return val<T>(sent);
  } catch (e) {
    throw new Error(friendlyError(e));
  }
}

/** Create a brand-new treasury owned by `address`, holding native XLM. */
export async function createTreasury(address: string, sign: Signer): Promise<string> {
  try {
    const ahead = await clockSkew();
    const deployTx = await Client.deploy({
      timeoutInSeconds: 300 + Math.max(0, ahead),
      wasmHash: WASM_HASH, format: "hex", networkPassphrase: NETWORK.passphrase, rpcUrl: NETWORK.rpcUrl,
      publicKey: address, signTransaction: sign,
    } as any);
    const { result: fresh } = await deployTx.signAndSend();
    const contractId = (fresh as Client).options.contractId;
    await invoke(contractId, address, sign, "initialize", { owner: address, token: XLM_SAC });
    return contractId;
  } catch (e) {
    throw new Error(friendlyError(e));
  }
}
