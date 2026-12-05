import { Treasury, TreasuryError } from "./treasury";

function setup() {
  const t = new Treasury("OWNER");
  t.addBusiness("Mama Put Kitchen");
  t.addBusiness("Gadget Hub Ikeja");
  return t;
}

test("deposit credits business and total", () => {
  const t = setup();
  t.deposit("C", 0, 5000n); t.deposit("C", 1, 2000n);
  expect(t.businesses[0].balance).toBe(5000n);
  expect(t.total()).toBe(7000n);
});

test("deposit rejects bad input", () => {
  const t = setup();
  expect(() => t.deposit("C", 0, 0n)).toThrow("InvalidAmount");
  expect(() => t.deposit("C", 9, 1n)).toThrow("UnknownBusiness");
});

test("move keeps total", () => {
  const t = setup();
  t.deposit("C", 0, 5000n);
  t.moveFunds(0, 1, 1500n);
  expect(t.businesses.map(b => b.balance)).toEqual([3500n, 1500n]);
  expect(t.total()).toBe(5000n);
  expect(() => t.moveFunds(0, 1, 10000n)).toThrow("InsufficientFunds");
  expect(() => t.moveFunds(0, 0, 1n)).toThrow("SameBusiness");
});

test("payout respects daily cap and resets next day", () => {
  const t = setup();
  t.deposit("C", 0, 10000n);
  t.setPayoutCap(0, 3000n);
  t.payout(0, "S", 2000n);
  expect(() => t.payout(0, "S", 1500n)).toThrow(TreasuryError);
  t.advance(86400);
  t.payout(0, "S", 3000n);
  expect(t.businesses[0].balance).toBe(5000n);
});

test("stream vests per second and cancel refunds", () => {
  const t = setup();
  t.deposit("C", 0, 10000n);
  const id = t.openStream(0, "STAFF", 10n, 100);
  expect(t.businesses[0].balance).toBe(9000n);
  t.advance(30);
  expect(t.withdrawStream(id)).toBe(300n);
  t.advance(20);
  expect(t.cancelStream(id)).toBe(500n);
  expect(t.businesses[0].balance).toBe(9500n);
  t.advance(1000);
  expect(t.withdrawStream(id)).toBe(200n);
  expect(t.withdrawable(id)).toBe(0n);
});

test("roles control visibility", () => {
  const t = setup();
  t.setMember("MGR", "Manager", 1);
  t.setMember("ACC", "Accountant", 0);
  expect(t.canView("OWNER", 0)).toBe(true);
  expect(t.canView("MGR", 1)).toBe(true);
  expect(t.canView("MGR", 0)).toBe(false);
  expect(t.canView("ACC", 1)).toBe(true);
  expect(t.canView("X", 0)).toBe(false);
});
