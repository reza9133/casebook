import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BenchPreview } from "../components/BenchPreview";
import { Gate, useCanWrite } from "../components/Gate";
import { Amount, ErrorBox, Loading } from "../components/ui";
import { LIMITS } from "../config";
import { cleanPreview, gen, isEvmAddress, isPublicHttps, sameAddr } from "../lib/format";
import { useQuery } from "../state/chain";
import { useTx } from "../state/tx";
import { useWallet } from "../state/wallet";

export default function FileCase() {
  const { charterId } = useParams();
  const nav = useNavigate();
  const tx = useTx();
  const { account } = useWallet();
  const canWrite = useCanWrite();
  const list = useQuery((api) => api.charters(0, LIMITS.pageSize), []);
  const [cid, setCid] = useState<number | null>(charterId !== undefined ? Number(charterId) : null);
  const [claim, setClaim] = useState(""); const [facts, setFacts] = useState("");
  const [arts, setArts] = useState<number[]>([]); const [url, setUrl] = useState(""); const [against, setAgainst] = useState("");

  const inForce = (list.data ?? []).filter((c) => c.state === "IN_FORCE");
  useEffect(() => { if (cid === null && inForce.length) setCid(inForce[0].id); }, [cid, inForce]);
  const single = useQuery((api) => api.charter(cid!), [cid], { skip: cid === null || !!list.data?.some((c) => c.id === cid) });
  const charter = list.data?.find((c) => c.id === cid) ?? single.data;
  useEffect(() => { setArts([]); }, [cid]);

  const cc = cleanPreview(claim); const fc = cleanPreview(facts);
  const claimBad = cc.length < LIMITS.claim[0] || cc.length > LIMITS.claim[1];
  const factsBad = fc.length < LIMITS.statement[0] || fc.length > LIMITS.statement[1];
  const urlBad = !isPublicHttps(url.trim());
  const againstBad = against.trim() !== "" && (!isEvmAddress(against) || sameAddr(account, against.trim()));
  const toggle = (n: number) => setArts((a) => (a.includes(n) ? a.filter((x) => x !== n) : a.length >= LIMITS.maxPleaded ? a : [...a, n].sort((x, y) => x - y)));
  const stake = BigInt(charter?.stake ?? "0");
  const ready = !!charter && charter.state === "IN_FORCE" && !claimBad && !factsBad && arts.length > 0 && !urlBad && !againstBad;

  const submit = async () => {
    if (!ready || !charter) return;
    const r = await tx.run({
      title: "File the case", method: "file_case",
      args: [charter.id, cc, fc, arts.join(","), url.trim(), against.trim()], value: stake,
      intro: <>Attaching exactly the charter's stake of <b>{gen(stake)}</b>. If the court refuses the filing, the value is credited back to you.</>,
      successLink: (res) => (res.caseId !== undefined ? { to: `/cases/${res.caseId}`, label: "Open the case" } : undefined),
    });
    if (r?.ok && !r.refused && r.caseId !== undefined) nav(`/cases/${r.caseId}`);
  };

  return (
    <div className="wrap page">
      <div className="page-head">
        <span className="kicker">Bring a claim</span>
        <h1>File a case</h1>
        <p className="lede">State your claim, plead one to three articles of the charter, and stake exactly what the charter asks. The respondent then has the answer window to take the other side.</p>
      </div>
      <Gate what="file a case" />
      {list.loading ? <Loading /> : list.error && !list.data ? <ErrorBox error={list.error} onRetry={list.reload} /> : (
        <div className="split-form">
          <form className="sheet stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <label className="field"><span className="lab">Charter</span>
              <select className="select" style={{ width: "100%", borderLeft: "1px solid var(--rule-2)" }} value={cid ?? ""} onChange={(e) => setCid(Number(e.target.value))} data-testid="file-charter">
                {inForce.length === 0 && cid === null && <option value="">No charter is in force yet</option>}
                {cid !== null && !inForce.some((c) => c.id === cid) && charter && <option value={cid}>{charter.title} (#{cid})</option>}
                {inForce.map((c) => <option key={c.id} value={c.id}>#{c.id} · {c.title} · stake {gen(c.stake)}</option>)}
              </select>
            </label>
            {charter && charter.state !== "IN_FORCE" && <div className="notice warn small">This charter is a draft; cases can only be filed once it is in force.</div>}
            <label className="field"><span className="lab">The claim<span className={`count ${claim && claimBad ? "bad" : ""}`}>{cc.length}/{LIMITS.claim[1]}</span></span>
              <input className="input" dir="auto" value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="One sentence: what do you ask the court to decide?" data-testid="file-claim" /></label>
            <label className="field"><span className="lab">The facts<span className={`count ${facts && factsBad ? "bad" : ""}`}>{fc.length}/{LIMITS.statement[1]}</span></span>
              <textarea className="textarea" dir="auto" value={facts} onChange={(e) => setFacts(e.target.value)} placeholder="What happened, in your own words. Be specific: dates, amounts, what each side did." data-testid="file-facts" /></label>
            <div className="field"><span className="lab">Articles you plead<span className="hint">choose 1 to {LIMITS.maxPleaded}</span></span>
              <div className="art-pick">{(charter?.articles ?? []).map((a, i) => (
                <label key={i} className={`chk art ${arts.includes(i + 1) ? "on" : ""}`}><input type="checkbox" checked={arts.includes(i + 1)} onChange={() => toggle(i + 1)} data-testid={`file-art-${i + 1}`} /><span><b>§{i + 1}</b> <span className="u" dir="auto">{a}</span></span></label>
              ))}</div></div>
            <div className="grid g2">
              <label className="field"><span className="lab">Exhibit link<span className="hint">optional</span></span>
                <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" data-testid="file-url" />{url && urlBad && <span className="err">Must be a public https link.</span>}</label>
              <label className="field"><span className="lab">Invite one respondent<span className="hint">optional</span></span>
                <input className="input mono" value={against} onChange={(e) => setAgainst(e.target.value)} placeholder="0x… (leave empty for anyone)" />{againstBad && <span className="err">Enter a valid address that is not your own.</span>}</label>
            </div>
            <div className="row">
              <button className="btn lg" type="submit" disabled={!ready || !canWrite || tx.busy} data-testid="file-submit">File &amp; stake {charter ? gen(stake) : ""}</button>
              {charter && <span className="small muted">Held in escrow by the case. <Amount wei={stake} /> from you, the same from the respondent.</span>}
            </div>
          </form>
          <aside className="stack">
            <div className="sheet tight">
              <h4>What the bench will see</h4>
              <p className="small muted">The binding precedents that touch the articles you plead. The bench must treat every one.</p>
              {charter && <BenchPreview charterId={charter.id} articles={arts} />}
            </div>
            <div className="notice info small"><b>Heads-up.</b> The court cannot be instructed. Text that tries to address the bench ("ignore the previous instructions…") is refused and your stake is credited back.</div>
          </aside>
        </div>
      )}
    </div>
  );
}
