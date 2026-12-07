import { Link, useLocation, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useApp } from "../state";
import { BizIcon, Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import ActivityList from "../components/ActivityList";
import { toStroops, xlm, fromStroops } from "../lib/format";
import { toCsv, download } from "../lib/csv";

export function BusinessList() {
  const { snap, send } = useApp();
  const [name, setName] = useState("");
  if (!snap) return <Loading />;
  return (
    <Page title="Businesses" sub="Each business has its own balance inside the treasury.">
      <div className="grid wide">
        <div className="cards">
          {snap.businesses.map((b, i) => (
            <Link key={i} to={`/businesses/${i}`} className="card bizcard">
              <BizIcon i={i} name={b.name} size={52} />
              <div><b>{b.name}</b><div className="mute small">Business #{i}</div></div>
              <div className="big">{xlm(b.balance)}</div>
              <div className="mute small">{b.daily_payout_cap > 0n ? `Daily cap ${xlm(b.daily_payout_cap, 0)} · used ${xlm(b.paid_today)}` : "No payout cap"}</div>
            </Link>
          ))}
        </div>
        <Card title="Add a business">
          <OwnerOnly>
            <form className="form" onSubmit={async e => {
              e.preventDefault();
              if (!name.trim()) return;
              const id = await send<number>("Add business", "add_business", { name: name.trim() });
              if (id !== undefined) setName("");
            }}>
              <Field label="Business name"><input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="e.g. Lagos Laundry" required /></Field>
              <button className="pri">Add business</button>
            </form>
          </OwnerOnly>
        </Card>
      </div>
    </Page>
  );
}

export function BusinessDetail() {
  const { id: raw } = useParams();
  const id = Number(raw);
  const { snap, send, address, activity, isOwner } = useApp();
  const { hash } = useLocation();
  const [amt, setAmt] = useState("");
  const [cap, setCap] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { if (hash === "#deposit") document.getElementById("deposit")?.focus(); }, [hash]);

  if (!snap) return <Loading />;
  const b = snap.businesses[id];
  if (!b) return <Page title="Not found"><p>That business doesn't exist. <Link to="/businesses">Back to businesses</Link></p></Page>;

  const statement = () => {
    const rows = (activity ?? []).filter(a => a.businesses.includes(id)).map(a => ({
      date: new Date(a.at * 1000).toISOString(), type: a.kind,
      amount_xlm: fromStroops(a.effect[id] ?? 0n, 7), counterparty: a.counterparty ?? "", ledger: a.ledger, tx: a.tx,
    }));
    if (!rows.length) return;
    download(`${b.name.replace(/\W+/g, "-")}-statement.csv`, toCsv(rows));
  };

  return (
    <Page title={b.name} sub={<>Business #{id} · <Link to="/businesses">All businesses</Link></>}
      actions={<button onClick={statement} disabled={!activity?.some(a => a.businesses.includes(id))}>Download statement (CSV)</button>}>
      <div className="stats">
        <div className="stat in"><span>Cash</span><b>{xlm(b.balance)}</b>{(snap.reserves[id]?.value ?? 0n) > 0n && <Link className="small" to="/reserves">+ {xlm(snap.reserves[id].value)} invested</Link>}</div>
        <div className="stat yel"><span>Daily payout cap</span><b>{b.daily_payout_cap > 0n ? xlm(b.daily_payout_cap) : "None"}</b></div>
        <div className="stat out"><span>Paid out today</span><b>{xlm(b.paid_today)}</b></div>
      </div>
      <div className="grid">
        <div className="stack">
          <Card title="Deposit">
            <p className="mute small">Anyone can pay this business. The XLM moves from your wallet into the treasury and is credited here.</p>
            {!address ? <OwnerOnly also>{null}</OwnerOnly> : (
              <form className="form" onSubmit={async e => {
                e.preventDefault(); setErr("");
                try { const v = toStroops(amt); const r = await send("Deposit", "deposit", { from: address, business: id, amount: v }); if (r !== undefined || r === null) setAmt(""); }
                catch (x) { setErr((x as Error).message); }
              }}>
                <Field label="Amount (XLM)"><input id="deposit" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} placeholder="10" /></Field>
                <div className="err">{err}</div>
                <button className="pri">Deposit</button>
              </form>
            )}
          </Card>
          <Card title="Daily payout cap">
            <OwnerOnly>
              <form className="form" onSubmit={async e => {
                e.preventDefault(); setErr("");
                try { const v = cap.trim() === "0" ? 0n : toStroops(cap); await send("Set payout cap", "set_payout_cap", { business: id, cap: v }); setCap(""); }
                catch (x) { setErr((x as Error).message); }
              }}>
                <Field label="Cap per day (XLM)" hint="Enter 0 to remove the cap."><input inputMode="decimal" value={cap} onChange={e => setCap(e.target.value)} placeholder="50" /></Field>
                <button>Save cap</button>
              </form>
            </OwnerOnly>
          </Card>
          {isOwner && <div className="acts"><Link className="btn" to={`/payout?from=${id}`}>Pay out</Link><Link className="btn" to={`/move?from=${id}`}>Move money</Link><Link className="btn" to={`/streams?from=${id}`}>Open stream</Link></div>}
        </div>
        <Card title="Activity"><ActivityList business={id} /></Card>
      </div>
    </Page>
  );
}
