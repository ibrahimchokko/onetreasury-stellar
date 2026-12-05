import { ago, duration, fromStroops, isAddress, short, toStroops, xlm } from "../src/lib/format";

test("toStroops parses XLM amounts exactly", () => {
  expect(toStroops("1")).toBe(10_000_000n);
  expect(toStroops("2.5")).toBe(25_000_000n);
  expect(toStroops("0.0000001")).toBe(1n);
  expect(toStroops("1,250")).toBe(12_500_000_000n);
});
test("toStroops rejects bad input", () => {
  for (const bad of ["", "abc", "-1", "0", "1.12345678", "1e3"]) expect(() => toStroops(bad)).toThrow();
});
test("fromStroops formats with separators", () => {
  expect(fromStroops(12_500_000_000n)).toBe("1,250.00");
  expect(fromStroops(1n, 7)).toBe("0.0000001");
  expect(fromStroops(-25_000_000n)).toBe("-2.50");
  expect(xlm(10_000_000n, 0)).toBe("1 XLM");
});
test("addresses", () => {
  expect(isAddress("GCFHB3TUVUDF3IDRTELFX6J6KPULAEOXMAPNITYNF7KHUP2SE43URJEA")).toBe(true);
  expect(isAddress("CCALRZ5BNZBHHUEKDAM2B4LLZHY7T3JRTQMABFSMQ44A662ZG4OAAUBT")).toBe(true);
  expect(isAddress("GABC")).toBe(false);
  expect(short("GCFHB3TUVUDF3IDRTELFX6J6KPULAEOXMAPNITYNF7KHUP2SE43URJEA")).toBe("GCFH…RJEA");
});
test("time helpers", () => {
  expect(ago(100, 130)).toBe("30s ago");
  expect(ago(0, 7200)).toBe("2h ago");
  expect(duration(86400)).toBe("1 days");
  expect(duration(5400)).toBe("1.5 hours");
});
