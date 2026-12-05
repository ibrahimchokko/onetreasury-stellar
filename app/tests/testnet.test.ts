// Live tests against Stellar testnet. Skipped unless TESTNET=1.
// Writes also need OT_SECRET (the contract owner's testnet secret key).
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { loadSnapshot, invoke } from "../src/lib/chain";
import { fetchActivity } from "../src/lib/events";
import { DEFAULT_CONTRACT_ID, NETWORK } from "../src/config";

const live = process.env.TESTNET === "1";
const secret = process.env.OT_SECRET;

describe.runIf(live)("testnet contract", () => {
  test("reads a consistent snapshot", async () => {
    const s = await loadSnapshot(DEFAULT_CONTRACT_ID);
    expect(s.businesses.length).toBeGreaterThanOrEqual(4);
    expect(s.businesses[0].name).toBe("Mama Put Kitchen");
    expect(s.total).toBe(s.businesses.reduce((t, b) => t + BigInt(b.balance), 0n));
    expect(s.streams.length).toBeGreaterThanOrEqual(1);
    expect(s.multisig?.threshold).toBe(2);
  }, 60_000);

  test("reads and parses on-chain events", async () => {
    const a = await fetchActivity(DEFAULT_CONTRACT_ID);
    expect(a.some(x => x.kind === "deposit")).toBe(true);
    expect(a.some(x => x.kind === "proposal")).toBe(true);
  }, 60_000);

  describe.runIf(!!secret)("signed writes", () => {
    const kp = secret ? Keypair.fromSecret(secret) : null;
    const sign = async (xdr: string) => {
      const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
      tx.sign(kp!);
      return { signedTxXdr: tx.toXDR(), signerAddress: kp!.publicKey() };
    };

    test("deposit then move keeps the total consistent", async () => {
      const before = await loadSnapshot(DEFAULT_CONTRACT_ID);
      await invoke(DEFAULT_CONTRACT_ID, kp!.publicKey(), sign, "deposit", { from: kp!.publicKey(), business: 0, amount: 10_000_000n });
      await invoke(DEFAULT_CONTRACT_ID, kp!.publicKey(), sign, "move_funds", { from: 0, to: 2, amount: 5_000_000n });
      const after = await loadSnapshot(DEFAULT_CONTRACT_ID);
      expect(after.total - before.total).toBe(10_000_000n);
      expect(BigInt(after.businesses[0].balance) - BigInt(before.businesses[0].balance)).toBe(5_000_000n);
    }, 120_000);

    test("contract errors surface as friendly messages before signing", async () => {
      await expect(invoke(DEFAULT_CONTRACT_ID, kp!.publicKey(), sign, "move_funds", { from: 0, to: 0, amount: 1n }))
        .rejects.toThrow(/two different businesses/);
      await expect(invoke(DEFAULT_CONTRACT_ID, kp!.publicKey(), sign, "payout", { business: 0, to: kp!.publicKey(), amount: 2_000_000_000n }))
        .rejects.toThrow(/approval limit|Not enough funds/);
    }, 120_000);
  });
});
