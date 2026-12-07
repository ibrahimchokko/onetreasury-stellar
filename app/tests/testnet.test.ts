// Live tests against Stellar testnet. Skipped unless TESTNET=1.
// Writes also need OT_SECRET (the contract owner's testnet secret key).
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { loadSnapshot, invoke } from "../src/lib/chain";
import { DEFINDEX_XLM_VAULT, loadVault } from "../src/lib/vault";
import { fetchActivity } from "../src/lib/events";
import { DEFAULT_CONTRACT_ID, NETWORK, XLM_SAC } from "../src/config";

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

  test("reads the DeFindex vault and the invested position", async () => {
    const s = await loadSnapshot(DEFAULT_CONTRACT_ID);
    expect(s.reservesSupported).toBe(true);
    expect(s.vault).toBe(DEFINDEX_XLM_VAULT);
    expect(s.reserves[0].keepLiquid).toBe(200_000_000n);
    const v = await loadVault(DEFINDEX_XLM_VAULT);
    expect(v.asset).toBe(XLM_SAC);
    expect(v.strategies.length).toBeGreaterThan(0);
    expect(v.sharePrice).toBeGreaterThan(0n);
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

    test("a payout larger than cash pulls money back from DeFindex; sweep reinvests", async () => {
      const me = kp!.publicKey();
      const s0 = await loadSnapshot(DEFAULT_CONTRACT_ID);
      if (s0.reserves[0].shares === 0n) {
        await invoke(DEFAULT_CONTRACT_ID, me, sign, "sweep", { business: 0 });
      }
      const s1 = await loadSnapshot(DEFAULT_CONTRACT_ID);
      const cash = BigInt(s1.businesses[0].balance);
      expect(s1.reserves[0].shares).toBeGreaterThan(0n);
      const amount = cash + 10_000_000n; // 1 XLM more than the cash on hand
      await invoke(DEFAULT_CONTRACT_ID, me, sign, "payout", { business: 0, to: me, amount });
      const s2 = await loadSnapshot(DEFAULT_CONTRACT_ID);
      expect(s2.reserves[0].shares).toBe(0n);
      // Cash is what was invested, less the 1 XLM paid beyond the old cash (minus vault rounding).
      const back = BigInt(s2.businesses[0].balance);
      expect(back).toBeLessThanOrEqual(s1.reserves[0].value - 10_000_000n + 1_000n);
      expect(back).toBeGreaterThan(s1.reserves[0].value - 10_000_000n - 1_000n);
      // Put the money back and let the policy invest the excess again.
      await invoke(DEFAULT_CONTRACT_ID, me, sign, "deposit", { from: me, business: 0, amount });
      await invoke(DEFAULT_CONTRACT_ID, me, sign, "sweep", { business: 0 });
      const s3 = await loadSnapshot(DEFAULT_CONTRACT_ID);
      expect(BigInt(s3.businesses[0].balance)).toBe(s3.reserves[0].keepLiquid);
      expect(s3.reserves[0].shares).toBeGreaterThan(0n);
    }, 240_000);

    test("contract errors surface as friendly messages before signing", async () => {
      await expect(invoke(DEFAULT_CONTRACT_ID, kp!.publicKey(), sign, "move_funds", { from: 0, to: 0, amount: 1n }))
        .rejects.toThrow(/two different businesses/);
      await expect(invoke(DEFAULT_CONTRACT_ID, kp!.publicKey(), sign, "payout", { business: 0, to: kp!.publicKey(), amount: 2_000_000_000n }))
        .rejects.toThrow(/approval limit|Not enough funds/);
    }, 120_000);
  });
});
