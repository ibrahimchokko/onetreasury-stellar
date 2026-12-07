import { summarizeVault, sweepable } from "../src/lib/vault";
import { netWorth } from "../src/lib/chain";
import { friendlyError } from "../src/lib/errors";

test("summarizeVault reads DeFindex results", () => {
  const v = summarizeVault("CVAULT", {
    name: "DeFindex-Vault-XLM", symbol: "DFXLM",
    assets: [{ address: "CXLM", strategies: [{ address: "CSTRAT", name: "XLM Blend Strategy", paused: false }] }],
    funds: [{ asset: "CXLM", idle_amount: 70n, invested_amount: 30n, total_amount: 100n,
      strategy_allocations: [{ amount: 30n, paused: false, strategy_address: "CSTRAT" }] }],
    perShare: [16676724099n],
  });
  expect(v).toMatchObject({ name: "DeFindex-Vault-XLM", asset: "CXLM", idle: 70n, invested: 30n, total: 100n, sharePrice: 16676724099n });
  expect(v.strategies).toEqual([{ name: "XLM Blend Strategy", address: "CSTRAT", paused: false, amount: 30n }]);
});

test("summarizeVault tolerates empty results", () => {
  const v = summarizeVault("CVAULT", { name: "", symbol: "", assets: [], funds: [], perShare: [] });
  expect([v.total, v.sharePrice, v.strategies]).toEqual([0n, 0n, []]);
});

test("sweepable is the cash above the keep-liquid line", () => {
  expect(sweepable(100n, 30n)).toBe(70n);
  expect(sweepable(20n, 30n)).toBe(0n);
  expect(sweepable(100n, null)).toBe(0n);
  expect(sweepable(100n, 0n)).toBe(100n);
});

test("net worth adds invested value to cash", () => {
  expect(netWorth({ total: 50n, reserves: [{ keepLiquid: null, shares: 3n, value: 20n }, { keepLiquid: 5n, shares: 0n, value: 0n }] })).toBe(70n);
});

test("reserve errors read well", () => {
  expect(friendlyError(new Error("Error(Contract, #17)"))).toMatch(/No yield vault/);
  expect(friendlyError(new Error("Error(Contract, #19)"))).toMatch(/keep-liquid/);
  expect(friendlyError(new Error("Error(Contract, #20)"))).toMatch(/Withdraw it all/);
});
