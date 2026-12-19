import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PERSONAS, onSheet, type SheetAnswer, type SheetRequest } from "../lib/chain/sandbox";
import { gen } from "../lib/format";
import { useChain } from "../state/chain";
import { useMode } from "../state/mode";
import { useWallet } from "../state/wallet";
import { CHAIN } from "../config";

/** Banner that makes it impossible to mistake the sandbox for the real network. */
export function SandboxBar() {
  const { mode, sandbox, leaveSandbox, resetSandbox } = useMode();
  const { bump } = useChain();
  const w = useWallet();
  if (mode !== "sandbox" || !sandbox) return null;
  const jump = (s: number, label: string) => (
    <button className="sbx-btn" onClick={() => { sandbox.court.advance(s); bump(); }} title={`Move the sandbox clock forward ${label}`}>⏩ +{label}</button>
  );
  return (
    <div className="sandbox-bar" data-testid="sandbox-bar">
      <div className="wrap row">
        <b>SANDBOX</b>
        <span className="grow">A simulated court in your browser. Nothing here is on-chain and no real GEN moves. The bench is a keyword stand-in for the validators.</span>
        <span className="sbx-group">
          {w.status === "connected" && (
            <label className="sbx-persona">Acting as
              <select
                value={PERSONAS.findIndex((p) => p.address === w.account?.toLowerCase())}
                onChange={(e) => { sandbox.wallet.setPersona(Number(e.target.value)); }}
                data-testid="persona"
              >
                {PERSONAS.map((p, i) => <option key={p.address} value={i}>{p.name} — {p.role}</option>)}
              </select>
            </label>
          )}
          {jump(3600, "1h")}{jump(86400, "1d")}{jump(3 * 86400, "3d")}
          <button className="sbx-btn" onClick={resetSandbox}>↺ Reset</button>
          <button className="sbx-btn solid" onClick={leaveSandbox}>Exit sandbox</button>
        </span>
      </div>
    </div>
  );
}

/** The sandbox wallet's approval sheet: what a real wallet's popup would show. */
export function SandboxWalletSheet() {
  const { mode } = useMode();
  const [req, setReq] = useState<{ r: SheetRequest; resolve: (a: SheetAnswer) => void } | null>(null);
  const [persona, setPersona] = useState(0);
  useEffect(() => {
    if (mode !== "sandbox") return;
    return onSheet((r, resolve) => { if (r) { setReq({ r, resolve }); if (r.kind === "connect") setPersona(r.persona); } });
  }, [mode]);
  if (!req) return null;
  const done = (ok: boolean) => { req.resolve({ ok, persona }); setReq(null); };
  const r = req.r;
  return createPortal(
    <div className="wsheet" role="dialog" aria-label="Sandbox wallet request" data-testid="wallet-sheet">
      <div className="wsheet-head"><span className="wdot" /> <b>Sandbox Wallet</b><em>simulated</em></div>
      {r.kind === "connect" && (
        <>
          <h4>Connect to Casebook?</h4>
          <p className="small">This site wants to see your account address. Choose the account to share.</p>
          {PERSONAS.map((p, i) => (
            <label key={p.address} className={`wacct ${persona === i ? "on" : ""}`}>
              <input type="radio" name="persona" checked={persona === i} onChange={() => setPersona(i)} />
              <span><b>{p.name}</b> <small>{p.role}</small><br /><small className="mono">{p.address.slice(0, 10)}…{p.address.slice(-6)}</small></span>
            </label>
          ))}
        </>
      )}
      {r.kind === "network" && (
        <>
          <h4>Add {CHAIN.name}?</h4>
          <p className="small">Casebook asks to add a network and switch to it.</p>
          <dl className="wdl"><dt>Network name</dt><dd>{CHAIN.name}</dd><dt>Chain ID</dt><dd className="mono">{CHAIN.id}</dd><dt>Currency</dt><dd>{CHAIN.symbol}</dd><dt>RPC URL</dt><dd className="mono">{CHAIN.rpcUrl}</dd></dl>
        </>
      )}
      {r.kind === "tx" && (
        <>
          <h4>Confirm transaction</h4>
          <dl className="wdl"><dt>Contract call</dt><dd className="mono">{r.summary}</dd><dt>Value</dt><dd><b>{gen(r.value)}</b></dd><dt>Network fee</dt><dd>{r.fee}</dd></dl>
        </>
      )}
      <div className="row wsheet-foot">
        <button className="btn secondary sm grow" onClick={() => done(false)} data-testid="wallet-reject">Reject</button>
        <button className="btn sm grow" onClick={() => done(true)} data-testid="wallet-confirm">{r.kind === "connect" ? "Connect" : r.kind === "network" ? "Approve & switch" : "Confirm"}</button>
      </div>
    </div>,
    document.body,
  );
}
