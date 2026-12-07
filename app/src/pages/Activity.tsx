import { useState } from "react";
import { useApp } from "../state";
import { Card, Page } from "../components/ui";
import ActivityList from "../components/ActivityList";
import type { Activity as A } from "../lib/events";
import { toCsv, download } from "../lib/csv";
import { fromStroops } from "../lib/format";

const KINDS: (A["kind"] | "all")[] = ["all", "deposit", "payout", "move", "stream", "withdraw", "cancel", "proposal", "invest", "divest"];

export default function Activity() {
  const { activity, snap, refreshActivity } = useApp();
  const [kind, setKind] = useState<(typeof KINDS)[number]>("all");
  const [biz, setBiz] = useState<number | "all">("all");
  const items = (activity ?? []).filter(a => (kind === "all" || a.kind === kind) && (biz === "all" || a.businesses.includes(biz)));
  const exportCsv = () => download("onetreasury-activity.csv", toCsv(items.map(a => ({
    date: new Date(a.at * 1000).toISOString(), type: a.kind,
    businesses: a.businesses.map(i => snap?.businesses[i]?.name ?? i).join(" > "),
    amount_xlm: fromStroops(a.amount, 7), counterparty: a.counterparty ?? "", ledger: a.ledger, tx: a.tx,
  }))));
  return (
    <Page title="Activity" sub="Read straight from the contract's on-chain events (the testnet RPC keeps about 7 days)."
      actions={<><button onClick={refreshActivity}>Refresh</button><button className="pri" onClick={exportCsv} disabled={!items.length}>Export CSV</button></>}>
      <Card>
        <div className="bar">
          <select value={kind} onChange={e => setKind(e.target.value as typeof kind)} aria-label="Type">{KINDS.map(k => <option key={k} value={k}>{k === "all" ? "All types" : k}</option>)}</select>
          <select value={biz} onChange={e => setBiz(e.target.value === "all" ? "all" : +e.target.value)} aria-label="Business">
            <option value="all">All businesses</option>{snap?.businesses.map((b, i) => <option key={i} value={i}>{b.name}</option>)}
          </select>
        </div>
        <ActivityList items={activity ? items : undefined} />
      </Card>
    </Page>
  );
}
