import { NETWORK } from "../config";

/** DeFindex XLM vault on testnet (single asset: native XLM, Blend strategy). */
export const DEFINDEX_XLM_VAULT = "CCLV4H7WTLJQ7ATLHBBQV2WW3OINF3FOY5XZ7VPHZO7NH3D2ZS4GFSF6";

export interface VaultInfo {
  address: string;
  name: string;
  symbol: string;
  asset: string;
  idle: bigint;
  invested: bigint;
  total: bigint;
  strategies: { name: string; address: string; paused: boolean; amount: bigint }[];
  /** XLM stroops one whole vault share (10^7 units) is worth. */
  sharePrice: bigint;
}

/** Turn the raw (scValToNative) results of a DeFindex vault's read calls into VaultInfo. */
export function summarizeVault(address: string, raw: {
  name: unknown; symbol: unknown; assets: any[]; funds: any[]; perShare: unknown[];
}): VaultInfo {
  const a = raw.assets?.[0] ?? {};
  const f = raw.funds?.[0] ?? {};
  const allocs: any[] = f.strategy_allocations ?? [];
  return {
    address,
    name: String(raw.name ?? ""),
    symbol: String(raw.symbol ?? ""),
    asset: String(a.address ?? f.asset ?? ""),
    idle: BigInt(f.idle_amount ?? 0),
    invested: BigInt(f.invested_amount ?? 0),
    total: BigInt(f.total_amount ?? 0),
    strategies: (a.strategies ?? []).map((s: any) => ({
      name: String(s.name), address: String(s.address), paused: Boolean(s.paused),
      amount: BigInt(allocs.find(x => String(x.strategy_address) === String(s.address))?.amount ?? 0),
    })),
    sharePrice: BigInt((raw.perShare?.[0] as any) ?? 0),
  };
}

/** Simulate a read-only call on any contract. */
async function read(contractId: string, method: string, args: any[] = []): Promise<unknown> {
  const { rpc, Contract, Account, Keypair, TransactionBuilder, BASE_FEE, scValToNative } = await import("@stellar/stellar-sdk");
  const server = new rpc.Server(NETWORK.rpcUrl);
  // Simulation needs a source account but never checks it exists.
  const source = new Account(Keypair.random().publicKey(), "0");
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(new Contract(contractId).call(method, ...args)).setTimeout(0).build();
  const sim: any = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result.retval);
}

export async function loadVault(address: string): Promise<VaultInfo> {
  const { nativeToScVal } = await import("@stellar/stellar-sdk");
  const [name, symbol, assets, funds, perShare] = await Promise.all([
    read(address, "name"), read(address, "symbol"), read(address, "get_assets"),
    read(address, "fetch_total_managed_funds"),
    read(address, "get_asset_amounts_per_shares", [nativeToScVal(10_000_000n, { type: "i128" })]),
  ]);
  return summarizeVault(address, { name, symbol, assets: assets as any[], funds: funds as any[], perShare: perShare as unknown[] });
}

/** Cash above the keep-liquid line that a sweep would invest. */
export function sweepable(balance: bigint, keepLiquid: bigint | null): bigint {
  if (keepLiquid === null) return 0n;
  return balance > keepLiquid ? balance - keepLiquid : 0n;
}
