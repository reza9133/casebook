import { CONTRACT_ADDRESS, LINKS } from "../config";
import { Address, ErrorBox, ExternalLink, Loading } from "../components/ui";
import { gen } from "../lib/format";
import { useQuery } from "../state/chain";

export default function Ledger() {
  const sol = useQuery((api) => api.solvency(), [], { pollMs: 15000 });
  const st = useQuery((api) => api.stats(), [], { pollMs: 15000 });
  const s = sol.data;
  const total = s ? BigInt(s.deposited) : 0n;
  const pct = (v: string) => (total > 0n ? Number((BigInt(v) * 10000n) / total) / 100 : 0);
  return (
    <div className="wrap page">
      <div className="page-head">
        <span className="kicker">The books</span>
        <h1>Ledger &amp; solvency</h1>
        <p className="lede">The contract keeps one invariant and shows its proof: everything ever deposited equals everything paid out, plus everything owed to users, plus everything still locked in open cases.</p>
      </div>
      {sol.loading ? <Loading label="Auditing the books…" /> : sol.error && !s ? <ErrorBox error={sol.error} onRetry={sol.reload} /> : s && (
        <>
          <div className={`balance-seal ${s.balanced ? "ok" : "bad"}`} data-testid="balanced">
            <div className="seal-ring"><span>{s.balanced ? "BALANCED" : "MISMATCH"}</span></div>
            <div><b>{s.balanced ? "The books balance." : "The books do not balance."}</b><p className="small muted">deposited = paid + owed + locked</p></div>
          </div>
          <div className="sheet">
            <div className="bar" aria-label="Where the deposits are">
              <i className="paid" style={{ width: `${pct(s.paid)}%` }} />
              <i className="owed" style={{ width: `${pct(s.owed)}%` }} />
              <i className="locked" style={{ width: `${pct(s.locked)}%` }} />
            </div>
            <div className="grid g4 legend">
              <div><span className="sw deposited" />Deposited<b>{gen(s.deposited)}</b></div>
              <div><span className="sw paid" />Paid out<b>{gen(s.paid)}</b></div>
              <div><span className="sw owed" />Owed (withdrawable)<b>{gen(s.owed)}</b></div>
              <div><span className="sw locked" />Locked in cases<b>{gen(s.locked)}</b></div>
            </div>
          </div>
        </>
      )}
      {st.data && (
        <div className="grid g4" style={{ marginTop: 26 }}>
          {([["Charters", st.data.charters], ["Cases", st.data.cases], ["Rulings", st.data.rulings], ["Appeals", st.data.appeals], ["Reversed on appeal", st.data.reversed], ["Precedents overruled", st.data.overruled], ["Refused calls", st.data.refused]] as const).map(([l, v]) => (
            <div key={l} className="sheet tight stat-card"><small>{l}</small><b>{v}</b></div>
          ))}
        </div>
      )}
      <div className="sheet" style={{ marginTop: 26 }}>
        <h4>The contract</h4>
        <p><Address value={CONTRACT_ADDRESS} full /></p>
        <p className="small muted">No owner, no admin key, no upgrade path. Verify on the <ExternalLink href={LINKS.explorerContract}>Studionet explorer</ExternalLink> or read the source on <ExternalLink href={LINKS.github}>GitHub</ExternalLink>.</p>
      </div>
    </div>
  );
}
