import { Link, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useApp } from "../state";
import { Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import { isAddress, toStroops, xlm } from "../lib/format";

export default function Payout() {
  const { snap, send } = useApp();
  const [q] = useSearchParams();
  const [biz, setBiz] = useState(Number(q.get("from") ?? 0));
  const [to, setTo] = useState("");
  const [amt, setAmt] = useState("");
  const [err, setErr] = useState("");
  if (!snap) return <Loading />;
  const b = snap.businesses[biz];
  const ms = snap.multisig;
  let needsApproval = false;
  try { needsApproval = !!ms && toStroops(amt) > ms.limit; } catch { /* empty input */ }

  return (
    <Page title="Pay out" sub="Send XLM from a business to any Stellar account.">
      <div className="grid wide">
        <Card>
          <OwnerOnly>
            <form className="form" onSubmit={async e => {
              e.preventDefault(); setErr("");
              if (!isAddress(to)) return setErr("Enter a valid Stellar address (starts with G or C, 56 characters).");
              try {
                const v = toStroops(amt);
                if (v > b.balance) return setErr(`${b.name} only has ${xlm(b.balance)}.`);
                if (needsApproval) {
                  const id = await send<number>("Propose payout", "propose_payout", { business: biz, to: to.trim(), amount: v });
                  if (id !== undefined) { setAmt(""); setErr(""); }
                } else {
                  await send("Pay out", "payout", { business: biz, to: to.trim(), amount: v }); setAmt("");
                }
              } catch (x) { setErr((x as Error).message); }
            }}>
              <Field label="From business" hint={b && `Available ${xlm(b.balance)}${b.daily_payout_cap > 0n ? ` · cap left today ${xlm(b.daily_payout_cap - b.paid_today < 0n ? 0n : b.daily_payout_cap - b.paid_today)}` : ""}`}>
                <select value={biz} onChange={e => setBiz(+e.target.value)}>{snap.businesses.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select>
              </Field>
              <Field label="Recipient address"><input value={to} onChange={e => setTo(e.target.value)} placeholder="G…" spellCheck={false} autoComplete="off" /></Field>
              <Field label="Amount (XLM)"><input inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} placeholder="20" /></Field>
              {needsApproval && <div className="note">This is above the {xlm(ms!.limit)} approval limit, so it will be <b>proposed</b> and needs {ms!.threshold} approvals before it is sent. Track it on <Link to="/approvals">Approvals</Link>.</div>}
              <div className="err">{err}</div>
              <button className="pri">{needsApproval ? "Propose payout" : "Pay out"}</button>
            </form>
          </OwnerOnly>
        </Card>
        <Card title="Rules for this treasury">
          <dl className="kv">
            <dt>Daily cap</dt><dd>Set per business on its page. Resets every UTC day.</dd>
            <dt>Approvals</dt><dd>{ms ? `Payouts over ${xlm(ms.limit)} need ${ms.threshold} of ${ms.approvers.length} approvers.` : "Not set up. Every payout goes straight through."}</dd>
          </dl>
        </Card>
      </div>
    </Page>
  );
}
