import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CaseCard } from "../components/Cards";
import { Empty, ErrorBox, Loading, Pager, Tabs } from "../components/ui";
import { LIMITS } from "../config";
import type { CaseState } from "../lib/types";
import { useQuery } from "../state/chain";

type F = "ALL" | CaseState;
export default function Docket() {
  const nav = useNavigate();
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<F>("ALL");
  const [goto, setGoto] = useState("");
  const q = useQuery(async (api) => {
    const s = await api.stats();
    const rows = await api.recentCases(page * LIMITS.pageSize, LIMITS.pageSize, s.cases);
    return { rows, total: s.cases };
  }, [page], { pollMs: 30000 });
  const rows = (q.data?.rows ?? []).filter((c) => filter === "ALL" || c.state === filter);
  const total = q.data?.total ?? 0;
  return (
    <div className="wrap page">
      <div className="page-head row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <span className="kicker">The docket</span>
          <h1>Every case, newest first</h1>
          <p className="lede">{total ? `${total} case${total === 1 ? "" : "s"} have been filed across all charters.` : "Claims, answers, hearings, appeals: every case before the court."} Open one to read the pleadings, the ruling and how the bench treated precedent.</p>
        </div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (/^\d+$/.test(goto)) nav(`/cases/${goto}`); }}>
          <input className="input" style={{ width: 130 }} placeholder="Case no." inputMode="numeric" value={goto} onChange={(e) => setGoto(e.target.value)} aria-label="Case number" />
          <button className="btn secondary sm" type="submit">Go</button>
          <Link className="btn sm" to="/file">File a case</Link>
        </form>
      </div>
      <Tabs value={filter} onChange={setFilter} items={[{ id: "ALL", label: "All" }, { id: "OPEN", label: "Open" }, { id: "ANSWERED", label: "Awaiting bench" }, { id: "RULED", label: "Appealable" }, { id: "APPEALED", label: "On appeal" }, { id: "FINAL", label: "Final" }, { id: "VOID", label: "Void" }]} />
      {q.loading ? <Loading label="Calling the docket…" /> : q.error && !q.data ? <ErrorBox error={q.error} onRetry={q.reload} /> :
        rows.length === 0 ? <Empty title="Nothing on the docket" action={<Link className="btn" to="/file">File a case</Link>}>{filter === "ALL" ? "No case has been filed yet." : "No case on this page is in that state."}</Empty> :
          <div className="grid g2">{rows.map((c) => <CaseCard key={c.id} c={c} />)}</div>}
      <Pager page={page} hasMore={(page + 1) * LIMITS.pageSize < total} busy={q.refreshing} onPrev={() => setPage((p) => p - 1)} onNext={() => setPage((p) => p + 1)} />
    </div>
  );
}
