import { useState } from "react";
import { useApp } from "../state";
import { Addr, Card, Field, Loading, OwnerOnly, Page } from "../components/ui";
import { membership } from "../lib/chain";
import { isAddress } from "../lib/format";

export default function Team() {
  const { snap, send, contractId, member, role, address } = useApp();
  const [who, setWho] = useState("");
  const [r, setR] = useState<"Manager" | "Accountant">("Manager");
  const [biz, setBiz] = useState(0);
  const [look, setLook] = useState("");
  const [found, setFound] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (!snap) return <Loading />;
  return (
    <Page title="Team" sub="Give people a role without giving them the keys. Roles are stored in the contract.">
      <div className="grid wide">
        <div className="stack">
          <Card title="Roles">
            <dl className="kv">
              <dt>Owner</dt><dd>Everything: add businesses, move, pay out, streams, caps, approvals, team. <Addr a={snap.owner} n={6} /></dd>
              <dt>Manager</dt><dd>One business only. Can see and share its details. Cannot move money.</dd>
              <dt>Accountant</dt><dd>Read-only across all businesses, statements and exports.</dd>
              <dt>Approver</dt><dd>Signs off large payouts (see Approvals).</dd>
            </dl>
            {address && <p className="note">You are connected as <b>{role}</b>{member ? ` for ${snap.businesses[member.business]?.name}` : ""}.</p>}
          </Card>
          <Card title="Look up an address">
            <form className="form" onSubmit={async e => {
              e.preventDefault(); setFound(null);
              if (!isAddress(look)) return setFound("Not a valid address.");
              if (look.trim() === snap.owner) return setFound("Owner of this treasury.");
              const m = await membership(contractId, look.trim()).catch(() => null);
              setFound(m ? `${m.role.tag}${m.role.tag === "Manager" ? ` of ${snap.businesses[m.business]?.name}` : ""}` : "No role in this treasury.");
            }}>
              <Field label="Address"><input value={look} onChange={e => setLook(e.target.value)} placeholder="G…" spellCheck={false} /></Field>
              <button>Check</button>
              {found && <p className="note">{found}</p>}
            </form>
          </Card>
        </div>
        <Card title="Add or change a member">
          <OwnerOnly>
            <form className="form" onSubmit={async e => {
              e.preventDefault(); setErr("");
              if (!isAddress(who)) return setErr("Enter a valid Stellar address.");
              await send("Save member", "set_member", { member: who.trim(), role: { tag: r, values: undefined }, business: biz });
            }}>
              <Field label="Address"><input value={who} onChange={e => setWho(e.target.value)} placeholder="G…" spellCheck={false} /></Field>
              <Field label="Role"><select value={r} onChange={e => setR(e.target.value as typeof r)}><option>Manager</option><option>Accountant</option></select></Field>
              {r === "Manager" && <Field label="Business"><select value={biz} onChange={e => setBiz(+e.target.value)}>{snap.businesses.map((b, i) => <option key={i} value={i}>{b.name}</option>)}</select></Field>}
              <div className="err">{err}</div>
              <div className="acts">
                <button className="pri">Save member</button>
                <button type="button" className="warn" onClick={() => isAddress(who) ? send("Remove member", "remove_member", { member: who.trim() }) : setErr("Enter the address to remove.")}>Remove</button>
              </div>
            </form>
          </OwnerOnly>
        </Card>
      </div>
    </Page>
  );
}
