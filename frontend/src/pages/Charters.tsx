import { useState } from "react";
import { Link } from "react-router-dom";
import { CharterCard } from "../components/Cards";
import { Empty, ErrorBox, Loading, Pager, Tabs } from "../components/ui";
import { LIMITS } from "../config";
import { useQuery } from "../state/chain";

export default function Charters() {
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<"ALL" | "IN_FORCE" | "DRAFT">("ALL");
  const q = useQuery((api) => api.charters(page * LIMITS.pageSize, LIMITS.pageSize), [page]);
  const rows = (q.data ?? []).filter((c) => filter === "ALL" || c.state === filter);
  return (
    <div className="wrap page">
      <div className="page-head row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <span className="kicker">The library</span>
          <h1>Charters</h1>
          <p className="lede">Each charter is the written law of one small court: up to eight articles, one stake, two time windows. Pick a volume to read its articles, its cases and the case law built under it.</p>
        </div>
        <Link className="btn" to="/charters/new">Found a charter</Link>
      </div>
      <Tabs value={filter} onChange={setFilter} items={[{ id: "ALL", label: "All volumes" }, { id: "IN_FORCE", label: "In force" }, { id: "DRAFT", label: "Drafts" }]} />
      {q.loading ? <Loading label="Taking the volumes off the shelf…" /> : q.error && !q.data ? <ErrorBox error={q.error} onRetry={q.reload} /> :
        rows.length === 0 ? <Empty title="No charters here" action={<Link className="btn" to="/charters/new">Found the first one</Link>}>{filter === "ALL" ? "Nobody has founded a charter yet." : "No charter matches this filter on this page."}</Empty> :
          <div className="grid g2">{rows.map((c) => <CharterCard key={c.id} c={c} />)}</div>}
      <Pager page={page} hasMore={(q.data?.length ?? 0) === LIMITS.pageSize} busy={q.refreshing} onPrev={() => setPage((p) => p - 1)} onNext={() => setPage((p) => p + 1)} />
    </div>
  );
}
