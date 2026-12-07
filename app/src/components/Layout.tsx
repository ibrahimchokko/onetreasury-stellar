import { NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { useApp } from "../state";
import { Busy } from "./ui";
import { short } from "../lib/format";

const NAV: [string, string][] = [
  ["/", "Home"], ["/businesses", "Businesses"], ["/move", "Move"], ["/payout", "Pay out"],
  ["/streams", "Streams"], ["/reserves", "Reserves"], ["/approvals", "Approvals"], ["/activity", "Activity"],
  ["/team", "Team"], ["/cash", "Cash in/out"], ["/settings", "Settings"],
];

export default function Layout() {
  const { address, role, connectWallet, disconnect, toasts, skew } = useApp();
  const [theme, setTheme] = useState(() => localStorage.getItem("ot.theme") ?? "system");
  useEffect(() => {
    if (theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ot.theme", theme);
  }, [theme]);
  const [open, setOpen] = useState(false);

  return (
    <div className="app">
      <header className="top">
        <NavLink to="/" className="brand" onClick={() => setOpen(false)}><span className="logo">OT</span> OneTreasury</NavLink>
        <div className="hdr">
          <span className="pill">Testnet</span>
          <button className="ghost icon" title="Theme" aria-label="Change theme"
            onClick={() => setTheme(t => (t === "system" ? "dark" : t === "dark" ? "light" : "system"))}>
            {theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐"}
          </button>
          {address ? (
            <button className="wallet" onClick={disconnect} title="Disconnect in this tab">
              <span className="dot" /> {short(address)} <small>{role}</small>
            </button>
          ) : <button className="pri" onClick={connectWallet}>Connect wallet</button>}
          <button className="ghost icon menu" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(o => !o)}>☰</button>
        </div>
      </header>
      <nav className={open ? "nav open" : "nav"} aria-label="Main">
        {NAV.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === "/"} onClick={() => setOpen(false)}>{label}</NavLink>
        ))}
      </nav>
      {Math.abs(skew) > 120 && (
        <div className="note bad clock" role="alert">
          Your device clock is {Math.round(Math.abs(skew) / 3600) >= 1 ? `${Math.round(Math.abs(skew) / 3600)} hours` : `${Math.round(Math.abs(skew) / 60)} minutes`} {skew > 0 ? "behind" : "ahead of"} the network. The app adjusts for it, but fixing your clock or time zone avoids surprises in your wallet.
        </div>
      )}
      <main><Outlet /></main>
      <footer>
        <span>Open source · MIT · Rust + Soroban + TypeScript</span>
        <a href="https://github.com/ibrahimchokko/onetreasury-stellar" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
      <Busy />
      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={t.bad ? "toast bad" : "toast"}>{t.text}</div>)}
      </div>
    </div>
  );
}
