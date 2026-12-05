import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useApp } from "../state";
import { Addr, BizIcon, Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import { duration, isAddress, toStroops, xlm } from "../lib/format";
import { networkNow } from "../lib/chain";

const DURATIONS: [string, number][] = [["1 hour", 3600], ["1 day", 86400], ["1 week", 604800], ["30 days", 2592000]];

export default function Streams() {
  const { snap, send, address, isOwner } = useApp();
  const [q] = useSearchParams();
  const [biz, setBiz] = useState(Number(q.get("from") ?? 0));
  const [to, setTo] = useState("");
  const [total, setTotal] = useState("");
  const [dur, setDur] = useState(86400);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Math.floor(networkNow()));
  useEffect(() => { const t = setInterval(() => setNow(Math.floor(networkNow())), 1000); return () => clearInterval(t); }, []);
  if (!snap) return <Loading />;

  // Live estimate between refreshes: vested = rate * (min(now,end) - start)
  const live = (s: (typeof snap.streams)[number]) => {
    const t = Math.min(now, Number(s.end));
    const vested = t <= Number(s.start) ? 0n : s.rate_per_second * BigInt(t - Number(s.start));
    return vested - s.withdrawn;
  };

  return (
    <Page title="Streams" sub="Pay by the second, like a salary that fills up live. The full amount is reserved from the business up front.">
      <div className="grid wide">
        <Card title="Open a stream">
          <OwnerOnly>
            <form className="form" onSubmit={async e => {
              e.preventDefault(); setErr("");
              if (!isAddress(to)) return setErr("Enter a valid Stellar address.");
              try {
                const amount = toStroops(total);
                const rate = amount / BigInt(dur);
                if (rate <= 0n) return setErr("Amount too small for that duration.");
                if (rate * BigInt(dur) > snap.businesses[biz].balance) return setErr("Not enough in that business.");
                await send("Open stream", "open_stream", { business: biz, recipient: to.trim(), rate_per_second: rate, duration: BigInt(dur) });
                setTotal("");
              } catch (x) { setErr((x as Error).message); }
            }}>
              <Field label="From business"><select value={biz} onChange={e => setBiz(+e.target.value)}>{snap.businesses.map((b, i) => <option key={i} value={i}>{b.name}</option>)}</select></Field>
              <Field label="Recipient address"><input value={to} onChange={e => setTo(e.target.value)} placeholder="G…" spellCheck={false} /></Field>
              <Field label="Total amount (XLM)"><input inputMode="decimal" value={total} onChange={e => setTotal(e.target.value)} placeholder="30" /></Field>
              <Field label="Over">
                <div className="chips">{DURATIONS.map(([l, s]) => (
                  <label key={s}><input type="radio" name="dur" checked={dur === s} onChange={() => setDur(s)} /><span>{l}</span></label>))}</div>
              </Field>
              <div className="err">{err}</div>
              <button className="pri">Open stream</button>
            </form>
          </OwnerOnly>
        </Card>
        <Card title={`All streams (${snap.streams.length})`}>
          {snap.streams.length === 0 ? <div className="empty">No streams yet.</div> : (
            <div className="subs">
              {[...snap.streams].reverse().map(s => {
                const b = snap.businesses[s.business];
                const totalAmt = s.rate_per_second * (s.end - s.start);
                const vested = live(s) + s.withdrawn;
                const pct = totalAmt > 0n ? Number((vested * 1000n) / totalAmt) / 10 : 100;
                const ended = now >= Number(s.end);
                const mine = address === s.recipient;
                return (
                  <div key={s.id} className="stream">
                    <BizIcon i={s.business} name={b?.name ?? "?"} />
                    <div>
                      <b>#{s.id} · {b?.name} → <Addr a={s.recipient} /></b>
                      <div className="mute small">{xlm(s.rate_per_second, 7)}/s · {xlm(totalAmt)} over {duration(Number(s.end - s.start))} · {ended ? "ended" : `${duration(Number(s.end) - now)} left`}</div>
                      <div className="prog"><div style={{ width: `${Math.min(100, pct)}%` }} /></div>
                      <div className="small">Withdrawable now <b>{xlm(live(s), 4)}</b> · withdrawn {xlm(s.withdrawn)}</div>
                    </div>
                    <div className="btns">
                      {mine && <button className="pri" disabled={live(s) <= 0n} onClick={() => send("Withdraw stream", "withdraw_stream", { id: s.id })}>Withdraw</button>}
                      {isOwner && !ended && <button className="warn" onClick={() => { if (confirm(`Cancel stream #${s.id}? The recipient keeps what has vested; the rest returns to ${b?.name}.`)) send("Cancel stream", "cancel_stream", { id: s.id }); }}>Cancel</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </Page>
  );
}
