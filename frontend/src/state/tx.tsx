import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { explorerTx } from "../config";
import type { Arg, TxOutcome, TxProgress } from "../lib/chain/types";
import { AI_METHODS } from "../lib/chain/types";
import { gen, short } from "../lib/format";
import { useChain } from "./chain";
import { useMode } from "./mode";
import { useWallet } from "./wallet";
import { GavelSpinner, RingSpinner, ScalesSpinner, BookSpinner } from "../components/Spinners";
import { Modal } from "../components/ui";

export interface TxSpec {
  title: string;
  method: string;
  args: Arg[];
  value?: bigint;
  /** Shown above the steps while the dialog is open. */
  intro?: ReactNode;
  /** Link shown on success. */
  successLink?: (r: TxResult) => { to: string; label: string } | undefined;
}

export interface TxResult extends TxOutcome {
  /** The contract refused a payable call and credited the value back. */
  refused?: string;
  caseId?: number;
  returnedJson?: any;
  /** The call succeeded but did not do what the user hoped (a charter that failed its drafting review). */
  warning?: string;
}

interface TxState {
  spec: TxSpec;
  progress: TxProgress;
  result?: TxResult;
  failure?: string;
  hidden: boolean;
}

interface Toast { id: number; tone: "good" | "bad"; text: string; to?: string }

interface Ctx { run(spec: TxSpec): Promise<TxResult | null>; busy: boolean }
const TxCtx = createContext<Ctx | null>(null);

const PAYABLE = new Set(["file_case", "answer_case", "appeal"]);

export function TxProvider({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  const { backend } = useMode();
  const { api, bump } = useChain();
  const [state, setState] = useState<TxState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const busyRef = useRef(false);
  const toastId = useRef(0);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastId.current;
    setToasts((x) => [...x, { ...t, id }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 9000);
  }, []);

  const run = useCallback(async (spec: TxSpec): Promise<TxResult | null> => {
    if (busyRef.current) return null;
    if (!wallet.account || !wallet.provider) {
      window.dispatchEvent(new Event("casebook:connect"));
      return null;
    }
    busyRef.current = true;
    setState({ spec, progress: { phase: "preparing" }, hidden: false });
    try {
      if (!wallet.onStudionet) {
        await wallet.switchNetwork();
        const id = await wallet.provider.request({ method: "eth_chainId" });
        if (parseInt(String(id), 16) !== 61999) throw new Error("Switch your wallet to GenLayer Studionet to continue.");
      }
      let refusedBefore = -1;
      if (PAYABLE.has(spec.method)) {
        try { refusedBefore = (await api.stats()).refused; } catch { /* verified below if possible */ }
      }
      const out = await backend.write(
        { account: wallet.account, provider: wallet.provider, method: spec.method, args: spec.args, value: spec.value, ai: AI_METHODS.has(spec.method) },
        (p) => setState((s) => (s ? { ...s, progress: { ...s.progress, ...p } } : s)),
      );
      const result: TxResult = { ...out };
      if (out.ok && PAYABLE.has(spec.method)) {
        let parsed: any = null;
        if (typeof out.returned === "string") { try { parsed = JSON.parse(out.returned); } catch { parsed = null; } }
        if (parsed) {
          result.returnedJson = parsed;
          if (parsed.ok === false) result.refused = String(parsed.error || "The court refused the call.");
          if (typeof parsed.case === "number") result.caseId = parsed.case;
        } else {
          // The return value could not be read from the receipt: decide from the books instead.
          api.invalidate();
          try {
            const after = await api.stats();
            if (refusedBefore >= 0 && after.refused > refusedBefore) result.refused = "The court refused the call. Your value was credited back to you.";
            else if (spec.method === "file_case" && wallet.account) {
              const mine = await api.casesOf(wallet.account, 0, 1);
              if (mine[0]) result.caseId = mine[0].id;
            }
          } catch { /* leave as is */ }
        }
      }
      if (out.ok && spec.method === "ratify" && typeof out.returned === "string") {
        try { const j = JSON.parse(out.returned); if (j.ratified === false) result.warning = String(j.note || "The drafting review found a contradiction."); } catch { /* shown from the charter's review note */ }
      }
      bump();
      wallet.refreshBalance();
      const failed = !result.ok || !!result.refused || !!result.warning || !result.accepted;
      setState((s) => (s ? { ...s, result, progress: { ...s.progress, phase: "done" } } : s));
      if (state?.hidden || false) toast({ tone: failed ? "bad" : "good", text: failed ? (result.refused || result.error || "The call did not go through.") : `${spec.title} — done.` });
      return result;
    } catch (err: any) {
      setState((s) => (s ? { ...s, failure: String(err?.message || err), progress: { ...s.progress, phase: "done" } } : s));
      return null;
    } finally {
      busyRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet, backend, api, bump, toast]);

  const value = useMemo(() => ({ run, busy: !!state && !state.result && !state.failure }), [run, state]);
  const running = !!state && !state.result && !state.failure;

  return (
    <TxCtx.Provider value={value}>
      {children}
      <TxDialog state={state} onClose={() => setState(null)} onHide={() => setState((s) => (s ? { ...s, hidden: true } : s))} />
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (<div key={t.id} className={`toast ${t.tone}`}>{t.text}{t.to && <> <Link to={t.to}>View</Link></>}</div>))}
      </div>
      {running && state?.hidden && (
        <button className="tx-pill" onClick={() => setState((s) => (s ? { ...s, hidden: false } : s))}>
          <RingSpinner size={15} /> {state.spec.title} — in progress
        </button>
      )}
    </TxCtx.Provider>
  );
}

export function useTx(): Ctx {
  const v = useContext(TxCtx);
  if (!v) throw new Error("useTx outside TxProvider");
  return v;
}

const STEPS: { id: TxProgress["phase"]; label: string }[] = [
  { id: "preparing", label: "Preparing the transaction" },
  { id: "wallet", label: "Confirm in your wallet" },
  { id: "submitted", label: "Submitted to Studionet" },
  { id: "consensus", label: "Validators deliberating" },
  { id: "done", label: "Decided" },
];
const NOTE: Record<string, string> = {
  pending: "waiting in the queue", proposing: "a leader is proposing", committing: "validators are committing votes", revealing: "validators are revealing votes",
  "leader-revealing": "the leader is revealing", "appeal-committing": "an appeal round is voting", "appeal-revealing": "an appeal round is revealing",
};

function TxDialog({ state, onClose, onHide }: { state: TxState | null; onClose(): void; onHide(): void }) {
  if (!state || state.hidden) return null;
  const { spec, progress, result, failure } = state;
  const finished = !!result || !!failure;
  const idx = STEPS.findIndex((s) => s.id === progress.phase);
  const ai = AI_METHODS.has(spec.method);
  const bad = !!failure || (!!result && (!result.ok || !!result.refused || !!result.warning || !result.accepted));
  const link = result && !bad ? spec.successLink?.(result) : undefined;

  const art = finished
    ? (bad ? <span className="tx-end bad" aria-hidden="true">✕</span> : <span className="tx-end good" aria-hidden="true"><svg width="38" height="38" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>)
    : progress.phase === "consensus" || progress.phase === "submitted"
      ? (spec.method === "ratify" ? <ScalesSpinner size={86} /> : ai ? <GavelSpinner size={92} /> : <BookSpinner size={60} />)
      : <ScalesSpinner size={78} />;

  return (
    <Modal open onClose={onClose} title={spec.title} locked={!finished && progress.phase !== "consensus" && progress.phase !== "submitted"}>
      <div className="tx">
        <div className="tx-art">{art}</div>
        <div className="tx-main">
          {spec.intro && <div className="small muted tx-intro">{spec.intro}</div>}
          <ol className="tx-steps">
            {STEPS.map((s, i) => {
              const done = finished ? !bad || i < idx : i < idx;
              const cur = !finished && i === idx;
              return (
                <li key={s.id} className={`${done ? "done" : ""} ${cur ? "cur" : ""}`}>
                  <span className="dot">{done ? "✓" : cur ? <RingSpinner size={14} /> : i + 1}</span>
                  <span>
                    {s.label}
                    {cur && s.id === "consensus" && <em> — {NOTE[progress.note ?? ""] ?? progress.note ?? "pending"}{progress.elapsed ? ` · ${progress.elapsed}s` : ""}</em>}
                    {cur && s.id === "wallet" && <em> — a request is waiting in your wallet</em>}
                  </span>
                </li>
              );
            })}
          </ol>
          {progress.hash && (
            <p className="small tx-hash">
              Transaction <a className="mono" href={explorerTx(progress.hash)} target="_blank" rel="noreferrer noopener">{short(progress.hash, 10, 8)}</a>
            </p>
          )}
          {ai && !finished && <p className="small muted">The validators' models are reading the case now. This usually takes between one and several minutes on Studionet; you can hide this window and keep browsing.</p>}
          {failure && <div className="notice bad" role="alert"><b>Not sent</b><p className="small u" dir="auto">{failure}</p></div>}
          {result && !result.accepted && <div className="notice warn" role="alert"><b>No consensus</b><p className="small">{result.error}</p></div>}
          {result && result.accepted && !result.ok && <div className="notice bad" role="alert"><b>The contract refused the call</b><p className="small u" dir="auto">{result.error}</p></div>}
          {result?.refused && (
            <div className="notice warn" role="alert">
              <b>The court refused your submission</b>
              <p className="small u" dir="auto">{result.refused}</p>
              <p className="small">Your attached value was not lost: it was credited to you. Collect it with <b>Withdraw</b> on the <Link to="/account" onClick={onClose}>My cases</Link> page{spec.value ? ` (${gen(spec.value)})` : ""}.</p>
            </div>
          )}
          {result?.warning && <div className="notice warn" role="alert"><b>The charter was not ratified</b><p className="small u" dir="auto">{result.warning}</p><p className="small">It is still a draft. Amend one of the clashing articles and ratify again.</p></div>}
          {result && !bad && <div className="notice good"><b>Done.</b> The transaction was accepted by the validators.{link && <> <Link to={link.to} onClick={onClose}>{link.label} →</Link></>}</div>}
          <div className="row tx-foot">
            {finished ? <button className="btn" onClick={onClose}>{bad ? "Close" : "Continue"}</button>
              : (progress.phase === "consensus" || progress.phase === "submitted") ? <button className="btn secondary" onClick={onHide}>Hide and keep browsing</button> : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
