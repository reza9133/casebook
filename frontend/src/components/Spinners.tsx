/** Four hand-drawn loaders. All pure SVG/CSS; motion is switched off by prefers-reduced-motion. */

/** Scales gently rocking: the general-purpose "the court is thinking" loader. */
export function ScalesSpinner({ size = 72, label }: { size?: number; label?: string }) {
  return (
    <span className="spin-wrap" role="status" aria-live="polite">
      <svg className="spin-scales" width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
        <circle cx="40" cy="40" r="37" className="spin-ring" />
        <path d="M40 66 V22" stroke="#1A2238" strokeWidth="3" strokeLinecap="round" />
        <path d="M27 68 H53" stroke="#1A2238" strokeWidth="3.4" strokeLinecap="round" />
        <g className="spin-beam" style={{ transformOrigin: "40px 24px" }}>
          <path d="M16 24 H64" stroke="#A67C2E" strokeWidth="3.4" strokeLinecap="round" />
          <g className="spin-pan-l">
            <path d="M16 24 L9 42 M16 24 L23 42" stroke="#1A2238" strokeWidth="1.4" />
            <path d="M7 42 H25 A9 5.5 0 0 1 7 42 Z" fill="#A67C2E" stroke="#1A2238" strokeWidth="1.4" />
          </g>
          <g className="spin-pan-r">
            <path d="M64 24 L57 42 M64 24 L71 42" stroke="#1A2238" strokeWidth="1.4" />
            <path d="M55 42 H73 A9 5.5 0 0 1 55 42 Z" fill="#A67C2E" stroke="#1A2238" strokeWidth="1.4" />
          </g>
        </g>
        <circle cx="40" cy="20" r="4" fill="#7A1F2B" stroke="#1A2238" strokeWidth="1.6" />
      </svg>
      {label && <span className="spin-label">{label}</span>}
    </span>
  );
}

/** A book whose pages keep turning: page and route loading. */
export function BookSpinner({ size = 64, label }: { size?: number; label?: string }) {
  return (
    <span className="spin-wrap" role="status" aria-live="polite">
      <span className="spin-book" style={{ ["--s" as string]: `${size}px` }} aria-hidden="true">
        <i className="bk-cover" />
        <i className="bk-page p1" /><i className="bk-page p2" /><i className="bk-page p3" /><i className="bk-page p4" />
      </span>
      {label && <span className="spin-label">{label}</span>}
    </span>
  );
}

/** A gavel that keeps tapping its block: while a hearing is in session. */
export function GavelSpinner({ size = 84, label }: { size?: number; label?: string }) {
  return (
    <span className="spin-wrap" role="status" aria-live="polite">
      <svg className="spin-gavel" width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden="true">
        <ellipse className="gv-ring" cx="48" cy="80" rx="30" ry="7" stroke="#A67C2E" strokeWidth="1.5" />
        <rect x="20" y="76" width="56" height="10" rx="3" fill="#7A1F2B" stroke="#1A2238" strokeWidth="2" />
        <g className="gv-arm" style={{ transformOrigin: "62px 24px" }}>
          <path d="M60 28 L24 64" stroke="#1A2238" strokeWidth="5" strokeLinecap="round" />
          <path d="M60 28 L24 64" stroke="#A67C2E" strokeWidth="2" strokeLinecap="round" />
          <rect x="48" y="10" width="26" height="16" rx="4" transform="rotate(42 61 18)" fill="#1A2238" />
          <rect x="52" y="13" width="18" height="3" rx="1.5" transform="rotate(42 61 18)" fill="#A67C2E" />
        </g>
      </svg>
      {label && <span className="spin-label">{label}</span>}
    </span>
  );
}

/** Small inline ring for buttons and list rows. */
export function RingSpinner({ size = 16, tone = "currentColor" }: { size?: number; tone?: string }) {
  return (
    <svg className="spin-ringlet" width={size} height={size} viewBox="0 0 24 24" fill="none" role="status" aria-label="Loading">
      <circle cx="12" cy="12" r="9" stroke={tone} strokeOpacity=".22" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke={tone} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
