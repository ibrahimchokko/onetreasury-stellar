// A TypeScript model of the Soroban contract in contracts/treasury.
// The UI runs against it in "simulator" mode; every rule mirrors the Rust code
// so the same scenarios can be checked on both sides.

export const DAY = 86_400;

export type Role = "Manager" | "Accountant";
export interface Business { name: string; balance: bigint; dailyPayoutCap: bigint; paidToday: bigint; capDay: number }
export interface Stream { business: number; recipient: string; ratePerSecond: bigint; start: number; end: number; withdrawn: bigint }
export interface Membership { role: Role; business: number }
export interface Event { kind: "deposit" | "move" | "payout" | "stream" | "withdraw" | "cancel"; detail: string; at: number }

export class TreasuryError extends Error {}

export class Treasury {
  businesses: Business[] = [];
  streams: Stream[] = [];
  members = new Map<string, Membership>();
  events: Event[] = [];
  now = 0;

  constructor(public owner: string) {}

  private biz(id: number): Business {
    const b = this.businesses[id];
    if (!b) throw new TreasuryError("UnknownBusiness");
    return b;
  }
  private positive(n: bigint) { if (n <= 0n) throw new TreasuryError("InvalidAmount"); }
  private log(kind: Event["kind"], detail: string) { this.events.unshift({ kind, detail, at: this.now }); }

  addBusiness(name: string): number {
    this.businesses.push({ name, balance: 0n, dailyPayoutCap: 0n, paidToday: 0n, capDay: 0 });
    return this.businesses.length - 1;
  }

  total(): bigint { return this.businesses.reduce((s, b) => s + b.balance, 0n); }

  setMember(addr: string, role: Role, business: number) { this.biz(business); this.members.set(addr, { role, business }); }
  removeMember(addr: string) { this.members.delete(addr); }
  canView(viewer: string, business: number): boolean {
    if (viewer === this.owner) return true;
    const m = this.members.get(viewer);
    if (!m) return false;
    return m.role === "Accountant" || m.business === business;
  }

  deposit(from: string, business: number, amount: bigint) {
    this.positive(amount);
    this.biz(business).balance += amount;
    this.log("deposit", `${from} → ${this.biz(business).name}: ${amount}`);
  }

  moveFunds(from: number, to: number, amount: bigint) {
    this.positive(amount);
    if (from === to) throw new TreasuryError("SameBusiness");
    const a = this.biz(from), b = this.biz(to);
    if (a.balance < amount) throw new TreasuryError("InsufficientFunds");
    a.balance -= amount; b.balance += amount;
    this.log("move", `${a.name} → ${b.name}: ${amount}`);
  }

  setPayoutCap(business: number, cap: bigint) {
    if (cap < 0n) throw new TreasuryError("InvalidAmount");
    this.biz(business).dailyPayoutCap = cap;
  }

  payout(business: number, to: string, amount: bigint) {
    this.positive(amount);
    const b = this.biz(business);
    if (b.balance < amount) throw new TreasuryError("InsufficientFunds");
    const today = Math.floor(this.now / DAY);
    if (b.capDay !== today) { b.capDay = today; b.paidToday = 0n; }
    if (b.dailyPayoutCap > 0n && b.paidToday + amount > b.dailyPayoutCap) throw new TreasuryError("PayoutCapExceeded");
    b.balance -= amount; b.paidToday += amount;
    this.log("payout", `${b.name} → ${to}: ${amount}`);
  }

  openStream(business: number, recipient: string, ratePerSecond: bigint, duration: number): number {
    this.positive(ratePerSecond);
    if (duration <= 0) throw new TreasuryError("InvalidAmount");
    const total = ratePerSecond * BigInt(duration);
    const b = this.biz(business);
    if (b.balance < total) throw new TreasuryError("InsufficientFunds");
    b.balance -= total;
    this.streams.push({ business, recipient, ratePerSecond, start: this.now, end: this.now + duration, withdrawn: 0n });
    this.log("stream", `${b.name} → ${recipient}: ${total} over ${duration}s`);
    return this.streams.length - 1;
  }

  private stream(id: number): Stream {
    const s = this.streams[id];
    if (!s) throw new TreasuryError("UnknownStream");
    return s;
  }
  private vested(s: Stream): bigint {
    const now = Math.min(this.now, s.end);
    return now <= s.start ? 0n : s.ratePerSecond * BigInt(now - s.start);
  }
  withdrawable(id: number): bigint { const s = this.stream(id); return this.vested(s) - s.withdrawn; }
  withdrawStream(id: number): bigint {
    const s = this.stream(id);
    const amt = this.vested(s) - s.withdrawn;
    if (amt > 0n) { s.withdrawn += amt; this.log("withdraw", `${s.recipient} took ${amt}`); }
    return amt;
  }
  cancelStream(id: number): bigint {
    const s = this.stream(id);
    if (this.now >= s.end) return 0n;
    const refund = s.ratePerSecond * BigInt(s.end - s.start) - this.vested(s);
    s.end = Math.max(this.now, s.start);
    this.biz(s.business).balance += refund;
    this.log("cancel", `stream #${id} refunded ${refund}`);
    return refund;
  }

  advance(seconds: number) { this.now += seconds; }
}
