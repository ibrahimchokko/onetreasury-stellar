import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getContractId, setContractId as persistId } from "./config";
import { loadSnapshot, membership, invoke, clockSkew, type Snapshot, type Membership } from "./lib/chain";
import { fetchActivity, type Activity } from "./lib/events";
import { connect, currentAddress, freighterSigner, type Signer } from "./lib/wallet";
import { friendlyError } from "./lib/errors";

export type RoleName = "Owner" | "Approver" | "Manager" | "Accountant" | "Visitor" | "Not connected";

interface Toast { id: number; text: string; bad?: boolean }

interface State {
  contractId: string;
  switchContract: (id: string | null) => void;
  snap: Snapshot | null;
  loading: boolean;
  loadError: string | null;
  refresh: () => Promise<void>;
  activity: Activity[] | null;
  activityError: string | null;
  refreshActivity: () => Promise<void>;
  address: string | null;
  connectWallet: () => Promise<void>;
  disconnect: () => void;
  member: Membership | null;
  role: RoleName;
  isOwner: boolean;
  signer: Signer | null;
  busy: string | null;
  /** Sign and send a contract call, then refresh. Returns the call's value or undefined on failure. */
  send: <T = unknown>(label: string, method: string, args?: Record<string, unknown>) => Promise<T | undefined>;
  run: <T>(label: string, fn: () => Promise<T>) => Promise<T | undefined>;
  toast: (text: string, bad?: boolean) => void;
  toasts: Toast[];
  /** Seconds the network clock is ahead of this device. */
  skew: number;
}

const Ctx = createContext<State | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useApp outside provider");
  return c;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [contractId, setId] = useState(getContractId);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activity, setActivity] = useState<Activity[] | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [member, setMember] = useState<Membership | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const [skew, setSkew] = useState(0);
  useEffect(() => { clockSkew().then(setSkew); }, []);

  const toast = useCallback((text: string, bad = false) => {
    const id = ++seq.current;
    setToasts(t => [...t, { id, text, bad }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), bad ? 7000 : 4000);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setSnap(await loadSnapshot(contractId)); setLoadError(null); }
    catch (e) { setLoadError(friendlyError(e)); }
    finally { setLoading(false); }
  }, [contractId]);

  const refreshActivity = useCallback(async () => {
    try { setActivity(await fetchActivity(contractId)); setActivityError(null); }
    catch (e) { setActivityError(friendlyError(e)); }
  }, [contractId]);

  useEffect(() => { setSnap(null); setActivity(null); refresh(); refreshActivity(); }, [refresh, refreshActivity]);
  useEffect(() => { currentAddress().then(setAddress); }, []);
  useEffect(() => {
    if (!address) { setMember(null); return; }
    membership(contractId, address).then(setMember).catch(() => setMember(null));
  }, [address, contractId]);

  const signer = useMemo(() => (address ? freighterSigner(address) : null), [address]);
  const isOwner = !!address && snap?.owner === address;
  const role: RoleName = !address ? "Not connected"
    : isOwner ? "Owner"
    : snap?.multisig?.approvers.includes(address) ? "Approver"
    : member ? (member.role.tag as RoleName) : "Visitor";

  const run = useCallback(async <T,>(label: string, fn: () => Promise<T>) => {
    setBusy(label);
    try {
      const v = await fn();
      toast(`${label}: done`);
      await Promise.all([refresh(), refreshActivity()]);
      return v;
    } catch (e) {
      toast(friendlyError(e), true);
      return undefined;
    } finally { setBusy(null); }
  }, [refresh, refreshActivity, toast]);

  const send = useCallback(async <T,>(label: string, method: string, args: Record<string, unknown> = {}) => {
    if (!address || !signer) { toast("Connect your Freighter wallet first.", true); return undefined; }
    return run(label, () => invoke<T>(contractId, address, signer, method as any, args));
  }, [address, signer, contractId, run, toast]);

  const value: State = {
    contractId,
    switchContract: id => { persistId(id); setId(id ?? getContractId()); },
    snap, loading, loadError, refresh, activity, activityError, refreshActivity,
    address,
    connectWallet: async () => {
      try { setAddress(await connect()); toast("Wallet connected"); } catch (e) { toast(friendlyError(e), true); }
    },
    disconnect: () => { setAddress(null); toast("Wallet disconnected in this tab"); },
    member, role, isOwner, signer, busy, send, run, toast, toasts, skew,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
