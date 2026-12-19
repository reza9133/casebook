import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CaseCard, spineOf } from "../components/Cards";
import { Gate, useCanWrite } from "../components/Gate";
import { PrecedentView } from "../components/Precedent";
import { Address, Amount, CharterBadge, Empty, ErrorBox, Loading, Pager, Tabs } from "../components/ui";
import { LIMITS } from "../config";
import { cleanPreview, fmtDate, fmtWindow, roman, sameAddr } from "../lib/format";
import type { Charter } from "../lib/types";
import { useQuery } from "../state/chain";
import { useTx } from "../state/tx";
import { useWallet } from "../state/wallet";

function FounderPanel({ c }: { c: Charter }) {
  const tx = useTx();
  const canWrite = useCanWrite();
  const [text, setText] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const clean = cleanPreview(text);
  const bad = clean.length < LIMITS.article[0] || clean.length > LIMITS.article[1];
  const full = c.articles.length >= LIMITS.maxArticles;
  const ec = cleanPreview(editText);
  const ebad = ec.length < LIMITS.article[0] || ec.length > LIMITS.article[1];
  return (
    <section className="sheet founder-panel" data-testid="founder-panel">
      <div className="sheet-title"><h3>Founder's desk</h3><span className="badge warn"><i />Draft · you are the founder</span></div>
      <p className="small muted">Write {LIMITS.maxArticles} articles at most, each {LIMITS.article[0]} to {LIMITS.article[1]} characters. When you ratify, the validators' models look for two articles that flatly contradict each other. A coherent charter comes into force and is frozen for ever.</p>
      <Gate what="edit this charter" />
      {c.review && <div className="notice warn"><b>Last drafting review</b><p className="small u" dir="auto">{c.review}</p></div>}
      {edit !== null && (
        <div className="stack">
          <label className="field"><span className="lab">Amend article {edit}<span className={`count ${ebad ? "bad" : ""}`}>{ec.length}/{LIMITS.article[1]}</span></span>
            <textarea className="textarea" dir="auto" value={editText} onChange={(e) => setEditText(e.target.value)} /></label>
          <div className="row"><button className="btn sm" disabled={ebad || !canWrite} onClick={async () => { const r = await tx.run({ title: `Amend article ${edit}`, method: "amend_article", args: [c.id, edit, ec] }); if (r?.ok) setEdit(null); }}>Save amendment</button>
            <button className="btn sm ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      {!full && edit === null && (
        <div className="stack">
          <label className="field"><span className="lab">New article {c.articles.length + 1}<span className={`count ${text && bad ? "bad" : ""}`}>{clean.length}/{LIMITS.article[1]}</span></span>
            <textarea className="textarea" dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write the rule in plain language, as one clear sentence." data-testid="article-text" /></label>
          <button className="btn sm" disabled={bad || !canWrite || tx.busy} data-testid="add-article"
            onClick={async () => { const r = await tx.run({ title: "Add an article", method: "add_article", args: [c.id, clean] }); if (r?.ok) setText(""); }}>Add article</button>
        </div>
      )}
      {full && <p className="small muted">The charter holds the maximum of {LIMITS.maxArticles} articles.</p>}
      <hr />
      <div className="row">
        <button className="btn lg" disabled={c.articles.length < 1 || !canWrite || tx.busy} data-testid="ratify"
          onClick={() => tx.run({ title: "Ratify the charter", method: "ratify", args: [c.id], intro: <>The validators' models review the articles for contradictions. If none is found, the charter comes into force and can never change.</> })}>
          Ratify &amp; bring into force
        </button>
        <span className="small muted">{c.articles.length < 1 ? "Add at least one article first." : "Irreversible once in force."}</span>
      </div>
      {c.articles.length > 0 && edit === null && (
        <div className="row small" style={{ marginTop: 10 }}>
          <span className="muted">Amend:</span>
          {c.articles.map((a, i) => <button key={i} className="chip" style={{ cursor: "pointer" }} onClick={() => { setEdit(i + 1); setEditText(a); }}>§{i + 1}</button>)}
        </div>
      )}
    </section>
  );
}

export default function CharterDetail() {
  const { id: idParam } = useParams();
  const id = Number(idParam);
  const nav = useNavigate();
  const { account } = useWallet();
  const [tab, setTab] = useState<"articles" | "cases" | "law">("articles");
  const [pg, setPg] = useState(0);
  const q = useQuery((api) => api.charter(id), [id], { pollMs: 30000 });
  const cases = useQuery((api) => api.casesOfCharter(id, pg * LIMITS.pageSize, LIMITS.pageSize), [id, pg], { skip: tab !== "cases" });
  const law = useQuery((api) => api.precedents(id, pg * LIMITS.pageSize, LIMITS.pageSize), [id, pg], { skip: tab !== "law" });

  if (!Number.isInteger(id)) return <div className="wrap page"><ErrorBox error="That is not a charter number." title="Not found" /></div>;
  if (q.loading) return <div className="wrap page"><Loading /></div>;
  if (q.error && !q.data) return <div className="wrap page"><ErrorBox error={q.error} onRetry={q.reload} title={/No such charter/.test(q.error) ? "No such charter" : "The court could not be reached"} /></div>;
  const c = q.data!;
  const mine = sameAddr(account, c.founder);

  return (
    <div className="wrap page">
      <div className="charter-cover" style={{ ["--spine" as string]: spineOf(c.id) }}>
        <div className="cc-spine"><i>VOLUME</i><b>{roman(c.id + 1)}</b></div>
        <div className="cc-body">
          <div className="row"><CharterBadge state={c.state} /><span className="small muted">Founded {fmtDate(c.created)}{c.ratified ? ` · ratified ${fmtDate(c.ratified)}` : ""}</span></div>
          <h1 className="u" dir="auto">{c.title}</h1>
          <div className="cc-grid">
            <div><small>Stake per side</small><Amount wei={c.stake} strong /></div>
            <div><small>Appeal bond</small><Amount wei={c.appeal_bond} strong /></div>
            <div><small>Answer window</small><b>{fmtWindow(c.answer_window)}</b></div>
            <div><small>Appeal window</small><b>{fmtWindow(c.appeal_window)}</b></div>
            <div><small>Cases · precedents</small><b>{c.cases} · {c.precedents}</b></div>
            <div><small>Founder</small><Address value={c.founder} /></div>
          </div>
          <div className="row" style={{ marginTop: 20 }}>
            {c.state === "IN_FORCE" && <button className="btn" onClick={() => nav(`/file/${c.id}`)} data-testid="file-case-cta">File a case under this charter</button>}
            <Link className="btn secondary" to={`/case-law?charter=${c.id}`}>Case law & bench preview</Link>
          </div>
        </div>
      </div>

      {c.state === "DRAFT" && mine && <FounderPanel c={c} />}
      {c.state === "DRAFT" && !mine && <div className="notice info" style={{ marginTop: 22 }}><b>This charter is still a draft.</b> Only its founder can add articles and ratify it. Cases can be filed once it is in force.{c.review && <p className="small u" dir="auto">Last review: {c.review}</p>}</div>}
      {c.state === "IN_FORCE" && c.review && <p className="small muted" style={{ marginTop: 18 }}>Drafting review: <em className="u" dir="auto">{c.review}</em></p>}

      <div style={{ marginTop: 30 }}>
        <Tabs value={tab} onChange={(t) => { setTab(t); setPg(0); }} items={[{ id: "articles", label: `Articles (${c.articles.length})` }, { id: "cases", label: `Cases (${c.cases})` }, { id: "law", label: `Case law (${c.precedents})` }]} />
        {tab === "articles" && (c.articles.length === 0 ? <Empty title="No articles yet">{mine ? "Use the founder's desk above to write the first one." : "The founder has not written any articles."}</Empty> : (
          <ol className="articles">
            {c.articles.map((a, i) => (
              <li key={i} id={`article-${i + 1}`}><span className="sect">§{i + 1}</span><p className="read u" dir="auto">{a}</p></li>
            ))}
          </ol>
        ))}
        {tab === "cases" && (cases.loading ? <Loading small /> : cases.error && !cases.data ? <ErrorBox error={cases.error} onRetry={cases.reload} /> :
          !cases.data?.length ? <Empty title="No cases yet" action={c.state === "IN_FORCE" ? <Link className="btn" to={`/file/${c.id}`}>File the first case</Link> : undefined}>Nobody has brought a claim under this charter.</Empty> :
            <><div className="grid g2">{cases.data.map((x) => <CaseCard key={x.id} c={x} />)}</div><Pager page={pg} hasMore={cases.data.length === LIMITS.pageSize} onPrev={() => setPg(pg - 1)} onNext={() => setPg(pg + 1)} /></>)}
        {tab === "law" && (law.loading ? <Loading small /> : law.error && !law.data ? <ErrorBox error={law.error} onRetry={law.reload} /> :
          !law.data?.length ? <Empty title="No precedent yet">A ruling becomes precedent only when its case is final and was contested. The first contested case to finalize starts the charter's case law.</Empty> :
            <><div className="stack">{law.data.map((p) => <PrecedentView key={p.case} p={p} charterId={c.id} />)}</div><Pager page={pg} hasMore={law.data.length === LIMITS.pageSize} onPrev={() => setPg(pg - 1)} onNext={() => setPg(pg + 1)} /></>)}
      </div>
    </div>
  );
}
