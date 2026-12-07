import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useApp } from "../state";
import { BizIcon, Card, colorFor, Loading, Addr } from "../components/ui";
import ActivityList from "../components/ActivityList";
import { xlm } from "../lib/format";
import { netWorth } from "../lib/chain";

export default function Home() {
  const { snap, loading, loadError, refresh, role, contractId } = useApp();
  const nav = useNavigate();
  const [hide, setHide] = useState(() => localStorage.getItem("ot.hide") === "1");
  const toggle = () => { setHide(h => { localStorage.setItem("ot.hide", h ? "0" : "1"); return !h; }); };

  if (loadError && !snap) return (
    <Card title="Couldn't read the treasury">
      <p className="note bad">{loadError}</p>
      <div className="acts"><button className="pri" onClick={refresh}>Try again</button><Link className="btn" to="/settings">Check settings</Link></div>
    </Card>
  );
  if (!snap) return <Loading />;
  const total = snap.total;
  const invested = netWorth(snap) - total;
  const money = (v: bigint) => (hide ? "•••••" : xlm(v));
  const pending = snap.proposals.filter(p => !p.executed).length;

  return (
    <>
      <div className="hero">
        <div className="mute-w small">Main treasury · {snap.businesses.length} businesses · you are <b>{role}</b></div>
        <div className="balrow">
          <div className="bal">{money(total + invested)}</div>
          <button className="eye" onClick={toggle} aria-label={hide ? "Show balances" : "Hide balances"}>{hide ? "◉" : "◎"}</button>
        </div>
        {invested > 0n && <div className="small"><Link className="w" to="/reserves">{money(total)} cash · {money(invested)} earning in DeFindex</Link></div>}
        <div className="small">Contract <Addr a={contractId} n={6} /> {loading && <span className="spin w" aria-label="Refreshing" />}</div>
        {total > 0n && (
          <>
            <div className="split" aria-hidden>
              {snap.businesses.map((b, i) => <div key={i} style={{ width: `${Number((b.balance * 1000n) / total) / 10}%`, background: colorFor(i) }} />)}
            </div>
            <div className="legend">{snap.businesses.map((b, i) => <span key={i}><i style={{ background: colorFor(i) }} />{b.name}</span>)}</div>
          </>
        )}
      </div>

      <div className="quick">
        {[["↓", "Deposit", "/businesses/0#deposit", "in"], ["⇄", "Move", "/move", "pri"], ["↑", "Pay out", "/payout", "out"],
          ["≋", "Stream", "/streams", "yel"], ["✓", `Approvals${pending ? ` (${pending})` : ""}`, "/approvals", "pri"]].map(([ic, label, to, c]) => (
          <button key={label} className="qa" onClick={() => nav(to)}><span className={`qi ${c}`}>{ic}</span>{label}</button>
        ))}
      </div>

      <div className="grid">
        <Card title={<>Businesses <Link className="small link" to="/businesses">See all</Link></>}>
          <div className="subs">
            {snap.businesses.map((b, i) => (
              <Link key={i} to={`/businesses/${i}`} className="sub">
                <BizIcon i={i} name={b.name} />
                <b>{b.name}</b>
                <span className="amt">{money(b.balance + (snap.reserves[i]?.value ?? 0n))}</span>
                <span className="meta"><span>{snap.reserves[i]?.value ? `${xlm(snap.reserves[i].value, 0)} invested` : b.daily_payout_cap > 0n ? `Cap ${xlm(b.daily_payout_cap, 0)}/day` : "No payout cap"}</span><span>#{i}</span></span>
              </Link>
            ))}
            {snap.businesses.length === 0 && <div className="empty">No businesses yet. <Link to="/businesses">Add one</Link>.</div>}
          </div>
        </Card>
        <Card title={<>Recent activity <Link className="small link" to="/activity">See all</Link></>}>
          <ActivityList limit={8} />
        </Card>
      </div>

      <div className="how">
        <div className="card"><b>Per-business ledgers</b><span className="mute small">Every business keeps its own balance inside one Stellar contract. The total is always the sum.</span></div>
        <div className="card"><b>Rules on-chain</b><span className="mute small">Daily payout caps and multi-sig approvals are enforced by the Soroban contract, not by this website.</span></div>
        <div className="card"><b>Streams</b><span className="mute small">Pay staff, rent or suppliers by the second. Recipients withdraw what has vested at any time.</span></div>
        <div className="card"><b>Idle cash earns</b><span className="mute small">Each business keeps a set amount liquid. Anything above it can sit in a DeFindex vault, and payouts pull it back automatically.</span></div>
      </div>
    </>
  );
}
