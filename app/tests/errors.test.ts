import { errorFromCode, friendlyError } from "../src/lib/errors";

test("maps contract error codes from simulation messages", () => {
  expect(friendlyError(new Error("HostError: Error(Contract, #7)"))).toMatch(/daily payout cap/);
  expect(friendlyError("Error(Contract, #10)")).toMatch(/Approvals page/);
  expect(errorFromCode(99)).toBe("Contract error #99");
});
test("wallet and account errors read naturally", () => {
  expect(friendlyError(new Error("User declined access"))).toMatch(/cancelled/);
  expect(friendlyError(new Error("Account not found: G..."))).toMatch(/Friendbot/);
});
test("expired transactions point at the clock", () => {
  expect(friendlyError(new Error('{"result":"tx_too_late"}'))).toMatch(/clock/);
});
