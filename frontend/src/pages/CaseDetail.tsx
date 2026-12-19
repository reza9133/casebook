import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Gate, useCanWrite } from "../components/Gate";
import { Address, Amount, ArticleChips, CaseBadge, Countdown, ErrorBox, ExternalLink, FlagBadge, Loading, PrecedentBadge, TreatmentBadge, VerdictStamp } from "../components/ui";
import { LIMITS } from "../config";
import { cleanPreview, fmtDate, gen, isPublicHttps, sameAddr } from "../lib/format";
import type { Case, Charter, Exhibits, Ruling } from "../lib/types";
import { isZero } from "../lib/types";
import { useClock, useQuery } from "../state/chain";
import { useTx } from "../state/tx";
import { useWallet } from "../state/wallet";

function Pleaded({ nums, charter }: { nums: number[]; charter?: Charter }) {
  return (
    <div className="pleaded">
      {nums.map((n) => (
        <div key={n}><Link className="chip" to={`/charters/${charter?.id ?? 0}#article-${n}`}>§{n}</Link> <span className="small muted u" dir="auto">{charter?.articles[n - 1] ?? "…"}</span></div>
      ))}
    </div>
  );
}

function Timeline({ c }: { c: Case }) {
  const first = c.rulings[0];
  const steps = [
    { k: "Filed", at: c.filed_at, on: true },
    { k: "Answered", at: c.answered_at, on: c.answered_at > 0 },
    { k: "Ruled", at: first?.at ?? 0, on: !!first },
    { k: "Appealed", at: c.appealed_at, on: c.appealed_at > 0, skip: c.appealed_at === 0 && c.state !== "RULED" && c.state !== "APPEALED" },
    { k: c.state === "VOID" ? "Void" : "Final", at: c.closed_at, on: c.state === "FINAL" || c.state === "VOID" },
  ].filter((s) => !s.skip);
  const cur = steps.reduce((acc, s, i) => (s.on ? i : acc), 0);
  return (
    <ol className="timeline" aria-label="Case progress">
      {steps.map((s, i) => (
        <li key={s.k} className={`${s.on ? "on" : ""} ${i === cur ? "cur" : ""}`}>
          <span className="tl-dot" />
          <b>{s.k}</b>
          <small>{s.at ? fmtDate(s.at) : "—"}</small>
        </li>
      ))}
    </ol>
  );
}

function RulingView({ r, index, total, c, charter }: { r: Ruling; index: number; total: number; c: Case; charter?: Charter }) {
  const label = total === 1 ? "The ruling" : index === 0 ? "First ruling" : "Ruling on appeal";
  return (
    <section className="sheet ruling" data-testid={`ruling-${index}`}>
      <div className="sheet-title"><h3>{label}</h3><VerdictStamp verdict={r.verdict} size="lg" /></div>
      <p className="small muted">Heard {fmtDate(r.at)} · relies on <ArticleChips nums={r.articles} charterId={c.charter} /></p>
      {r.holding ? <blockquote className="pull u" dir="auto">{r.holding}</blockquote> : <p className="muted"><em>The bench found the matter unsettled and wrote no holding. Nothing becomes precedent.</em></p>}
      {r.reasoning && <><h4>Reasoning</h4><p className="read u" dir="auto">{r.reasoning}</p></>}
      <div className="row small" style={{ marginBottom: 10 }}>
        <span className="muted">Exhibits:</span>
        <span>Claimant <FlagBadge f={r.evidence[0] ?? "NONE"} /></span>
        <span>Respondent <FlagBadge f={r.evidence[1] ?? "NONE"} /></span>
      </div>
      {r.precedents.length > 0 && (
        <>
          <h4>How the bench treated precedent</h4>
          <table className="tbl treat">
            <thead><tr><th>Precedent</th><th>Treatment</th><th>Reason</th></tr></thead>
            <tbody>{r.precedents.map((p) => (
              <tr key={p.id}><td><Link to={`/cases/${p.id}`}>No. {p.id}</Link></td><td><TreatmentBadge t={p.treatment} /></td><td className="small u" dir="auto">{p.reason || "—"}</td></tr>
            ))}</tbody>
          </table>
        </>
      )}
      {r.precedents.length === 0 && <p className="small muted">No binding precedent was in the docket for this case.</p>}
      {charter ? null : null}
    </section>
  );
}

function Actions({ c, charter }: { c: Case; charter?: Charter }) {
  const tx = useTx();
  const { account } = useWallet();
  const canWrite = useCanWrite();
  const now = useClock();
  const stake = BigInt(charter?.stake ?? "0");
  const bond = stake * BigInt(LIMITS.appealMultiple);
  const me = account;
  const isClaimant = sameAddr(me, c.claimant);
  const isRespondent = sameAddr(me, c.respondent);
  const invitedOther = !isZero(c.invited) && !sameAddr(me, c.invited);
  const loser = (side: "claimant" | "respondent") => (c.verdict === "UNSETTLED" ? true : c.verdict === "UPHELD" ? side === "respondent" : side === "claimant");
  const iCanAppeal = (isClaimant && loser("claimant")) || (isRespondent && loser("respondent"));

  const [statement, setStatement] = useState("");
  const [arts, setArts] = useState<number[]>([]);
  const [url, setUrl] = useState("");
  const [grounds, setGrounds] = useState("");
  const sClean = cleanPreview(statement); const gClean = cleanPreview(grounds);
  const sBad = sClean.length < LIMITS.statement[0] || sClean.length > LIMITS.statement[1];
  const gBad = gClean.length < LIMITS.grounds[0] || gClean.length > LIMITS.grounds[1];
  const toggle = (n: number) => setArts((a) => (a.includes(n) ? a.filter((x) => x !== n) : a.length >= LIMITS.maxPleaded ? a : [...a, n].sort((x, y) => x - y)));
  const urlBad = !isPublicHttps(url.trim());

  const link = (label: string) => () => ({ to: `/cases/${c.id}`, label });
  const callBench = (method: "hear" | "hear_appeal", title: string, intro: string) => (
    <button className="btn lg" disabled={!canWrite || tx.busy} data-testid={method} onClick={() => tx.run({ title, method, args: [c.id], intro, successLink: link("See the ruling") })}>{title}</button>
  );

  if (c.state === "FINAL" || c.state === "VOID")
    return <div className="notice info"><b>{c.state === "FINAL" ? "This case is closed." : "This case was voided."}</b> {c.outcome} Payouts are credits: collect yours on <Link to="/account">My cases</Link>.</div>;

  return (
    <section className="sheet actions" data-testid="actions">
      <div className="sheet-title"><h3>What can be done now</h3><CaseBadge state={c.state} /></div>
      <Gate what="act on this case" />

      {c.state === "OPEN" && now < c.answer_by && (
        <>
          <p>The answer window is open: <Countdown to={c.answer_by} />. {isZero(c.invited) ? "Anyone except the claimant may answer." : <>Only the invited respondent <Address value={c.invited} /> may answer.</>}</p>
          {isClaimant && (
            <div className="row"><button className="btn secondary" disabled={!canWrite || tx.busy} data-testid="drop" onClick={() => tx.run({ title: "Drop the case", method: "drop_case", args: [c.id], intro: "Your stake returns as a credit you can withdraw." })}>Drop my claim &amp; take the stake back</button></div>
          )}
          {!isClaimant && !invitedOther && me && (
            <div className="stack" data-testid="answer-form">
              <h4>Answer this claim</h4>
              <p className="small muted">You will put up exactly the charter's stake of <Amount wei={stake} strong />. If you lose, the other side wins both stakes minus 5% of yours.</p>
              <label className="field"><span className="lab">Your statement<span className={`count ${statement && sBad ? "bad" : ""}`}>{sClean.length}/{LIMITS.statement[1]}</span></span>
                <textarea className="textarea" dir="auto" value={statement} onChange={(e) => setStatement(e.target.value)} placeholder="Give your account of the facts and why the claim fails." data-testid="answer-statement" /></label>
              <div className="field"><span className="lab">Articles you rely on<span className="hint">choose 1 to {LIMITS.maxPleaded}</span></span>
                <div className="art-pick">{(charter?.articles ?? []).map((a, i) => (
                  <label key={i} className={`chk art ${arts.includes(i + 1) ? "on" : ""}`}><input type="checkbox" checked={arts.includes(i + 1)} onChange={() => toggle(i + 1)} data-testid={`answer-art-${i + 1}`} /><span><b>§{i + 1}</b> <span className="u" dir="auto">{a}</span></span></label>
                ))}</div></div>
              <label className="field"><span className="lab">Exhibit link<span className="hint">optional · public https page</span></span>
                <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />{url && urlBad && <span className="err">Must be a public https link on a real domain.</span>}</label>
              <button className="btn lg" disabled={sBad || arts.length < 1 || urlBad || !canWrite || tx.busy} data-testid="answer-submit"
                onClick={() => tx.run({ title: "Answer the claim", method: "answer_case", args: [c.id, sClean, arts.join(","), url.trim()], value: stake, intro: <>Attaching <b>{gen(stake)}</b>. If the court refuses your answer for any reason, the value is credited back to you.</>, successLink: link("Back to the case") })}>
                Answer &amp; stake {gen(stake)}
              </button>
            </div>
          )}
          {invitedOther && <p className="muted small">You are not the invited respondent.</p>}
          {!me && <p className="muted small">Connect a wallet to answer or drop this case.</p>}
        </>
      )}
      {c.state === "OPEN" && now >= c.answer_by && (
        <>
          <p>Nobody answered in time (<Countdown to={c.answer_by} />). Anyone may now call the bench for an <b>advisory ruling</b>: the claimant's stake returns and nothing becomes precedent.</p>
          {callBench("hear", "Call the bench", "The validators' models will read the unanswered claim and give an advisory ruling.")}
          {isClaimant && <div style={{ marginTop: 12 }}><button className="btn secondary sm" disabled={!canWrite || tx.busy} onClick={() => tx.run({ title: "Drop the case", method: "drop_case", args: [c.id] })}>Or drop the claim</button></div>}
        </>
      )}
      {c.state === "ANSWERED" && (
        <>
          <p>Both sides have staked. Anyone may call the bench; the validators read the charter, both statements, the exhibits and the precedents, and rule.</p>
          {callBench("hear", "Call the bench", "The validators' models will hear the case. If they cannot reach consensus nothing changes and you can call again.")}
          {now >= c.answered_at + LIMITS.hearingGrace && <div style={{ marginTop: 14 }} className="notice warn"><b>The bench has been silent for three days.</b><p className="small">Anyone may release the money: both stakes return and the case is voided.</p><button className="btn sm secondary" disabled={!canWrite || tx.busy} onClick={() => tx.run({ title: "Release the stakes", method: "expire", args: [c.id] })}>Release the stakes</button></div>}
        </>
      )}
      {c.state === "RULED" && now < c.appeal_by && (
        <>
          <p>The first ruling stands unless the losing side appeals: <Countdown to={c.appeal_by} openLabel="appeal window closes in" />.</p>
          {iCanAppeal ? (
            <div className="stack" data-testid="appeal-form">
              <h4>Appeal</h4>
              <p className="small muted">The bond is <Amount wei={bond} strong /> (twice the stake). It returns to you if the verdict changes; otherwise it goes to the other side.</p>
              <label className="field"><span className="lab">Grounds of appeal<span className={`count ${grounds && gBad ? "bad" : ""}`}>{gClean.length}/{LIMITS.grounds[1]}</span></span>
                <textarea className="textarea" dir="auto" value={grounds} onChange={(e) => setGrounds(e.target.value)} placeholder="Say what the first bench got wrong." data-testid="appeal-grounds" /></label>
              <button className="btn lg danger" disabled={gBad || !canWrite || tx.busy} data-testid="appeal-submit"
                onClick={() => tx.run({ title: "Appeal the ruling", method: "appeal", args: [c.id, gClean], value: bond, intro: <>Attaching the appeal bond of <b>{gen(bond)}</b>.</>, successLink: link("Back to the case") })}>Appeal &amp; post {gen(bond)}</button>
            </div>
          ) : <p className="muted small">{me ? "Only the side that did not win may appeal." : "Connect the wallet of the losing side to appeal."}</p>}
        </>
      )}
      {c.state === "RULED" && now >= c.appeal_by && (
        <>
          <p>The appeal window has closed. Anyone may finalize: stakes are paid and the ruling becomes law (if it was decided).</p>
          <button className="btn lg" disabled={!canWrite || tx.busy} data-testid="finalize" onClick={() => tx.run({ title: "Finalize the case", method: "finalize", args: [c.id], successLink: link("See the outcome") })}>Finalize the case</button>
        </>
      )}
      {c.state === "APPEALED" && (
        <>
          <p>An appeal bond is posted. Anyone may call the appeal bench: it re-decides with the grounds in hand and may overrule earlier precedent.</p>
          {callBench("hear_appeal", "Call the appeal bench", "The appeal bench is final. It may keep or reverse the verdict.")}
          {now >= c.appealed_at + LIMITS.hearingGrace && <div style={{ marginTop: 14 }} className="notice warn"><b>The appeal bench has been silent for three days.</b><p className="small">Anyone may release the bond; the first ruling then stands (without becoming precedent).</p><button className="btn sm secondary" disabled={!canWrite || tx.busy} onClick={() => tx.run({ title: "Release the bond", method: "expire", args: [c.id] })}>Release the bond</button></div>}
        </>
      )}
    </section>
  );
}

export default function CaseDetail() {
  const { id: p } = useParams();
  const id = Number(p);
  const q = useQuery((api) => api.case(id), [id], { pollMs: 15000 });
  const ch = useQuery((api) => api.charter(q.data!.charter), [q.data?.charter], { skip: !q.data });
  const c = q.data;
  const charter = ch.data;
  const stake = useMemo(() => BigInt(charter?.stake ?? "0"), [charter]);

  if (!Number.isInteger(id)) return <div className="wrap page"><ErrorBox error="That is not a case number." title="Not found" /></div>;
  if (q.loading) return <div className="wrap page"><Loading /></div>;
  if (!c) return <div className="wrap page"><ErrorBox error={q.error ?? "Unknown error"} onRetry={q.reload} title={/No such case/.test(q.error ?? "") ? "No such case" : "The court could not be reached"} /></div>;

  const decided = c.state === "FINAL" && (c.verdict === "UPHELD" || c.verdict === "DENIED") && !isZero(c.respondent);
  const fee = (stake * BigInt(LIMITS.founderFeeBps)) / 10000n;
  const winner = c.verdict === "UPHELD" ? c.claimant : c.respondent;

  return (
    <div className="wrap page case-page">
      <div className="case-head">
        <span className="kicker">Case No. {c.id} · <Link to={`/charters/${c.charter}`}>{charter ? charter.title : `Charter ${c.charter}`}</Link></span>
        <h1 className="u" dir="auto">{c.claim}</h1>
        <div className="row"><CaseBadge state={c.state} /><PrecedentBadge state={c.precedent} by={c.overruled_by} />{c.verdict !== "NONE" && <VerdictStamp verdict={c.verdict} />}</div>
        <p className="caption"><Address value={c.claimant} label="Claimant" /> <em>v.</em> {isZero(c.respondent) ? <span className="muted">no respondent yet{!isZero(c.invited) && <> (invited <Address value={c.invited} />)</>}</span> : <Address value={c.respondent} label="Respondent" />}</p>
        <Timeline c={c} />
      </div>

      <div className="case-layout">
        <div className="stack">
          <section className="sheet">
            <div className="sheet-title"><h3>The claim</h3><span className="small muted">filed {fmtDate(c.filed_at)}</span></div>
            <p className="read ruled u" dir="auto">{c.facts}</p>
            <h4>Articles pleaded by the claimant</h4><Pleaded nums={c.claim_articles} charter={charter} />
            {c.claim_url && <p className="small">Exhibit: <ExternalLink href={c.claim_url}>{c.claim_url}</ExternalLink></p>}
          </section>

          {c.answer ? (
            <section className="sheet">
              <div className="sheet-title"><h3>The answer</h3><span className="small muted">{fmtDate(c.answered_at)}</span></div>
              <p className="read ruled u" dir="auto">{c.answer}</p>
              <h4>Articles pleaded by the respondent</h4><Pleaded nums={c.answer_articles} charter={charter} />
              {c.answer_url && <p className="small">Exhibit: <ExternalLink href={c.answer_url}>{c.answer_url}</ExternalLink></p>}
            </section>
          ) : c.state === "OPEN" ? <div className="notice info"><b>No answer yet.</b> The answer window: <Countdown to={c.answer_by} />.</div> : null}

          {c.rulings.map((r, i) => <RulingView key={i} r={r} index={i} total={c.rulings.length} c={c} charter={charter} />)}

          {c.sealed && <SealedExhibits id={c.id} />}

          {c.grounds && (
            <section className="sheet">
              <div className="sheet-title"><h3>Grounds of appeal</h3><span className="small muted">{fmtDate(c.appealed_at)}</span></div>
              <p className="small muted">Filed by <Address value={c.appellant} /></p>
              <p className="read ruled u" dir="auto">{c.grounds}</p>
            </section>
          )}
        </div>

        <aside className="stack case-side-col">
          <Actions c={c} charter={charter} />
          <section className="sheet tight">
            <h4>The money</h4>
            <dl className="kv">
              <dt>Stake per side</dt><dd><Amount wei={stake} /></dd>
              <dt>Held by the case</dt><dd><Amount wei={c.escrow} strong /></dd>
              {decided && <><dt>Winner receives</dt><dd><Amount wei={stake * 2n - fee} /> <span className="small muted">→ <Address value={winner} link={false} /></span></dd><dt>Founder fee</dt><dd><Amount wei={fee} /></dd></>}
              {c.outcome && <><dt>Outcome</dt><dd className="small">{c.outcome}</dd></>}
            </dl>
          </section>
          <section className="sheet tight">
            <h4>Windows</h4>
            <dl className="kv">
              <dt>Answer by</dt><dd className="small">{fmtDate(c.answer_by)}</dd>
              {c.appeal_by > 0 && <><dt>Appeal by</dt><dd className="small">{fmtDate(c.appeal_by)}</dd></>}
              {c.closed_at > 0 && <><dt>Closed</dt><dd className="small">{fmtDate(c.closed_at)}</dd></>}
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** The exhibit text as the bench read it at the first hearing. The appeal bench judges this text, never the live page. */
function SealedExhibits({ id }: { id: number }) {
  const q = useQuery<Exhibits>((api) => api.exhibits(id), [id]);
  const e = q.data;
  if (!e || !e.sealed || !e.pages.some(Boolean)) return null; // older deployments have no exhibits_of; show nothing then
  const names = ["Claimant's exhibit", "Respondent's exhibit"];
  return (
    <section className="sheet" data-testid="sealed-exhibits">
      <div className="sheet-title"><h3>Sealed exhibits</h3><span className="badge good"><i />Sealed at the first hearing</span></div>
      <p className="small muted">The bench read each page once and the text below is what every later hearing, an appeal included, judges. If the live page changes or disappears, this does not.</p>
      {e.pages.map((page, i) => page ? (
        <div key={i}><h4>{names[i]}</h4><p className="read ruled u" dir="auto">{page}</p></div>
      ) : null)}
    </section>
  );
}
