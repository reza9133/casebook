import { Link } from "react-router-dom";
import { fmtDay, fmtWindow, roman, short } from "../lib/format";
import type { Case, Charter } from "../lib/types";
import { isZero } from "../lib/types";
import { useQuery } from "../state/chain";
import { Amount, ArticleChips, CaseBadge, CharterBadge, Countdown, PrecedentBadge, Tilt, VerdictStamp } from "./ui";

export const SPINES = ["#7a1f2b", "#1a2238", "#2f6b4f", "#a67c2e", "#4b2a5c", "#1d5560"];
export const spineOf = (id: number) => SPINES[id % SPINES.length];

export function CharterCard({ c }: { c: Charter }) {
  return (
    <Tilt>
      <Link to={`/charters/${c.id}`} className="volume">
        <span className="spine" style={{ background: spineOf(c.id) }}>
          <i>VOL.</i><b>{roman(c.id + 1)}</b>
        </span>
        <span className="vol-body">
          <span className="row" style={{ justifyContent: "space-between" }}>
            <CharterBadge state={c.state} />
            <span className="small muted">{fmtDay(c.created)}</span>
          </span>
          <h3 className="u" dir="auto">{c.title}</h3>
          <span className="vol-meta">
            <span><small>Stake</small><Amount wei={c.stake} /></span>
            <span><small>Articles</small><b>{c.articles.length}</b></span>
            <span><small>Cases</small><b>{c.cases}</b></span>
            <span><small>Precedents</small><b>{c.precedents}</b></span>
          </span>
          <span className="small muted">Answer within {fmtWindow(c.answer_window)} · appeal within {fmtWindow(c.appeal_window)} · founder <span className="mono">{short(c.founder)}</span></span>
        </span>
      </Link>
    </Tilt>
  );
}

export function CaseCard({ c }: { c: Case }) {
  const ch = useQuery((api) => api.charter(c.charter), [c.charter]);
  const parties = isZero(c.respondent) ? "awaiting a respondent" : `v. ${short(c.respondent, 6, 4)}`;
  return (
    <Tilt>
      <Link to={`/cases/${c.id}`} className="case-card sheet">
        <span className="row" style={{ justifyContent: "space-between" }}>
          <span className="case-no">No. {c.id}</span>
          <CaseBadge state={c.state} />
        </span>
        <h4 className="case-claim u" dir="auto">{c.claim}</h4>
        <span className="small muted">
          <span className="mono">{short(c.claimant, 6, 4)}</span> {parties}
        </span>
        <span className="case-foot">
          <span className="small">
            <span className="muted">{ch.data ? ch.data.title : "…"}</span>
            <br />
            <ArticleChips nums={c.claim_articles} />
          </span>
          <span className="case-side">
            {c.verdict !== "NONE" ? <VerdictStamp verdict={c.verdict} size="sm" animate={false} /> : null}
            {c.state === "OPEN" && <Countdown to={c.answer_by} openLabel="answer window closes in" doneLabel="answer window closed" />}
            {c.state === "RULED" && <Countdown to={c.appeal_by} openLabel="appeal window closes in" doneLabel="appeal window closed" />}
            <PrecedentBadge state={c.precedent} by={c.overruled_by} />
          </span>
        </span>
      </Link>
    </Tilt>
  );
}
