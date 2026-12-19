import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BenchPreview } from "../components/BenchPreview";
import { PrecedentView } from "../components/Precedent";
import { Empty, ErrorBox, Loading, Pager } from "../components/ui";
import { LIMITS } from "../config";
import { useQuery } from "../state/chain";

export default function CaseLaw() {
  const [sp, setSp] = useSearchParams();
  const list = useQuery((api) => api.charters(0, LIMITS.pageSize), []);
  const [cid, setCid] = useState<number | null>(sp.get("charter") !== null ? Number(sp.get("charter")) : null);
  const [page, setPage] = useState(0);
  const [arts, setArts] = useState<number[]>([]);
  const charters = list.data ?? [];
  useEffect(() => { if (cid === null && charters.length) setCid(charters.find((c) => c.precedents > 0)?.id ?? charters[0].id); }, [cid, charters]);
  useEffect(() => { setPage(0); setArts([]); if (cid !== null) setSp({ charter: String(cid) }, { replace: true }); }, [cid]); // eslint-disable-line react-hooks/exhaustive-deps
  const charter = charters.find((c) => c.id === cid);
  const law = useQuery((api) => api.precedents(cid!, page * LIMITS.pageSize, LIMITS.pageSize), [cid, page], { skip: cid === null });
  const toggle = (n: number) => setArts((a) => (a.includes(n) ? a.filter((x) => x !== n) : a.length >= LIMITS.maxPleaded ? a : [...a, n].sort((x, y) => x - y)));

  return (
    <div className="wrap page">
      <div className="page-head">
        <span className="kicker">The reporter</span>
        <h1>Case law</h1>
        <p className="lede">Rulings that survived the appeal window, or were confirmed on appeal, become binding for the next bench. Overruled precedents stay on the record, struck through, so you can see how the law changed.</p>
      </div>
      {list.loading ? <Loading /> : list.error && !list.data ? <ErrorBox error={list.error} onRetry={list.reload} /> : charters.length === 0 ? <Empty title="No charters yet">There is no case law without a charter.</Empty> : (
        <div className="split-form">
          <div>
            <label className="field" style={{ marginBottom: 22 }}><span className="lab">Charter</span>
              <select className="select" style={{ width: "100%", borderLeft: "1px solid var(--rule-2)" }} value={cid ?? ""} onChange={(e) => setCid(Number(e.target.value))} data-testid="law-charter">
                {charters.map((c) => <option key={c.id} value={c.id}>#{c.id} · {c.title} ({c.precedents} precedent{c.precedents === 1 ? "" : "s"})</option>)}
              </select></label>
            {law.loading ? <Loading small /> : law.error && !law.data ? <ErrorBox error={law.error} onRetry={law.reload} /> :
              !law.data?.length ? <Empty title="No precedent yet">Nothing under this charter has become binding. Contested cases that reach a verdict, and survive appeal, will appear here.</Empty> :
                <div className="stack">{law.data.map((p) => <PrecedentView key={p.case} p={p} charterId={cid!} />)}</div>}
            <Pager page={page} hasMore={(law.data?.length ?? 0) === LIMITS.pageSize} onPrev={() => setPage(page - 1)} onNext={() => setPage(page + 1)} />
          </div>
          <aside className="sheet tight">
            <h4>Bench preview</h4>
            <p className="small muted">Choose the articles a claim would plead: this calls <code>docket_for</code> and shows exactly which binding precedents the bench would be handed.</p>
            <div className="art-pick">{(charter?.articles ?? []).map((a, i) => (
              <label key={i} className={`chk art ${arts.includes(i + 1) ? "on" : ""}`}><input type="checkbox" checked={arts.includes(i + 1)} onChange={() => toggle(i + 1)} /><span><b>§{i + 1}</b> <span className="u" dir="auto">{a}</span></span></label>
            ))}</div>
            {cid !== null && <div style={{ marginTop: 16 }}><BenchPreview charterId={cid} articles={arts} /></div>}
          </aside>
        </div>
      )}
    </div>
  );
}
