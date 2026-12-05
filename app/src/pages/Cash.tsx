import { useState } from "react";
import { useApp } from "../state";
import { Card, OwnerOnly, Page } from "../components/ui";
import { authenticate, startInteractive, status, type Direction } from "../lib/sep24";
import { ANCHOR } from "../config";
import { friendlyError } from "../lib/errors";

export default function Cash() {
  const { address, signer, toast } = useApp();
  const [step, setStep] = useState<string>("");
  const [tx, setTx] = useState<{ id: string; token: string; dir: Direction } | null>(null);
  const [st, setSt] = useState<string>("");

  const start = async (dir: Direction) => {
    if (!address || !signer) return;
    try {
      setStep("Signing in to the anchor (approve the challenge in Freighter)…");
      const token = await authenticate(address, signer);
      setStep("Opening the anchor's form…");
      const { url, id } = await startInteractive(dir, address, token);
      const w = window.open(url, "anchor", "width=480,height=720");
      if (!w) toast("Allow pop-ups for this site to open the anchor's form.", true);
      setTx({ id, token, dir }); setStep(""); setSt("incomplete");
    } catch (e) { setStep(""); toast(friendlyError(e), true); }
  };
  const check = async () => {
    if (!tx) return;
    try { const t = await status(tx.id, tx.token); setSt(t.status); } catch (e) { toast(friendlyError(e), true); }
  };

  return (
    <Page title="Cash in / cash out" sub={<>Move money between a bank and your Stellar wallet through a regulated anchor (SEP-24). Testnet uses Stellar's demo anchor, <b>{ANCHOR.home}</b>, so no real money moves.</>}>
      <div className="grid wide">
        <Card title="How it works">
          <ol className="steps">
            <li><b>Cash in:</b> the anchor takes local currency (in production, Naira by bank transfer) and sends XLM to your wallet.</li>
            <li><b>Deposit</b> that XLM into a business from its page.</li>
            <li><b>Cash out:</b> pay out to your own wallet, then withdraw through the anchor to your bank.</li>
          </ol>
          <p className="mute small">The anchor shows its own form in a pop-up. Your wallet proves it's you by signing a challenge (SEP-10); nothing is paid by that signature.</p>
        </Card>
        <Card title="Start">
          <OwnerOnly also>
            <div className="acts">
              <button className="pri" onClick={() => start("deposit")} disabled={!!step}>Cash in (deposit)</button>
              <button onClick={() => start("withdraw")} disabled={!!step}>Cash out (withdraw)</button>
            </div>
            {step && <p className="note">{step}</p>}
            {tx && (
              <div className="note" style={{ marginTop: 12 }}>
                {tx.dir === "deposit" ? "Deposit" : "Withdrawal"} <code>{tx.id.slice(0, 8)}</code> status: <b>{st.replace(/_/g, " ")}</b>
                <div className="acts" style={{ marginTop: 8 }}><button onClick={check}>Check status</button></div>
              </div>
            )}
          </OwnerOnly>
        </Card>
      </div>
    </Page>
  );
}
