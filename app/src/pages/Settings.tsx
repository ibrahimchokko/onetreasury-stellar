import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../state";
import { Addr, Card, Field, OwnerOnly, Page } from "../components/ui";
import { DEFAULT_CONTRACT_ID, NETWORK, WASM_HASH, XLM_SAC } from "../config";
import { createTreasury } from "../lib/chain";
import { isAddress } from "../lib/format";

export default function Settings() {
  const { contractId, switchContract, address, signer, run, send, snap } = useApp();
  const [id, setId] = useState("");
  const nav = useNavigate();
  return (
    <Page title="Settings" sub="Network, which treasury you are looking at, and your own treasury.">
      <div className="grid wide">
        <div className="stack">
          <Card title="Treasury">
            <dl className="kv">
              <dt>Network</dt><dd>{NETWORK.name}</dd>
              <dt>Contract</dt><dd><Addr a={contractId} n={8} />{contractId === DEFAULT_CONTRACT_ID && " (public demo)"}</dd>
              <dt>Owner</dt><dd>{snap ? <Addr a={snap.owner} n={8} /> : "…"}</dd>
              <dt>Asset</dt><dd>Native XLM <Addr a={XLM_SAC} /></dd>
              <dt>Code hash</dt><dd><code className="small">{WASM_HASH.slice(0, 16)}…</code></dd>
            </dl>
            <form className="form" style={{ marginTop: 14 }} onSubmit={e => { e.preventDefault(); if (isAddress(id) && id.startsWith("C")) { switchContract(id.trim()); setId(""); nav("/"); } }}>
              <Field label="Open another treasury" hint="Paste a OneTreasury contract ID (starts with C)."><input value={id} onChange={e => setId(e.target.value)} placeholder="C…" spellCheck={false} /></Field>
              <div className="acts"><button>Open</button>{contractId !== DEFAULT_CONTRACT_ID && <button type="button" onClick={() => switchContract(null)}>Back to public demo</button>}</div>
            </form>
          </Card>
          <Card title="Keep it alive">
            <p className="mute small">Soroban data expires if it isn't touched. This extends the contract and every business record by about 30 days. Anyone can do it.</p>
            <button onClick={() => send("Extend storage", "extend_ttl")} disabled={!address}>Extend storage</button>
          </Card>
        </div>
        <Card title="Create your own treasury">
          <p className="mute">Deploys a fresh OneTreasury contract on testnet with <b>your wallet as owner</b>. Then add businesses, deposit, pay out, stream and set up approvals yourself.</p>
          <ol className="steps small">
            <li>Install <a href="https://www.freighter.app" target="_blank" rel="noreferrer">Freighter</a> and switch it to Testnet.</li>
            <li>Fund your account with free test XLM from <a href="https://lab.stellar.org/account/fund?$=network$id=testnet" target="_blank" rel="noreferrer">Friendbot</a>.</li>
            <li>Press create and approve two transactions (deploy, then set up).</li>
          </ol>
          <OwnerOnly also>
            <button className="pri" onClick={async () => {
              if (!address || !signer) return;
              const newId = await run("Create treasury", () => createTreasury(address, signer));
              if (newId) { switchContract(newId); nav("/businesses"); }
            }}>Create my treasury</button>
          </OwnerOnly>
        </Card>
      </div>
    </Page>
  );
}
