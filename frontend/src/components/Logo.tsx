import { Link } from "react-router-dom";

/** The Casebook seal: an open book with the scales of the bench above it. Same artwork as public/brand/casebook-mark.svg. */
export function Mark({ size = 40, animate = false, className = "" }: { size?: number; animate?: boolean; className?: string }) {
  return (
    <svg className={`mark ${animate ? "mark-live" : ""} ${className}`} width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#FBF7EC" stroke="#1A2238" strokeWidth="2.4" />
      <circle cx="32" cy="32" r="26.2" stroke="#1A2238" strokeWidth=".8" strokeDasharray="1.6 2.2" />
      <path d="M32 50 C27 46.6 19.5 45.4 12.5 47 L12.5 30.5 C19.5 28.9 27 30.1 32 33.5 Z" fill="#FFFDF7" stroke="#1A2238" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M32 50 C37 46.6 44.5 45.4 51.5 47 L51.5 30.5 C44.5 28.9 37 30.1 32 33.5 Z" fill="#FFFDF7" stroke="#1A2238" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 35.2 C21 34.4 25.6 35.2 29 37.2 M16 39.4 C21 38.6 25.6 39.4 29 41.4 M48 35.2 C43 34.4 38.4 35.2 35 37.2 M48 39.4 C43 38.6 38.4 39.4 35 41.4" stroke="#1A2238" strokeOpacity=".38" strokeWidth="1" strokeLinecap="round" />
      <path d="M32 33.5 V15" stroke="#1A2238" strokeWidth="2" strokeLinecap="round" />
      <g className="mark-beam" style={{ transformOrigin: "32px 17.5px" }}>
        <path d="M17.5 17.5 H46.5" stroke="#A67C2E" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M17.5 17.5 L13.2 26.2 M17.5 17.5 L21.8 26.2 M46.5 17.5 L42.2 26.2 M46.5 17.5 L50.8 26.2" stroke="#1A2238" strokeWidth="1" strokeLinecap="round" />
        <path d="M12 26.2 H23 A5.5 3.6 0 0 1 12 26.2 Z M41 26.2 H52 A5.5 3.6 0 0 1 41 26.2 Z" fill="#A67C2E" stroke="#1A2238" strokeWidth="1" strokeLinejoin="round" />
      </g>
      <circle cx="32" cy="13.6" r="2.6" fill="#7A1F2B" stroke="#1A2238" strokeWidth="1.2" />
    </svg>
  );
}

export function Logo({ to = "/", compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="logo" aria-label="Casebook home">
      <Mark size={compact ? 34 : 44} animate />
      <span className="logo-text">
        <span className="logo-name">Casebook</span>
        {!compact && <span className="logo-tag">A common-law court on GenLayer</span>}
      </span>
    </Link>
  );
}
