import { useEffect, useRef, useState } from "react";
import { CHAIN, explorerAddress } from "../config";
import { gen, short } from "../lib/format";
import { useWallet } from "../state/wallet";
import { CopyButton, Modal } from "./ui";
import { RingSpinner } from "./Spinners";
import { useMode } from "../state/mode";

export function WalletButton() {
  const w = useWallet();
  const { mode } = useMode();
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const open = () => setPicker(true);
    window.addEventListener("casebook:connect", open);
    return () => window.removeEventListener("casebook:connect", open);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [menu]);
  useEffect(() => { if (w.status === "connected") setPicker(false); }, [w.status]);

  if (w.status !== "connected") {
    return (
      <>
        <button className="btn sm" onClick={() => setPicker(true)} disabled={w.status === "connecting"} data-testid="connect">
          {w.status === "connecting" ? <><RingSpinner /> Connecting…</> : <>Connect wallet</>}
        </button>
        <Modal open={picker} onClose={() => setPicker(false)} title="Connect a wallet">
          <p className="small muted">Casebook talks to wallets through the open <b>EIP-6963</b> standard: every wallet installed in your browser announces itself below. Nothing is shared until you approve.</p>
          {w.providers.length === 0 ? (
            <div className="notice warn">
              <b>No browser wallet detected</b>
              <p className="small">Install an EVM wallet extension such as MetaMask, Rabby or Coinbase Wallet, reload this page, and it will appear here. Reading the court needs no wallet.</p>
            </div>
          ) : (
            <ul className="wallet-list">
              {w.providers.map((p) => (
                <li key={p.info.uuid}>
                  <button className="wallet-opt" onClick={() => w.connect(p)} data-testid={`wallet-${p.info.rdns}`}>
                    <img src={p.info.icon} alt="" width={34} height={34} />
                    <span><b>{p.info.name}</b><small className="mono">{p.info.rdns}</small></span>
                    <span className="go">Connect →</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {w.error && <div className="notice bad" role="alert"><p className="small">{w.error}</p></div>}
          {mode === "sandbox" && <p className="small muted">You are in the <b>sandbox</b>: this is a simulated wallet, not a real one.</p>}
        </Modal>
      </>
    );
  }

  return (
    <div className="wallet-menu" ref={ref}>
      <button className="btn sm secondary wallet-btn" onClick={() => setMenu((m) => !m)} aria-expanded={menu} data-testid="wallet-button">
        {w.active && <img src={w.active.info.icon} alt="" width={18} height={18} />}
        <span className={`dot ${w.onStudionet ? "ok" : "warn"}`} />
        <span className="mono">{short(w.account!, 6, 4)}</span>
        <svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
      </button>
      {menu && (
        <div className="menu-pop" role="menu">
          <div className="menu-head">
            <small>{w.active?.info.name}</small>
            <div className="row"><span className="mono small">{short(w.account!, 10, 8)}</span><CopyButton text={w.account!} label="Copy address" /></div>
            <div className="small muted">Balance: <b>{w.balance !== undefined ? gen(w.balance, 4) : "…"}</b></div>
            <div className={`small net ${w.onStudionet ? "ok" : "warn"}`}>{w.onStudionet ? `● ${CHAIN.name}` : `● Wrong network (chain ${w.chainId ?? "?"})`}</div>
          </div>
          {!w.onStudionet && <button className="menu-item" onClick={() => { w.switchNetwork(); setMenu(false); }}>Switch to {CHAIN.name}</button>}
          <a className="menu-item" href="#/account" onClick={() => setMenu(false)}>My cases &amp; withdrawals</a>
          <a className="menu-item" href={explorerAddress(w.account!)} target="_blank" rel="noreferrer noopener">View on explorer ↗</a>
          <button className="menu-item" onClick={() => { setMenu(false); setPicker(true); w.disconnect(); }} data-testid="switch-wallet">Switch wallet</button>
          <button className="menu-item danger" onClick={() => { setMenu(false); w.disconnect(); }} data-testid="disconnect">Disconnect</button>
        </div>
      )}
    </div>
  );
}

/** Shown under the header whenever a connected wallet is not on Studionet. */
export function NetworkBanner() {
  const w = useWallet();
  if (w.status !== "connected" || w.onStudionet) return null;
  return (
    <div className="net-banner" role="alert" data-testid="network-banner">
      <div className="wrap row">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l10 18H2L12 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M12 10v5M12 18v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <div className="grow">
          <b>Wrong network.</b> Your wallet is on chain <span className="mono">{w.chainId ?? "unknown"}</span>, but Casebook lives on <b>{CHAIN.name}</b> (chain <span className="mono">{CHAIN.id}</span>). Reading still works; to file, answer or appeal, switch networks.
        </div>
        <button className="btn sm" onClick={() => w.switchNetwork()} disabled={w.switching} data-testid="switch-network">
          {w.switching ? <><RingSpinner /> Switching…</> : <>Switch to {CHAIN.name}</>}
        </button>
      </div>
      {w.error && <div className="wrap small" style={{ paddingTop: 6 }}>{w.error}</div>}
    </div>
  );
}
