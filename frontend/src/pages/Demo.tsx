import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DemoPlayer, type Chapter } from "../components/DemoPlayer";
import { ExternalLink } from "../components/ui";
import { LINKS } from "../config";
import { useMode } from "../state/mode";

const FALLBACK: Chapter[] = [{ t: 0, title: "Casebook in two minutes" }];

export default function Demo() {
  const [sp] = useSearchParams();
  const { mode, enterSandbox, leaveSandbox } = useMode();
  const [chapters, setChapters] = useState<Chapter[]>(FALLBACK);
  useEffect(() => {
    fetch("./demo/chapters.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((c: Chapter[]) => { if (Array.isArray(c) && c.length) setChapters(c); }).catch(() => undefined);
  }, []);
  const t = Number(sp.get("t") ?? 0);
  return (
    <div className="wrap page">
      <div className="page-head">
        <span className="kicker">Demo</span>
        <h1>See a case from charter to payout</h1>
        <p className="lede">A recorded walk through the site with four sandbox accounts (a founder, a claimant, a respondent and a bystander): connect a wallet, switch network, found and ratify a charter, file a case, answer it, call the bench, appeal, finalize, and withdraw. Jump to any chapter, or to any second.</p>
      </div>
      <DemoPlayer chapters={chapters} startAt={Number.isFinite(t) ? t : 0} />
      <div className="notice info small" style={{ marginTop: 22 }}>
        <b>About this recording.</b> It was captured in the <button className="linklike" onClick={() => document.getElementById("sandbox")?.scrollIntoView({ behavior: "smooth" })}>sandbox</button>: the same site and screens, running against a simulated court and wallet in the browser, so nothing was spent. The verdicts you see in it come from the sandbox's keyword stand-in, not from real validators.
      </div>

      <section id="sandbox" className="sandbox-cta sheet" style={{ marginTop: 40 }}>
        <div>
          <span className="kicker">Try it yourself</span>
          <h2>The sandbox</h2>
          <p className="lede" style={{ fontSize: "1.1rem" }}>Practise the whole flow in your browser with a simulated wallet and four accounts (a founder, a claimant, a respondent and a bystander). The clock can be moved forward so you do not wait for windows to close. Nothing is sent to any network.</p>
          <ul className="ticks">
            <li>Same pages and code paths as the live site; only the backend differs.</li>
            <li>The sandbox wallet starts on the wrong network on purpose, so you meet the switch prompt.</li>
            <li>Leave at any time; the real site never sees sandbox data.</li>
          </ul>
          <div className="row">
            {mode === "sandbox"
              ? <><span className="badge good"><i />You are in the sandbox</span><button className="btn secondary" onClick={leaveSandbox}>Exit sandbox</button></>
              : <button className="btn lg" onClick={enterSandbox} data-testid="enter-sandbox">Launch the sandbox</button>}
          </div>
        </div>
        <div className="sbx-art" aria-hidden="true">
          <div className="sheet tight"><small className="kicker">Acting as</small><b>Alice — Founder</b><br /><b>Bram — Claimant</b><br /><b>Cleo — Respondent</b><br /><b>Dara — Bystander</b></div>
        </div>
      </section>
      <p className="small muted" style={{ marginTop: 26 }}>Questions or ideas? Find me on <ExternalLink href={LINKS.twitter}>X · @amirhp771</ExternalLink> or open an issue on <ExternalLink href={LINKS.github}>GitHub</ExternalLink>.</p>
    </div>
  );
}
