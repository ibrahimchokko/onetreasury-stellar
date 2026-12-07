import { Link } from "react-router-dom";
import { useApp } from "../state";
import type { Activity } from "../lib/events";
import { ago, xlm } from "../lib/format";
import { NETWORK } from "../config";
import { networkNow } from "../lib/chain";
import { Addr, Loading } from "./ui";

const LABEL: Record<Activity["kind"], [string, string, string]> = {
  deposit: ["↓", "cr", "Money in"], payout: ["↑", "dr", "Paid out"], move: ["⇄", "mv", "Moved"],
  stream: ["≋", "dr", "Stream opened"], withdraw: ["≋", "mv", "Stream withdrawal"],
  cancel: ["✕", "mv", "Stream cancelled"], proposal: ["✓", "mv", "Payout proposed"],
  invest: ["▲", "mv", "Put to work"], divest: ["▼", "mv", "Brought back"],
};

export default function ActivityList({ items, business, limit }: { items?: Activity[]; business?: number; limit?: number }) {
  const { activity, activityError, snap } = useApp();
  const all = items ?? activity;
  if (activityError && !all) return <div className="note bad">Could not load activity: {activityError}</div>;
  if (!all) return <Loading what="Loading on-chain events…" />;
  let list = business === undefined ? all : all.filter(a => a.businesses.includes(business));
  if (limit) list = list.slice(0, limit);
  if (list.length === 0) return <div className="empty">No activity in the last 7 days.</div>;
  const name = (i: number) => snap?.businesses[i]?.name ?? `Business ${i}`;
  return (
    <ul className="tx">
      {list.map(a => {
        const [icon, cls, label] = LABEL[a.kind];
        const eff = business !== undefined ? a.effect[business] : undefined;
        const signed = eff ?? (a.kind === "deposit" ? a.amount : a.kind === "payout" || a.kind === "stream" || a.kind === "invest" ? -a.amount : a.amount);
        const what = a.kind === "move" ? `${name(a.businesses[0])} → ${name(a.businesses[1])}`
          : a.kind === "withdraw" || a.kind === "cancel" ? `Stream #${a.ref}`
          : name(a.businesses[0]);
        return (
          <li key={a.id}>
            <span className={`ic ${cls}`} aria-hidden>{icon}</span>
            <b>{label} · {a.businesses[0] !== undefined && a.kind !== "move" ? <Link to={`/businesses/${a.businesses[0]}`}>{what}</Link> : what}</b>
            <span className={`amt ${signed < 0n ? "dr" : a.kind === "deposit" ? "cr" : ""}`}>{signed < 0n ? "−" : a.kind === "deposit" ? "+" : ""}{xlm(signed < 0n ? -signed : signed)}</span>
            <span className="meta">{a.counterparty ? <>{a.kind === "deposit" ? "from " : "to "}<Addr a={a.counterparty} /></> : a.kind === "cancel" ? "refund to business" : a.kind === "invest" ? "cash → yield vault" : a.kind === "divest" ? "yield vault → cash" : ""}</span>
            <a className="when" href={`${NETWORK.explorer}/tx/${a.tx}`} target="_blank" rel="noreferrer">{ago(a.at, networkNow())}</a>
          </li>
        );
      })}
    </ul>
  );
}
