import { useMemo, useReducer, useState } from "react";
import { Treasury } from "./treasury";

const fmt = (n: bigint) => (Number(n) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const toUnits = (s: string) => BigInt(Math.round(parseFloat(s || "0") * 100));

function seed() {
  const t = new Treasury("GOWNER…TEST");
  ["Mama Put Kitchen", "Gadget Hub Ikeja", "Adire Threads", "Swift Errands Logistics"].forEach(n => t.addBusiness(n));
  t.deposit("GCUST…A1", 0, 420_000n); t.deposit("GCUST…B2", 1, 1_250_000n);
  t.deposit("GCUST…C3", 2, 310_000n); t.deposit("GCUST…D4", 3, 640_000n);
  t.setPayoutCap(1, 500_000n);
  t.openStream(3, "GRIDER…ADE", 2n, 3600);
  return t;
}

export default function App() {
  const t = useMemo(seed, []);
  const [, rerender] = useReducer(x => x + 1, 0);
  const [msg, setMsg] = useState("");
  const [biz, setBiz] = useState(0);
  const [to, setTo] = useState(1);
  const [amount, setAmount] = useState("100");
  const [recipient, setRecipient] = useState("GSUPPLIER…XYZ");

  const run = (label: string, fn: () => unknown) => {
    try { fn(); setMsg(`✓ ${label}`); } catch (e) { setMsg(`✗ ${(e as Error).message}`); }
    rerender();
  };

  return (
    <main>
      <header>
        <h1>OneTreasury</h1>
        <p>One Stellar treasury for all your businesses: per-business ledgers, capped payouts and Drips-style payment streams, enforced by a Soroban smart contract.</p>
        <span className="badge">Simulator · mirrors contracts/treasury</span>
      </header>

      <section className="total"><small>Main treasury total</small><strong>{fmt(t.total())}</strong><small>Sim clock: {t.now}s</small></section>

      <section className="grid">
        {t.businesses.map((b, i) => (
          <article key={i} className={i === biz ? "card sel" : "card"} onClick={() => setBiz(i)}>
            <h3>{b.name}</h3>
            <strong>{fmt(b.balance)}</strong>
            <small>{b.dailyPayoutCap > 0n ? `Daily payout cap ${fmt(b.dailyPayoutCap)} · used ${fmt(b.paidToday)}` : "No payout cap"}</small>
          </article>
        ))}
      </section>

      <section className="panel">
        <h2>Actions on {t.businesses[biz].name}</h2>
        <label>Amount (USDC) <input value={amount} onChange={e => setAmount(e.target.value)} /></label>
        <label>Recipient <input value={recipient} onChange={e => setRecipient(e.target.value)} /></label>
        <label>Move to <select value={to} onChange={e => setTo(+e.target.value)}>
          {t.businesses.map((b, i) => <option key={i} value={i}>{b.name}</option>)}
        </select></label>
        <div className="btns">
          <button onClick={() => run("Deposit", () => t.deposit("GCUSTOMER…", biz, toUnits(amount)))}>Deposit</button>
          <button onClick={() => run("Move", () => t.moveFunds(biz, to, toUnits(amount)))}>Move</button>
          <button onClick={() => run("Payout", () => t.payout(biz, recipient, toUnits(amount)))}>Pay out</button>
          <button onClick={() => run("Cap set", () => t.setPayoutCap(biz, toUnits(amount)))}>Set daily cap</button>
          <button onClick={() => run("Stream opened (1 hour)", () => t.openStream(biz, recipient, toUnits(amount) / 3600n || 1n, 3600))}>Stream over 1h</button>
          <button className="ghost" onClick={() => run("Advanced 10 min", () => t.advance(600))}>+10 min</button>
          <button className="ghost" onClick={() => run("Advanced 1 day", () => t.advance(86400))}>+1 day</button>
        </div>
        {msg && <p className="msg">{msg}</p>}
      </section>

      <section className="panel">
        <h2>Streams</h2>
        {t.streams.length === 0 ? <p>None</p> : (
          <table><thead><tr><th>#</th><th>From</th><th>To</th><th>Rate/s</th><th>Withdrawable</th><th /></tr></thead>
            <tbody>{t.streams.map((s, i) => (
              <tr key={i}><td>{i}</td><td>{t.businesses[s.business].name}</td><td>{s.recipient}</td>
                <td>{fmt(s.ratePerSecond)}</td><td>{fmt(t.withdrawable(i))}</td>
                <td><button onClick={() => run("Withdrawn", () => t.withdrawStream(i))}>Withdraw</button>
                  <button className="ghost" onClick={() => run("Cancelled", () => t.cancelStream(i))}>Cancel</button></td></tr>))}
            </tbody></table>)}
      </section>

      <section className="panel">
        <h2>Event log</h2>
        <ul>{t.events.slice(0, 12).map((e, i) => <li key={i}><b>{e.kind}</b> {e.detail} <small>@{e.at}s</small></li>)}</ul>
      </section>
      <footer>Open source · MIT · Built with Rust + Soroban + TypeScript</footer>
    </main>
  );
}
