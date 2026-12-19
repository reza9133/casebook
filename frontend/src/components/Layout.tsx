import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { CONTRACT_ADDRESS, LINKS } from "../config";
import { Logo } from "./Logo";
import { NetworkBanner, WalletButton } from "./WalletButton";
import { SandboxBar, SandboxWalletSheet } from "./Sandbox";
import { Address } from "./ui";
import { useMode } from "../state/mode";

const NAV = [
  { to: "/charters", label: "Charters" },
  { to: "/docket", label: "Docket" },
  { to: "/case-law", label: "Case law" },
  { to: "/account", label: "My cases" },
  { to: "/ledger", label: "Ledger" },
  { to: "/docs", label: "Docs" },
  { to: "/demo", label: "Demo" },
];

export function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const { mode } = useMode();
  useEffect(() => { setOpen(false); if (!loc.hash) window.scrollTo(0, 0); }, [loc.pathname, loc.hash]);
  // in-page anchors such as #article-2 or #sandbox (the router owns the URL hash, so scroll manually)
  useEffect(() => {
    const id = loc.hash.replace(/^#/, "");
    if (!id) return;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [loc.pathname, loc.hash]);
  return (
    <>
      <SandboxBar />
      <header className="site-header">
        <div className="wrap row head-row">
          <Logo />
          <nav className={`nav ${open ? "open" : ""}`} aria-label="Main">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} className={({ isActive }) => (isActive ? "on" : "")}>{n.label}</NavLink>)}
          </nav>
          <div className="head-actions">
            {mode === "live" && <Link className="btn sm ghost hide-sm" to="/demo#sandbox">Try sandbox</Link>}
            <WalletButton />
            <button className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}><i /><i /><i /></button>
          </div>
        </div>
        <div className="rule-double" />
      </header>
      <NetworkBanner />
      <main><Outlet /></main>
      <Footer />
      <SandboxWalletSheet />
    </>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="rule-double" />
      <div className="wrap foot-grid">
        <div>
          <Logo compact />
          <p className="small muted" style={{ marginTop: 14, maxWidth: 320 }}>
            A court that remembers what it has decided. Rulings are made by GenLayer validators and bound, by code, to their own precedent.
          </p>
          <a className="built-on" href={LINKS.genlayer} target="_blank" rel="noreferrer noopener" aria-label="Built on GenLayer">
            <span>Built on</span>
            <img src="./brand/genlayer-logo-black.svg" alt="GenLayer" height={22} />
          </a>
        </div>
        <div>
          <h5>The court</h5>
          <Link to="/charters">Charters</Link><Link to="/docket">Docket</Link><Link to="/case-law">Case law</Link><Link to="/file">File a case</Link><Link to="/ledger">The books</Link>
        </div>
        <div>
          <h5>Learn</h5>
          <Link to="/docs">Documentation</Link><Link to="/docs/lifecycle">Lifecycle</Link><Link to="/docs/contract-reference">Contract reference</Link><Link to="/demo">Video demo</Link><Link to="/demo#sandbox">Sandbox</Link>
        </div>
        <div>
          <h5>Project</h5>
          <a href={LINKS.github} target="_blank" rel="noreferrer noopener">GitHub · reza9133/casebook</a>
          <a href={LINKS.twitter} target="_blank" rel="noreferrer noopener">X · @amirhp771</a>
          <a href={LINKS.explorerContract} target="_blank" rel="noreferrer noopener">Contract on the explorer ↗</a>
          <div className="small muted" style={{ marginTop: 10 }}>Contract</div>
          <Address value={CONTRACT_ADDRESS} />
        </div>
      </div>
      <div className="wrap foot-base small muted">
        <span>© Casebook. Studionet is a test network: stakes here have no monetary value.</span>
        <span>No admin keys · no upgrade path</span>
      </div>
    </footer>
  );
}
