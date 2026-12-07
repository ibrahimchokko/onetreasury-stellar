import { parseEvent } from "../src/lib/events";

const base = { id: "1", ledger: 10, at: 1000, tx: "abc" };

test("deposit credits one business", () => {
  const a = parseEvent({ ...base, topic: ["deposit", 2], value: ["GFROM", 50n] })!;
  expect(a.kind).toBe("deposit");
  expect(a.businesses).toEqual([2]);
  expect(a.effect).toEqual({ 2: 50n });
  expect(a.counterparty).toBe("GFROM");
});
test("move debits one and credits the other", () => {
  const a = parseEvent({ ...base, topic: ["move", 1, 3], value: [20n] })!;
  expect(a.effect).toEqual({ 1: -20n, 3: 20n });
});
test("payout, stream, withdraw, cancel, proposal", () => {
  expect(parseEvent({ ...base, topic: ["payout", 0], value: ["GTO", 7n] })!.effect).toEqual({ 0: -7n });
  const s = parseEvent({ ...base, topic: ["stream", 4], value: [3, "GREC", 900n] })!;
  expect([s.ref, s.businesses, s.effect]).toEqual([4, [3], { 3: -900n }]);
  expect(parseEvent({ ...base, topic: ["withdraw", 4], value: [12n] })!.amount).toBe(12n);
  expect(parseEvent({ ...base, topic: ["cancel", 4], value: [88n] })!.kind).toBe("cancel");
  const p = parseEvent({ ...base, topic: ["proposal", 0], value: [1, "GTO", 5n] })!;
  expect([p.kind, p.businesses, p.effect]).toEqual(["proposal", [1], {}]);
});
test("unknown events are skipped", () => {
  expect(parseEvent({ ...base, topic: ["something"], value: [] })).toBeNull();
});
test("invest and divest move cash in and out of the vault", () => {
  const i = parseEvent({ ...base, topic: ["invest", 2], value: [500n, 30n] })!;
  expect([i.kind, i.businesses, i.effect, i.amount, i.ref]).toEqual(["invest", [2], { 2: -500n }, 500n, 30]);
  const d = parseEvent({ ...base, topic: ["divest", 2], value: [30n, 510n] })!;
  expect([d.kind, d.effect, d.amount]).toEqual(["divest", { 2: 510n }, 510n]);
});
