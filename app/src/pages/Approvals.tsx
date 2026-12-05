import { useState } from "react";
import { useApp } from "../state";
import { Addr, Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import { isAddress, toStroops, xlm } from "../lib/format";

export default function Approvals() {
  const { snap, send, address } = useApp();
  const [list, setList] = useState("");
  const [threshold, setThreshold] = useState(2);
  const [limit, setLimit] = useState("");
  const [err, setErr] = useState("");
  if (!snap) return <Loading />;
  const ms = snap.multisig;
  const isApprover = !!address && !!ms?.approvers.includes(address);
  const open = snap.proposals.filter(p => !p.executed);
  const done = snap.proposals.filter(p => p.executed);

  return (
    <Page title="Approvals" sub="Large payouts need sign-off from several people before the contract releases them.">
      <div className="grid wide">
        <div className="stack">
          <Card title={`Waiting for approval (${open.length})`}>
            {open.length === 0 ? <div className="empty">Nothing waiting.</div> : open.map(p => {
              const have = p.approvals.length, need = ms?.threshold ?? 0;
              return (
                <div key={p.id} className="prop">
                  <div><b>#{p.id} · {xlm(p.amount)}</b> from {snap.businesses[p.business]?.name} to <Addr a={p.to} />
                    <div className="mute small">{have} of {need} approvals · {p.approvals.map(a => <Addr key={a} a={a} />).reduce<React.ReactNode[]>((acc, x, i) => (i ? [...acc, ", ", x] : [x]), [])}</div>
                  </div>
                  <div className="btns">
                    {isApprover && !p.approvals.includes(address!) && <button className="pri" onClick={() => send("Approve payout", "approve_payout", { approver: address, id: p.id })}>Approve</button>}
                    {have >= need && address && <button className="pri" onClick={() => send("Send payout", "execute_payout", { id: p.id })}>Send now</button>}
                  </div>
                </div>
              );
            })}
            {!isApprover && open.length > 0 && <p className="mute small">Only listed approvers can approve. Once enough approvals are in, anyone can press Send.</p>}
          </Card>
          {done.length > 0 && <Card title="Sent">{done.map(p => <div key={p.id} className="prop"><div>#{p.id} · {xlm(p.amount)} to <Addr a={p.to} /> <span className="tag cr">sent</span></div></div>)}</Card>}
        </div>
        <Card title="Multi-sig settings">
          {ms ? (
            <dl className="kv">
              <dt>Limit</dt><dd>Payouts over {xlm(ms.limit)}</dd>
              <dt>Needs</dt><dd>{ms.threshold} of {ms.approvers.length} approvers</dd>
              <dt>Approvers</dt><dd>{ms.approvers.map(a => <div key={a}><Addr a={a} n={6} />{a === address ? " (you)" : ""}</div>)}</dd>
            </dl>
          ) : <p className="mute">Off. Every payout goes straight through (still subject to daily caps).</p>}
          <hr />
          <OwnerOnly>
            <form className="form" onSubmit={async e => {
              e.preventDefault(); setErr("");
              const approvers = list.split(/[\s,]+/).map(s => s.trim()).filter(Boolean);
              if (approvers.some(a => !isAddress(a))) return setErr("Each approver must be a Stellar address.");
              if (approvers.length && (threshold < 1 || threshold > approvers.length)) return setErr(`Threshold must be 1 to ${approvers.length}.`);
              try {
                const l = approvers.length ? toStroops(limit) : 0n;
                await send(approvers.length ? "Save multi-sig" : "Turn off multi-sig", "set_multisig", { approvers, threshold: approvers.length ? threshold : 0, limit: l });
              } catch (x) { setErr((x as Error).message); }
            }}>
              <Field label="Approver addresses" hint="One per line. Leave empty and save to turn multi-sig off.">
                <textarea rows={3} value={list} onChange={e => setList(e.target.value)} placeholder={"G…\nG…"} spellCheck={false} />
              </Field>
              <div className="form two">
                <Field label="Approvals needed"><input type="number" min={1} value={threshold} onChange={e => setThreshold(+e.target.value)} /></Field>
                <Field label="Limit (XLM)"><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} placeholder="100" /></Field>
              </div>
              <div className="err">{err}</div>
              <button>Save</button>
            </form>
          </OwnerOnly>
        </Card>
      </div>
    </Page>
  );
}
