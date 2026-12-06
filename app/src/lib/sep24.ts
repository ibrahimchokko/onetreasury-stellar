import { ANCHOR, NETWORK } from "../config";
import type { Signer } from "./wallet";

export type Direction = "deposit" | "withdraw";

/** SEP-10: prove wallet ownership to the anchor and get a session token. */
export async function authenticate(address: string, sign: Signer): Promise<string> {
  const c = await fetch(`${ANCHOR.webAuth}?account=${encodeURIComponent(address)}&home_domain=${ANCHOR.home}`);
  if (!c.ok) throw new Error(`Anchor sign-in failed (${c.status})`);
  const { transaction, network_passphrase } = await c.json();
  if (network_passphrase && network_passphrase !== NETWORK.passphrase) throw new Error("Anchor is on a different network");
  const { signedTxXdr } = await sign(transaction, { networkPassphrase: NETWORK.passphrase, address });
  const t = await fetch(ANCHOR.webAuth, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transaction: signedTxXdr }),
  });
  if (!t.ok) throw new Error(`Anchor rejected the signature (${t.status})`);
  return (await t.json()).token as string;
}

/** SEP-24: start an interactive deposit/withdraw and return the anchor's page URL. */
export async function startInteractive(dir: Direction, address: string, token: string): Promise<{ url: string; id: string }> {
  const r = await fetch(`${ANCHOR.sep24}/transactions/${dir}/interactive`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ asset_code: "native", account: address, lang: "en" }),
  });
  if (!r.ok) throw new Error(`Anchor could not start the ${dir} (${r.status})`);
  return r.json();
}

export async function status(id: string, token: string): Promise<{ status: string; amount_in?: string; amount_out?: string; more_info_url?: string }> {
  const r = await fetch(`${ANCHOR.sep24}/transaction?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Could not read status (${r.status})`);
  return (await r.json()).transaction;
}
