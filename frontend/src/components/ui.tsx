import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { explorerAddress } from "../config";
import { fmtDuration, gen, sameAddr, short } from "../lib/format";
import type { CaseState, CharterState, ExhibitFlag, PrecedentState, Treatment, Verdict } from "../lib/types";
import { isZero } from "../lib/types";
import { useClock } from "../state/chain";
import { useWallet } from "../state/wallet";
import { BookSpinner } from "./Spinners";

export function Ornament({ label }: { label?: string }) {
  return (
    <div className="ornament" aria-hidden="true">
      <span />
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 3l2.4 6.2L21 12l-6.6 2.8L12 21l-2.4-6.2L3 12l6.6-2.8L12 3z" stroke="currentColor" strokeWidth="1.3" /></svg>
      {label && <em>{label}</em>}
      <span />
    </div>
  );
}

const CASE_TONE: Record<CaseState, string> = { OPEN: "info", ANSWERED: "warn", RULED: "warn", APPEALED: "bad", FINAL: "good", VOID: "mute" };
const CASE_LABEL: Record<CaseState, string> = { OPEN: "Open for answer", ANSWERED: "Awaiting bench", RULED: "Ruled · appealable", APPEALED: "On appeal", FINAL: "Final", VOID: "Void" };
export function CaseBadge({ state }: { state: CaseState }) {
  return <span className={`badge ${CASE_TONE[state]}`}><i />{CASE_LABEL[state]}</span>;
}
export function CharterBadge({ state }: { state: CharterState }) {
  return <span className={`badge ${state === "IN_FORCE" ? "good" : "mute"}`}><i />{state === "IN_FORCE" ? "In force" : "Draft"}</span>;
}
export function PrecedentBadge({ state, by }: { state: PrecedentState; by?: number }) {
  if (state === "NONE") return null;
  return state === "BINDING"
    ? <span className="badge good"><i />Binding precedent</span>
    : <span className="badge bad"><i />Overruled{by !== undefined && by >= 0 ? <> by <Link to={`/cases/${by}`}>No. {by}</Link></> : null}</span>;
}
const TREAT_TONE: Record<Treatment, string> = { FOLLOWED: "good", DISTINGUISHED: "warn", NOT_APPLICABLE: "mute", OVERRULED: "bad" };
export function TreatmentBadge({ t }: { t: Treatment }) {
  return <span className={`badge ${TREAT_TONE[t]}`}><i />{t.replace("_", " ").toLowerCase()}</span>;
}
const FLAG_TEXT: Record<ExhibitFlag, string> = { NONE: "no exhibit", READ: "exhibit read", UNREADABLE: "exhibit unreadable", REJECTED: "exhibit rejected" };
export function FlagBadge({ f }: { f: ExhibitFlag }) {
  return <span className={`badge ${f === "READ" ? "good" : f === "NONE" ? "mute" : "bad"}`}><i />{FLAG_TEXT[f] ?? f}</span>;
}

/** A rubber stamp that slams onto the page. */
export function VerdictStamp({ verdict, size = "md", animate = true }: { verdict: Verdict; size?: "sm" | "md" | "lg"; animate?: boolean }) {
  if (verdict === "NONE") return <span className="stamp none">Not yet heard</span>;
  const tone = verdict === "UPHELD" ? "good" : verdict === "DENIED" ? "bad" : "warn";
  return (
    <span className={`stamp ${tone} ${size} ${animate ? "slam" : ""}`} role="img" aria-label={`Verdict: ${verdict.toLowerCase()}`}>
      <span className="stamp-in">{verdict}</span>
    </span>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button" className="icon-btn" title={label} aria-label={label}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1400); }).catch(() => undefined);
      }}
    >
      {done
        ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7" stroke="#2f6b4f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        : <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" strokeWidth="1.8" /></svg>}
    </button>
  );
}

export function Address({ value, full = false, link = true, label }: { value: string; full?: boolean; link?: boolean; label?: string }) {
  const { account } = useWallet();
  if (isZero(value)) return <span className="muted">—</span>;
  const you = sameAddr(account, value);
  return (
    <span className="addr">
      {label && <span className="addr-label">{label}</span>}
      <span className="mono addr-val" title={value}>{full ? value : short(value)}</span>
      {you && <span className="you">you</span>}
      <CopyButton text={value} label="Copy address" />
      {link && (
        <a className="icon-btn" href={explorerAddress(value)} target="_blank" rel="noreferrer noopener" title="Open in explorer" aria-label="Open in explorer">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </a>
      )}
    </span>
  );
}

export function Amount({ wei, strong = false }: { wei: string | bigint; strong?: boolean }) {
  const v = typeof wei === "bigint" ? wei : BigInt(wei || "0");
  return <span className={`amount ${strong ? "strong" : ""}`} title={`${v.toString()} wei`}>{gen(v)}</span>;
}

/** "closes in 3h 12m" / "closed 2h ago" against the court's own clock. */
export function Countdown({ to, openLabel = "closes in", doneLabel = "closed" }: { to: number; openLabel?: string; doneLabel?: string }) {
  const now = useClock();
  if (!to) return <span className="muted">—</span>;
  const left = to - now;
  return left > 0
    ? <span className="countdown live">{openLabel} <b>{fmtDuration(left)}</b></span>
    : <span className="countdown">{doneLabel} {fmtDuration(-left)} ago</span>;
}

export function Loading({ label = "Opening the book…", small = false }: { label?: string; small?: boolean }) {
  return <div className={`loading ${small ? "small" : ""}`}><BookSpinner size={small ? 38 : 58} label={label} /></div>;
}

export function ErrorBox({ error, onRetry, title = "The court could not be reached" }: { error: string; onRetry?: () => void; title?: string }) {
  return (
    <div className="notice bad" role="alert">
      <b>{title}</b>
      <p className="small u" dir="auto">{error.length > 300 ? error.slice(0, 297) + "…" : error}</p>
      {onRetry && <button className="btn sm secondary" onClick={onRetry}>Try again</button>}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <svg width="54" height="54" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M8 20c8-3 17-2 24 3 7-5 16-6 24-3v28c-8-3-17-2-24 3-7-5-16-6-24-3V20z" stroke="#a67c2e" strokeWidth="2" strokeLinejoin="round" /><path d="M32 23v28" stroke="#a67c2e" strokeWidth="2" /></svg>
      <h4>{title}</h4>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it.id} role="tab" aria-selected={value === it.id} className={value === it.id ? "on" : ""} onClick={() => onChange(it.id)}>{it.label}</button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false, locked = false }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean; locked?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !locked) onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose, locked]);
  if (!open) return null;
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !locked) onClose(); }}>
      <div className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <div className="modal-head">
          <h3>{title}</h3>
          {!locked && <button className="icon-btn big" onClick={onClose} aria-label="Close">✕</button>}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Pager({ page, hasMore, onPrev, onNext, busy }: { page: number; hasMore: boolean; onPrev: () => void; onNext: () => void; busy?: boolean }) {
  if (page === 0 && !hasMore) return null;
  return (
    <div className="pager">
      <button className="btn sm secondary" disabled={page === 0 || busy} onClick={onPrev}>← Newer</button>
      <span className="muted small">Page {page + 1}</span>
      <button className="btn sm secondary" disabled={!hasMore || busy} onClick={onNext}>Older →</button>
    </div>
  );
}

/** Fades its children in once they scroll into view. */
export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { setOn(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${on ? "in" : ""} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

/** Counts up to a number once visible. */
export function CountUp({ value, ms = 1100 }: { value: number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => {
      if (started.current) return;
      started.current = true;
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / ms);
        setShown(Math.round(value * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    if (!("IntersectionObserver" in window)) { setShown(value); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { run(); io.disconnect(); } });
    io.observe(el);
    return () => io.disconnect();
  }, [value, ms]);
  useEffect(() => { if (started.current) setShown(value); }, [value]);
  return <span ref={ref}>{shown}</span>;
}

/** Cards that tilt toward the pointer. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref} className={`tilt ${className}`}
      onPointerMove={(e) => {
        const el = ref.current; if (!el || e.pointerType === "touch") return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateZ(0)`;
        el.style.setProperty("--gx", `${(x + 0.5) * 100}%`); el.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
      }}
      onPointerLeave={() => { if (ref.current) ref.current.style.transform = ""; }}
    >{children}</div>
  );
}

export const ArticleChips = ({ nums, charterId }: { nums: number[]; charterId?: number }) => (
  <span className="chips">{nums.map((n) => (charterId !== undefined
    ? <Link key={n} className="chip" to={`/charters/${charterId}#article-${n}`} title={`Article ${n}`}>§{n}</Link>
    : <span key={n} className="chip">§{n}</span>))}</span>
);

export const ExternalLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>
);
