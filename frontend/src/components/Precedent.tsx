import { Link } from "react-router-dom";
import type { PrecedentRow } from "../lib/types";
import { ArticleChips, PrecedentBadge, VerdictStamp } from "./ui";

export function PrecedentView({ p, charterId }: { p: PrecedentRow; charterId: number }) {
  return (
    <article className={`precedent sheet tight ${p.state === "OVERRULED" ? "overruled" : ""}`}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="cite"><Link to={`/cases/${p.case}`}>Case No. {p.case}</Link> · <ArticleChips nums={p.articles} charterId={charterId} /></span>
        <span className="row" style={{ gap: 10 }}><PrecedentBadge state={p.state} by={p.overruled_by} /><VerdictStamp verdict={p.verdict} size="sm" animate={false} /></span>
      </div>
      <p className="pull u" dir="auto">{p.holding}</p>
    </article>
  );
}
