import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useApp } from "../state";
import { Addr, BizIcon, Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import { toStroops, xlm } from "../lib/format";
import { netWorth } from "../lib/chain";
import { DEFINDEX_XLM_VAULT, loadVault, sweepable, type VaultInfo } from "../lib/vault";

export default function Reserves() {
  const { snap, send, isOwner, address } = useApp();
  const [info, setInfo] = useState<VaultInfo | null>(null);
  const [infoErr, setInfoErr] = useState("");
  const [biz, setBiz] = useState(0);
  const [keep, setKeep] = useState("");
  const [amt, setAmt] = useState("");
  const [vaultId, setVaultId] = useState(DEFINDEX_XLM_VAULT);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!snap?.vault) { setInfo(null); return; }
    loadVault(snap.vault).then(v => { setInfo(v); setInfoErr(""); }).catch(e => setInfoErr((e as Error).message));
  }, [snap?.vault, snap?.loadedAt]);

  if (!snap) return <Loading />;
  if (!snap.reservesSupported) return (
    <Page title="Reserves & yield">
      <p className="note">This treasury runs older contract code without reserves. <Link to="/settings">Create a new treasury</Link> to use them, or switch back to the demo treasury.</p>
    </Page>
  );

  const invested = snap.reserves.reduce((t, r) => t + r.value, 0n);
  const r = snap.reserves[biz];
  const b = snap.businesses[biz];
  const guard = (fn: () => Promise<unknown>) => async (e?: React.FormEvent) => { e?.preventDefault(); setErr(""); try { await fn(); } catch (x) { setErr((x as Error).message); } };

  return (
    <Page title="Reserves & yield"
      sub={<>Keep enough cash liquid in each business and put the rest to work in a <a href="https://defindex.io" target="_blank" rel="noreferrer">DeFindex</a> vault. Payouts pull money back from the vault automatically when cash runs short.</>}>
      <div className="stats">
        <div className="stat in"><span>Cash on hand</span><b>{xlm(snap.total)}</b></div>
        <div className="stat yel"><span>Invested</span><b>{xlm(invested)}</b></div>
        <div className="stat pri"><span>Net worth</span><b>{xlm(netWorth(snap))}</b></div>
      </div>

      <div className="grid wide">
        <div className="stack">
          <Card title="By business">
            <ul className="tx">
              {snap.businesses.map((x, i) => {
                const rr = snap.reserves[i];
                const extra = sweepable(x.balance, rr.keepLiquid);
                return (
                  <li key={i} className="resrow">
                    <BizIcon i={i} name={x.name} size={36} />
                    <b><Link to={`/businesses/${i}`}>{x.name}</Link></b>
                    <span className="amt">{xlm(x.balance + rr.value)}</span>
                    <span className="meta">
                      Cash {xlm(x.balance)} · invested {xlm(rr.value)} · {rr.keepLiquid === null ? "no policy" : `keeps ${xlm(rr.keepLiquid, 0)} liquid`}
                    </span>
                    <span className="when">
                      {snap.vault && extra > 0n && address
                        ? <button className="small" onClick={() => send("Sweep", "sweep", { business: i })} title="Anyone can sweep; it only follows the owner's policy">Sweep {xlm(extra, 0)}</button>
                        : <button className="ghost small" onClick={() => setBiz(i)}>Manage</button>}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mute small">A sweep invests only the cash above a business's keep-liquid amount. Anyone (for example a keeper bot) can trigger it, but the contract will only send money to the vault the owner connected.</p>
          </Card>

          <Card title="Vault">
            {!snap.vault ? <p className="note">No vault connected yet.</p> : (
              <>
                <div className="kv"><span>Contract</span><Addr a={snap.vault} n={6} /></div>
                {info && <>
                  <div className="kv"><span>Name</span><b>{info.name} ({info.symbol})</b></div>
                  {info.strategies.map(s => <div className="kv" key={s.address}><span>Strategy</span><b>{s.name}{s.paused && " (paused)"} · {xlm(s.amount, 0)}</b></div>)}
                  <div className="kv"><span>Vault funds</span><b>{xlm(info.total, 0)} · {xlm(info.invested, 0)} invested, {xlm(info.idle, 0)} idle</b></div>
                  <div className="kv"><span>1 share is worth</span><b>{xlm(info.sharePrice, 4)}</b></div>
                  {info.invested === 0n && <p className="note small">On testnet this vault currently keeps its funds idle, so the yield shown here stays near zero. On mainnet, DeFindex vaults route deposits into strategies such as Blend lending, and the same contract calls apply.</p>}
                </>}
                {infoErr && <p className="note bad">{infoErr}</p>}
              </>
            )}
          </Card>
        </div>

        <div className="stack">
          <Card title="Manage a business">
            <OwnerOnly>
              <div className="form">
                <Field label="Business">
                  <select value={biz} onChange={e => setBiz(+e.target.value)}>{snap.businesses.map((x, i) => <option key={i} value={i}>{x.name}</option>)}</select>
                </Field>
                <p className="mute small">Cash {xlm(b?.balance ?? 0n)} · invested {xlm(r?.value ?? 0n)} ({String(r?.shares ?? 0n)} shares)</p>
              </div>
              <form className="form" onSubmit={guard(async () => {
                const k = keep.trim() === "" ? null : keep.trim() === "0" ? 0n : toStroops(keep);
                await send("Save keep-liquid amount", "set_reserve", { business: biz, keep_liquid: k ?? undefined }); setKeep("");
              })}>
                <Field label="Keep liquid (XLM)" hint={`Now: ${r?.keepLiquid === null || !r ? "no policy" : xlm(r.keepLiquid)}. Leave empty to turn sweeping off.`}>
                  <input inputMode="decimal" value={keep} onChange={e => setKeep(e.target.value)} placeholder="20" />
                </Field>
                <button>Save policy</button>
              </form>
              {snap.vault && (
                <form className="form two" onSubmit={e => e.preventDefault()}>
                  <Field label="Amount (XLM)"><input inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} placeholder="10" /></Field>
                  <div />
                  <button className="pri" onClick={guard(async () => {
                    const v = toStroops(amt); if (v > (b?.balance ?? 0n)) throw new Error(`${b.name} only has ${xlm(b.balance)} in cash.`);
                    await send("Invest", "invest", { business: biz, amount: v }); setAmt("");
                  })}>Invest</button>
                  <button disabled={!r || r.shares === 0n} onClick={guard(() => send("Withdraw from vault", "divest", { business: biz, shares: 0n }))}>Withdraw all</button>
                </form>
              )}
              <div className="err">{err}</div>
            </OwnerOnly>
          </Card>

          <Card title="Vault connection">
            <OwnerOnly>
              <form className="form" onSubmit={guard(() => send("Connect vault", "set_vault", { vault: vaultId.trim() }))}>
                <Field label="DeFindex vault contract" hint="The contract checks that the vault holds the same asset as this treasury.">
                  <input value={vaultId} onChange={e => setVaultId(e.target.value)} spellCheck={false} />
                </Field>
                <div className="acts">
                  <button className="pri">{snap.vault ? "Switch vault" : "Connect vault"}</button>
                  {snap.vault && <button type="button" disabled={invested > 0n} onClick={guard(() => send("Disconnect vault", "clear_vault"))}>Disconnect</button>}
                </div>
              </form>
            </OwnerOnly>
            {!isOwner && snap.vault && <p className="mute small">Connected by the owner. Only the owner can change it.</p>}
          </Card>
        </div>
      </div>
    </Page>
  );
}
