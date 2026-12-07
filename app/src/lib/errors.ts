const MESSAGES: Record<number, string> = {
  1: "This treasury is already set up.",
  2: "This treasury has not been set up yet.",
  3: "Your wallet is not allowed to do that.",
  4: "That amount is not valid.",
  5: "That business does not exist.",
  6: "Not enough funds in that business.",
  7: "That would go over the business's daily payout cap.",
  8: "That stream does not exist.",
  9: "Pick two different businesses.",
  10: "This payout is above the approval limit. Propose it on the Approvals page instead.",
  11: "That proposal does not exist.",
  12: "Your wallet is not one of the approvers.",
  13: "You have already approved this payout.",
  14: "Not enough approvals yet.",
  15: "This payout has already been sent.",
  16: "Those multi-sig settings are not valid.",
  17: "No yield vault is connected yet. The owner can connect one on the Reserves page.",
  18: "That vault holds a different asset from this treasury.",
  19: "Set a keep-liquid amount for this business before sweeping.",
  20: "Money is still invested in the current vault. Withdraw it all first.",
};

/** Turn SDK / RPC / wallet errors into a sentence a person can act on. */
export function friendlyError(e: unknown): string {
  const raw = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
  const m = raw.match(/Error\(Contract, #(\d+)\)/) ?? raw.match(/"?code"?\s*:\s*(\d+)/);
  if (m && MESSAGES[+m[1]]) return MESSAGES[+m[1]];
  if (/auth|require_auth|InvalidAction/i.test(raw) && /Auth/.test(raw)) return MESSAGES[3];
  if (/User declined|rejected/i.test(raw)) return "You cancelled the request in your wallet.";
  if (/not found|Account not found/i.test(raw)) return "Your wallet account is not funded on testnet yet. Fund it with Friendbot first.";
  if (/tx_too_late|txTooLate/i.test(raw)) return "The transaction expired before reaching the network. Check that your computer's clock and time zone are correct, then try again.";
  if (/tx_insufficient_balance|underfunded/i.test(raw)) return "Your wallet doesn't have enough XLM for this.";
  if (/Freighter/i.test(raw)) return raw;
  return raw.length > 180 ? raw.slice(0, 180) + "…" : raw;
}

export function errorFromCode(code: number): string {
  return MESSAGES[code] ?? `Contract error #${code}`;
}
