import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useApp } from "../state";
import { Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import { toStroops, xlm } from "../lib/format";

export default function Move() {
  const { snap, send } = useApp();
  const [q] = useSearchParams();
  const [from, setFrom] = useState(Number(q.get("from") ?? 0));
  const [to, setTo] = useState(from === 0 ? 1 : 0);
  const [amt, setAmt] = useState("");
  const [err, setErr] = useState("");
  if (!snap) return <Loading />;
  const bs = snap.businesses;
  return (
    <Page title="Move money" sub="Move funds between your businesses. The treasury total does not change and no money leaves the contract.">
      <Card>
        <OwnerOnly>
          {bs.length < 2 ? <p className="note">You need at least two businesses.</p> : (
            <form className="form two" onSubmit={async e => {
              e.preventDefault(); setErr("");
              if (from === to) return setErr("Pick two different businesses.");
              try { const v = toStroops(amt); if (v > bs[from].balance) return setErr(`${bs[from].name} only has ${xlm(bs[from].balance)}.`);
                await send("Move money", "move_funds", { from, to, amount: v }); setAmt(""); }
              catch (x) { setErr((x as Error).message); }
            }}>
              <Field label="From" hint={`Available: ${xlm(bs[from]?.balance ?? 0n)}`}>
                <select value={from} onChange={e => setFrom(+e.target.value)}>{bs.map((b, i) => <option key={i} value={i}>{b.name}</option>)}</select>
              </Field>
              <Field label="To">
                <select value={to} onChange={e => setTo(+e.target.value)}>{bs.map((b, i) => <option key={i} value={i}>{b.name}</option>)}</select>
              </Field>
              <Field label="Amount (XLM)"><input inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} placeholder="25" /></Field>
              <div className="err full">{err}</div>
              <button className="pri full">Move</button>
            </form>
          )}
        </OwnerOnly>
      </Card>
    </Page>
  );
}
