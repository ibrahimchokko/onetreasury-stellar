import * as freighter from "@stellar/freighter-api";
import { NETWORK } from "../config";

export async function hasFreighter(): Promise<boolean> {
  try { return (await freighter.isConnected()).isConnected; } catch { return false; }
}

export async function connect(): Promise<string> {
  if (!(await hasFreighter())) throw new Error("Freighter wallet not found. Install it from freighter.app, then reload.");
  const r = await freighter.requestAccess();
  if (r.error) throw new Error(String(r.error.message ?? r.error));
  const net = await freighter.getNetworkDetails();
  if (!net.error && net.networkPassphrase !== NETWORK.passphrase)
    throw new Error("Switch Freighter to Testnet (Settings → Network), then connect again.");
  return r.address;
}

export async function currentAddress(): Promise<string | null> {
  try {
    if (!(await freighter.isAllowed()).isAllowed) return null;
    const r = await freighter.getAddress();
    return r.address || null;
  } catch { return null; }
}

export type Signer = (xdr: string, opts?: { networkPassphrase?: string; address?: string }) =>
  Promise<{ signedTxXdr: string; signerAddress?: string }>;

export const freighterSigner = (address: string): Signer => async (xdr) => {
  const r = await freighter.signTransaction(xdr, { networkPassphrase: NETWORK.passphrase, address });
  if (r.error) throw new Error(String(r.error.message ?? r.error));
  return { signedTxXdr: r.signedTxXdr, signerAddress: r.signerAddress };
};
