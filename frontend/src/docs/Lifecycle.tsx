/** Hand-drawn state diagram of a case. */
export function LifecycleDiagram() {
  const box = (x: number, y: number, w: number, label: string, tone: string, sub?: string) => (
    <g key={label}>
      <rect x={x} y={y} width={w} height={46} rx={4} fill={tone} stroke="#1a2238" strokeWidth="1.5" />
      <text x={x + w / 2} y={y + (sub ? 20 : 28)} textAnchor="middle" fontFamily="IBM Plex Sans" fontWeight="600" fontSize="13" fill="#1a2238" letterSpacing="1.2">{label}</text>
      {sub && <text x={x + w / 2} y={y + 36} textAnchor="middle" fontFamily="IBM Plex Sans" fontSize="10.5" fill="#394360">{sub}</text>}
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number, label?: string, lx = 0, ly = -8, dashed = false) => (
    <g>
      <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke="#1a2238" strokeWidth="1.4" strokeDasharray={dashed ? "4 4" : undefined} markerEnd="url(#ah)" fill="none" />
      {label && <text x={(x1 + x2) / 2 + lx} y={(y1 + y2) / 2 + ly} textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="10.5" fill="#7a1f2b">{label}</text>}
    </g>
  );
  return (
    <svg className="diagram" viewBox="0 0 940 360" role="img" aria-label="Case lifecycle: open, answered, ruled, appealed, final, and the void exits">
      <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1a2238" /></marker></defs>
      <text x="14" y="22" fontFamily="IBM Plex Sans" fontSize="11" fontWeight="600" letterSpacing="2" fill="#a67c2e">CHARTER</text>
      {box(14, 34, 120, "DRAFT", "#efe7d5")}
      {arrow(134, 57, 196, 57, "ratify", 0, -8)}
      {box(196, 34, 130, "IN FORCE", "#e4efe6")}
      <text x="14" y="140" fontFamily="IBM Plex Sans" fontSize="11" fontWeight="600" letterSpacing="2" fill="#a67c2e">CASE</text>
      {box(14, 152, 120, "OPEN", "#e3e5f5", "stake 1×")}
      {arrow(134, 175, 206, 175, "answer_case", 0, -8)}
      {box(206, 152, 130, "ANSWERED", "#f4ead0", "stake 2×")}
      {arrow(336, 175, 410, 175, "hear", 0, -8)}
      {box(410, 152, 120, "RULED", "#f4ead0", "appealable")}
      {arrow(530, 175, 610, 175, "appeal", 0, -8)}
      {box(610, 152, 130, "APPEALED", "#f3dfe0", "bond 2×")}
      {arrow(740, 175, 800, 175, "hear_appeal", 0, -8)}
      {box(800, 152, 126, "FINAL", "#e4efe6")}
      <path d="M470 198 C470 258 862 258 862 198" stroke="#1a2238" strokeWidth="1.4" fill="none" markerEnd="url(#ah)" />
      <text x="666" y="272" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="10.5" fill="#7a1f2b">finalize · after the appeal window</text>
      {arrow(74, 198, 74, 300, "drop_case", 28, 0, true)}
      {box(14, 302, 120, "VOID", "#e8e4da", "stake back")}
      <path d="M271 198 C271 262 150 300 136 318" stroke="#1a2238" strokeWidth="1.4" strokeDasharray="4 4" fill="none" markerEnd="url(#ah)" />
      <text x="236" y="298" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="10.5" fill="#7a1f2b">expire · 3 days of silence</text>
      <path d="M72 152 C72 118 420 118 860 152" stroke="#1a2238" strokeWidth="1.2" strokeDasharray="2 5" fill="none" markerEnd="url(#ah)" />
      <text x="470" y="112" textAnchor="middle" fontFamily="IBM Plex Mono" fontSize="10.5" fill="#394360">unanswered after the window: hear → advisory ruling, stake back, no precedent</text>
      <path d="M326 57 C420 57 430 100 430 140" stroke="#a67c2e" strokeWidth="1.4" fill="none" markerEnd="url(#ah)" opacity="0" />
    </svg>
  );
}
