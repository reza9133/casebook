import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CONTRACT_ADDRESS, LIMITS } from "../config";
import { CaseCard } from "../components/Cards";
import { Address, CountUp, Empty, ErrorBox, Loading, Ornament, Reveal, VerdictStamp } from "../components/ui";
import { ScalesSpinner } from "../components/Spinners";
import { useMode } from "../state/mode";
import { useQuery } from "../state/chain";
import type { Verdict } from "../lib/types";

const SAMPLE: { v: Verdict; holding: string; treat: [string, string][] }[] = [
  { v: "UPHELD", holding: "A borrower who returns a tool cracked by misuse must replace it within fourteen days.", treat: [["No. 3", "followed"], ["No. 1", "distinguished"]] },
  { v: "DENIED", holding: "A deposit that covers worn parts is not a fee for lending under article 2.", treat: [["No. 6", "followed"], ["No. 4", "not applicable"]] },
  { v: "UNSETTLED", holding: "", treat: [["No. 2", "distinguished"]] },
];

function RulingCard() {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % SAMPLE.length), 4600); return () => clearInterval(t); }, []);
  const s = SAMPLE[i];
  return (
    <div className="hero-stack" aria-hidden="true">
      <div className="hs-sheet s3" /><div className="hs-sheet s2" />
      <div className="hs-sheet s1">
        <div className="hs-top"><span>RULING · EXAMPLE</span><span>Art. §1 §3</span></div>
        <div className="hs-case u">Bram v. Cleo</div>
        <p className="hs-holding" key={`h${i}`}>{s.holding || "The bench finds the facts too evenly balanced to decide; both stakes return."}</p>
        <div className="hs-treat">
          <small>The bench answered to</small>
          {s.treat.map(([n, t]) => <span key={n} className={`hs-t ${t.replace(" ", "-")}`}>{n} · {t}</span>)}
        </div>
        <div className="hs-stamp"><VerdictStamp key={i} verdict={s.v} size="lg" /></div>
      </div>
    </div>
  );
}

const STEPS = [
  { n: "I", t: "A charter is written", d: "A founder drafts up to eight articles in plain language. The validators' models check them for contradictions, then the charter is sealed for good." },
  { n: "II", t: "A claim meets an answer", d: "Anyone may bring a claim under it by staking GEN. Anyone may take the other side by matching the stake, and both can attach a public page as an exhibit." },
  { n: "III", t: "The bench sits", d: "Each validator reads the charter, the facts, the exhibits and the precedents, and rules. Code rejects any ruling that ignores what the court has already said." },
  { n: "IV", t: "A ruling becomes law", d: "If it survives the appeal window, or an appeal confirms it, the ruling becomes precedent and the next bench must answer to it." },
];

export default function Home() {
  const { mode } = useMode();
  const stats = useQuery((api) => api.stats(), [], { pollMs: 20000 });
  const recent = useQuery(async (api) => { const s = await api.stats(); return api.recentCases(0, 3, s.cases); }, []);
  const s = stats.data;
  return (
    <>
      <section className="hero">
        <div className="hero-bg" aria-hidden="true">
          <svg className="hero-scales" viewBox="0 0 400 400" fill="none">
            <path className="draw" d="M200 330V70M140 340h120M70 110h260M70 110L35 210M70 110l35 100M330 110l-35 100M330 110l35 100M20 210h100c0 28-22 44-50 44s-50-16-50-44zM280 210h100c0 28-22 44-50 44s-50-16-50-44z" stroke="#a67c2e" strokeWidth="1.6" strokeLinecap="round" />
            <circle className="draw" cx="200" cy="52" r="18" stroke="#7a1f2b" strokeWidth="1.6" />
          </svg>
          {Array.from({ length: 16 }).map((_, i) => <i key={i} className="mote" style={{ left: `${(i * 61) % 100}%`, animationDelay: `${(i * 1.3) % 9}s`, animationDuration: `${12 + (i % 5) * 3}s` }} />)}
        </div>
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <span className="kicker">A common-law court on GenLayer</span>
            <h1>The court that <em>remembers</em>.</h1>
            <p className="lede">
              A bench of AI validators decides disputes under a charter anyone can write. What most "AI judge" contracts forget, Casebook enforces: once the court has ruled, the next bench must answer to that ruling, or the code throws its decision out.
            </p>
            <div className="row hero-cta">
              <Link className="btn lg" to="/docket">Open the docket</Link>
              <Link className="btn lg secondary" to="/charters/new">Found a charter</Link>
              <Link className="btn lg ghost" to="/demo">▶ Watch the demo</Link>
            </div>
            <div className="hero-meta small muted">
              <span>Deployed on Studionet</span><span aria-hidden="true">·</span>
              {mode === "sandbox" ? <span>sandbox court</span> : <Address value={CONTRACT_ADDRESS} />}
            </div>
          </div>
          <RulingCard />
        </div>
      </section>

      <section className="stats-strip">
        <div className="wrap">
          {stats.error && !s ? <ErrorBox error={stats.error} onRetry={stats.reload} /> : (
            <div className="stats-grid">
              {([["charters", "Charters"], ["cases", "Cases filed"], ["rulings", "Rulings"], ["appeals", "Appeals"], ["reversed", "Reversed"], ["overruled", "Precedents overruled"]] as const).map(([k, label]) => (
                <div key={k} className="stat">
                  <b>{s ? <CountUp value={s[k]} /> : <ScalesSpinner size={30} />}</b>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="wrap">
        <section className="band">
          <Reveal><span className="kicker">How a ruling is made</span><h2>Four movements, one memory</h2></Reveal>
          <div className="steps">
            {STEPS.map((st, i) => (
              <Reveal key={st.n} delay={i * 90}>
                <div className="step">
                  <span className="step-n">{st.n}</span>
                  <h4>{st.t}</h4>
                  <p>{st.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="band split">
          <Reveal>
            <span className="kicker">Stare decisis, enforced by code</span>
            <h2>The model proposes.<br />Plain code decides what a ruling may be.</h2>
            <p className="lede" style={{ fontSize: "1.1rem" }}>
              Every ruling must give each precedent in its docket a treatment: <b>followed</b>, <b>distinguished</b> or <b>not applicable</b>. A precedent resting on an article either party pleaded, or one the ruling itself relies on, can never be waved away as not applicable, so a bench cannot sidestep the law by leaving an article out of its citations or by citing one nobody pleaded.
            </p>
            <ul className="ticks">
              <li>Same code checks the leader's ruling and each validator's own.</li>
              <li>A second model call audits that the holding is faithful and no broader than the facts.</li>
              <li>Validators agree only if verdict, exhibit flags, and the overruled and followed precedents match.</li>
            </ul>
            <Link className="btn secondary" to="/docs/stare-decisis">Read the seven rules →</Link>
          </Reveal>
          <Reveal delay={120}>
            <div className="sheet docket-demo">
              <div className="sheet-title"><h4>What a bench is shown</h4><span className="badge info"><i />docket_for(1, "1,3")</span></div>
              {[["No. 3", "UPHELD", "§1 §3", "Misuse that cracks a borrowed tool must be repaired or replaced within fourteen days."], ["No. 1", "DENIED", "§1 §4", "Wear visible in the hand-over photographs is not damage by the borrower."]].map(([n, v, a, h], i) => (
                <div key={n} className="dd-row" style={{ animationDelay: `${i * 0.25}s` }}>
                  <div className="row" style={{ justifyContent: "space-between" }}><b>{n}</b><span className="chip">{a}</span><VerdictStamp verdict={v as Verdict} size="sm" animate={false} /></div>
                  <p className="u">{h}</p>
                  <div className="dd-arrow">↳ the new ruling must treat this</div>
                </div>
              ))}
            </div>
          </Reveal>
        </section>

        <section className="band">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
            <Reveal><span className="kicker">Latest on the docket</span><h2>Cases before the court</h2></Reveal>
            <Link className="btn secondary sm" to="/docket">Whole docket →</Link>
          </div>
          {recent.loading ? <Loading /> : recent.error && !recent.data ? <ErrorBox error={recent.error} onRetry={recent.reload} /> :
            recent.data && recent.data.length ? <div className="grid g3" style={{ marginTop: 22 }}>{recent.data.map((c) => <CaseCard key={c.id} c={c} />)}</div>
              : <Empty title="The docket is empty" action={<Link className="btn" to="/file">File the first case</Link>}>No case has been filed yet. Found a charter, then bring a claim under it.</Empty>}
        </section>

        <Ornament label="the books" />
        <section className="band money">
          <Reveal>
            <span className="kicker">Money, in one table</span>
            <h2>Nothing else moves value</h2>
            <p className="lede" style={{ fontSize: "1.1rem" }}>Each charter fixes one stake. Winners collect both stakes minus 5% of the loser's stake, paid to the charter's founder. Every payout is a credit you withdraw yourself, and the books must always balance.</p>
          </Reveal>
          <Reveal delay={100}>
            <div className="sheet">
              <table className="tbl">
                <tbody>
                  <tr><td>File a claim · answer it</td><td>exactly <b>1 × stake</b> each</td></tr>
                  <tr><td>Verdict upheld / denied</td><td>winner gets <b>2 × stake − 5%</b> of the loser's</td></tr>
                  <tr><td>Verdict unsettled</td><td>both stakes return, no fee</td></tr>
                  <tr><td>Appeal bond</td><td><b>{LIMITS.appealMultiple} × stake</b>, back if the verdict changes</td></tr>
                  <tr><td>A refused call</td><td>never reverts: value is credited back</td></tr>
                </tbody>
              </table>
              <Link to="/docs/money" className="small">Try the payout calculator →</Link>
            </div>
          </Reveal>
        </section>
      </div>
    </>
  );
}
