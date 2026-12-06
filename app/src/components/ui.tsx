import { type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../state";
import { NETWORK } from "../config";
import { short } from "../lib/format";

export const COLORS = ["#2f5bea", "#0f9d62", "#e2553f", "#c98a00", "#7a4cd9", "#0aa2b8", "#d6457a", "#4b6b2f"];
export const colorFor = (i: number) => COLORS[i % COLORS.length];
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();

export function BizIcon({ i, name, size = 44 }: { i: number; name: string; size?: number }) {
  return <span className="ic" style={{ background: colorFor(i), width: size, height: size }} aria-hidden>{initials(name)}</span>;
}

export function Page({ title, sub, actions, children }: { title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="page">
      <div className="ph">
        <div><h1>{title}</h1>{sub && <p className="mute">{sub}</p>}</div>
        {actions && <div className="hdr">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Card({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{title && <h2>{title}</h2>}{children}</div>;
}

/** Shows children only for allowed roles; otherwise explains why. */
export function OwnerOnly({ children, also }: { children: ReactNode; also?: boolean }) {
  const { address, isOwner, connectWallet } = useApp();
  if (!address) return (
    <div className="note">Connect your Freighter wallet (set to Testnet) to do this.
      <div className="acts" style={{ marginTop: 10 }}><button className="pri" onClick={connectWallet}>Connect wallet</button></div></div>
  );
  if (!isOwner && !also) return (
    <div className="note">Only this treasury's owner can do this. You can <Link to="/settings">create your own treasury</Link> in one click and be its owner.</div>
  );
  return <>{children}</>;
}

export function Addr({ a, n = 4 }: { a: string; n?: number }) {
  const kind = a.startsWith("C") ? "contract" : "account";
  return <a className="addr" href={`${NETWORK.explorer}/${kind}/${a}`} target="_blank" rel="noreferrer" title={a}>{short(a, n)}</a>;
}

export function Loading({ what = "Reading the treasury from Stellar testnet…" }: { what?: string }) {
  return <div className="empty"><span className="spin" aria-hidden /> {what}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label>{label}{children}{hint && <span className="hint">{hint}</span>}</label>;
}

export function Busy() {
  const { busy } = useApp();
  return busy ? <div className="busy" role="status"><span className="spin" /> {busy}… confirm in Freighter, then wait for the ledger (about 5s)</div> : null;
}
