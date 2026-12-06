export const STROOPS = 10_000_000n;

/** 123456789n -> "12.3456789" trimmed, with thousands separators. */
export function fromStroops(v: bigint | number | string, digits = 2): string {
  const n = BigInt(v);
  const neg = n < 0n;
  const a = neg ? -n : n;
  const whole = a / STROOPS;
  const frac = (a % STROOPS).toString().padStart(7, "0").slice(0, Math.max(digits, 0));
  const w = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + w + (digits > 0 ? "." + frac : "");
}

export const xlm = (v: bigint | number | string, digits = 2) => `${fromStroops(v, digits)} XLM`;

/** "12.5" -> 125000000n. Throws on bad input or more than 7 decimals. */
export function toStroops(input: string): bigint {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,7})?$/.test(s)) throw new Error("Enter an amount like 10 or 2.5");
  const [w, f = ""] = s.split(".");
  const v = BigInt(w) * STROOPS + BigInt(f.padEnd(7, "0"));
  if (v <= 0n) throw new Error("Amount must be more than zero");
  return v;
}

export const short = (a: string, n = 4) => (a && a.length > 2 * n + 1 ? `${a.slice(0, n)}…${a.slice(-n)}` : a);

export function isAddress(a: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(a.trim()) || /^C[A-Z2-7]{55}$/.test(a.trim());
}

export function ago(unixSeconds: number, now = Date.now() / 1000): string {
  const d = Math.max(0, Math.round(now - unixSeconds));
  if (d < 60) return `${d}s ago`;
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}

export function duration(seconds: number): string {
  if (seconds >= 86400) return `${+(seconds / 86400).toFixed(1)} days`;
  if (seconds >= 3600) return `${+(seconds / 3600).toFixed(1)} hours`;
  return `${Math.round(seconds / 60)} min`;
}
