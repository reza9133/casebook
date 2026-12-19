import { Link } from "react-router-dom";
import { useQuery } from "../state/chain";
import { ArticleChips, ErrorBox, Loading, VerdictStamp } from "./ui";
import type { Verdict } from "../lib/types";

const V: Verdict[] = ["NONE", "UPHELD", "DENIED", "UNSETTLED"];

/** What docket_for() hands the bench: the binding precedents that touch the pleaded articles. */
export function BenchPreview({ charterId, articles }: { charterId: number; articles: number[] }) {
  const key = articles.join(",");
  const q = useQuery((api) => api.docketFor(charterId, key), [charterId, key], { skip: !key });
  if (!key) return <p className="small muted">Pick the articles to see which precedents the bench would be shown.</p>;
  if (q.loading) return <Loading small label="Fetching the docket…" />;
  if (q.error && !q.data) return <ErrorBox error={q.error} onRetry={q.reload} title="Could not read the docket" />;
  if (!q.data?.length) return <p className="small muted">No binding precedent touches these articles yet. This ruling would be the first.</p>;
  return (
    <div className="stack" data-testid="bench-preview">
      {q.data.map((e) => (
        <div key={e.id} className="dd-row">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <b><Link to={`/cases/${e.id}`}>No. {e.id}</Link></b><ArticleChips nums={e.articles} charterId={charterId} /><VerdictStamp verdict={V[e.verdict] ?? "NONE"} size="sm" animate={false} />
          </div>
          <p className="u" dir="auto">{e.holding}</p>
        </div>
      ))}
    </div>
  );
}
