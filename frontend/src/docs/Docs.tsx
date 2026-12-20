import { useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { CHAIN, CONTRACT_ADDRESS, LIMITS, LINKS } from "../config";
import { CopyButton, ExternalLink } from "../components/ui";
import { fmtWindow, gen, parseUnits } from "../lib/format";
import { CHAIN_PARAMS } from "../lib/wallet/eip6963";
import { LifecycleDiagram } from "./Lifecycle";
import { METHODS, STANCE_RULES, type MethodSpec } from "./spec";

const Code = ({ children, copy = true }: { children: string; copy?: boolean }) => (
  <div className="codeblock">{copy && <span className="cb-copy"><CopyButton text={children} label="Copy code" /></span>}<pre><code>{children}</code></pre></div>
);

function Calculator() {
  const [stake, setStake] = useState("1");
  const [verdict, setVerdict] = useState<"UPHELD" | "UNSETTLED">("UPHELD");
  const [appeal, setAppeal] = useState(false);
  const wei = parseUnits(stake);
  if (wei === null || wei <= 0n) return <div className="sheet tight calc"><label className="field"><span className="lab">Stake per side (GEN)</span><input className="input" value={stake} onChange={(e) => setStake(e.target.value)} /></label><p className="err small">Enter a number.</p></div>;
  const fee = (wei * BigInt(LIMITS.founderFeeBps)) / 10000n;
  const bond = wei * 2n;
  return (
    <div className="sheet tight calc" data-testid="calc">
      <div className="grid g2">
        <label className="field"><span className="lab">Stake per side (GEN)</span><input className="input" inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} /></label>
        <label className="field"><span className="lab">Verdict</span><select className="select" style={{ width: "100%", borderLeft: "1px solid var(--rule-2)" }} value={verdict} onChange={(e) => setVerdict(e.target.value as "UPHELD" | "UNSETTLED")}><option value="UPHELD">Decided (winner and loser)</option><option value="UNSETTLED">Unsettled</option></select></label>
      </div>
      <label className="chk" style={{ margin: "6px 0 12px" }}><input type="checkbox" checked={appeal} onChange={(e) => setAppeal(e.target.checked)} /><span>The loser appealed and the verdict was <b>reversed</b></span></label>
      <table className="tbl"><tbody>
        <tr><td>Each side puts up</td><td><b>{gen(wei)}</b></td></tr>
        {verdict === "UPHELD" ? <>
          <tr><td>Winner receives</td><td><b>{gen(wei * 2n - fee)}</b></td></tr>
          <tr><td>Founder's fee (5% of the loser's stake)</td><td>{gen(fee)}</td></tr>
          <tr><td>Loser receives</td><td>0</td></tr></> : <>
          <tr><td>Each side receives</td><td><b>{gen(wei)}</b> back</td></tr>
          <tr><td>Founder's fee</td><td>0</td></tr></>}
        {appeal && <tr><td>Appeal bond (2× stake)</td><td>{gen(bond)} — {verdict === "UPHELD" ? "returned to the appellant, since the verdict changed" : "goes to the other side if the verdict is confirmed"}</td></tr>}
      </tbody></table>
    </div>
  );
}

const group = (g: MethodSpec["group"]) => METHODS.filter((m) => m.group === g);

function MethodCard({ m }: { m: MethodSpec }) {
  return (
    <article className="method" id={`m-${m.name}`}>
      <header>
        <code className="m-name">{m.name}</code>
        <span className={`badge ${m.kind === "view" ? "info" : m.kind === "payable" ? "warn" : "mute"}`}><i />{m.kind === "view" ? "view" : m.kind === "payable" ? "write · payable" : "write"}</span>
        {m.ai && <span className="badge bad"><i />runs the validators' models</span>}
      </header>
      <p>{m.summary}</p>
      {m.params.length > 0 && <table className="tbl small"><thead><tr><th>Parameter</th><th>Type</th><th>Notes</th></tr></thead><tbody>{m.params.map((p) => <tr key={p.name}><td><code>{p.name}</code></td><td><code>{p.type}</code></td><td>{p.note}</td></tr>)}</tbody></table>}
      <p className="small muted"><b>Caller:</b> {m.who} · <b>Returns:</b> {m.returns}</p>
      {m.notes && <ul className="small">{m.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    </article>
  );
}

interface Section { id: string; title: string; body: ReactNode }

const SECTIONS: Section[] = [
  { id: "introduction", title: "Introduction", body: (<>
    <p className="lede">Casebook is a court you can run on a blockchain. A <b>charter</b> is its written law, a <b>bench</b> of GenLayer validators (each with its own language model) decides disputes under it, and plain contract code makes sure the bench answers to everything the court has already decided.</p>
    <h3>Why it exists</h3>
    <p>Most "AI judge" contracts put a fresh question to a model every time. The same facts can then get different answers on different days, and nobody can point to what the court <em>has said</em>. Casebook adds memory. A ruling that survives the appeal window becomes a binding <b>precedent</b>. Every later bench is handed the relevant precedents and the contract refuses any ruling that does not deal with them.</p>
    <h3>What you can do here</h3>
    <ul>
      <li><b>Found a charter</b> for any small community: a tool-lending circle, an open-source project, a book club.</li>
      <li><b>File a claim</b> under it, or <b>answer</b> one, by staking GEN.</li>
      <li><b>Call the bench</b>, read the ruling and how it treated precedent, <b>appeal</b> if you lost, and <b>withdraw</b> your winnings.</li>
      <li>Read the court's <b>case law</b> and the <b>books</b>, with no wallet at all.</li>
    </ul>
    <div className="notice info"><b>Studionet is a test network.</b> The GEN you stake here has no monetary value. Use the <Link to="/demo#sandbox">sandbox</Link> to practise without any network.</div>
  </>) },
  { id: "quick-start", title: "Quick start", body: (<>
    <ol className="how">
      <li><b>Connect a wallet.</b> Click <em>Connect wallet</em>. Casebook lists every wallet your browser announces through EIP-6963; pick one and approve.</li>
      <li><b>Switch network.</b> If your wallet is on another chain, a banner appears. One click asks the wallet to add and switch to <b>{CHAIN.name}</b> (chain {CHAIN.id}).</li>
      <li><b>Get test GEN.</b> Fund your address with test GEN on Studionet (the GenLayer docs describe the current way to do that).</li>
      <li><b>Found a charter</b> on <Link to="/charters/new">Charters → Found a charter</Link>, add articles, then <b>ratify</b>. The validators' models review it; this takes a minute or more.</li>
      <li><b>File a case</b> under the charter. Plead 1–3 articles and stake exactly what the charter asks.</li>
      <li>A second account <b>answers</b>, matching the stake. Anyone can then <b>call the bench</b>.</li>
      <li>After the appeal window anyone can <b>finalize</b>. Winners <b>withdraw</b> on <Link to="/account">My cases</Link>.</li>
    </ol>
    <p>The <Link to="/demo">video demo</Link> walks through exactly this with two accounts.</p>
  </>) },
  { id: "concepts", title: "Core concepts", body: (<>
    <dl className="defs">
      <dt>Charter</dt><dd>The written law of one court: a title, up to eight articles, one stake, an answer window and an appeal window. It starts as a <em>draft</em>, editable by its founder, and becomes <em>in force</em> when ratified. From then on it never changes. To change the rules, found a new charter.</dd>
      <dt>Article</dt><dd>One rule in plain language, 12–280 characters. Cases plead articles by number, like <code>1,3</code>.</dd>
      <dt>Case</dt><dd>A claim by a <em>claimant</em> against a <em>respondent</em>, with facts, pleaded articles and an optional public web page as an exhibit.</dd>
      <dt>Bench</dt><dd>The panel of GenLayer validators that rules on a case. Each reads the charter, the facts, both statements, the exhibits (read once and sealed at the first hearing) and the precedents.</dd>
      <dt>Verdict</dt><dd><b>Upheld</b> (the claim succeeds), <b>denied</b> (it fails) or <b>unsettled</b> (too evenly balanced; both stakes return).</dd>
      <dt>Holding</dt><dd>One sentence stating the rule the ruling applies. It is what later benches read.</dd>
      <dt>Precedent</dt><dd>A decided, contested ruling that survived the appeal window or was confirmed on appeal. It is <em>binding</em> until an appeal bench <em>overrules</em> it.</dd>
      <dt>Docket</dt><dd>The up-to-five binding precedents a bench is shown, those under the pleaded articles first.</dd>
      <dt>Treatment</dt><dd>What a ruling says about each precedent it was shown: <em>followed</em>, <em>distinguished</em>, <em>not applicable</em> or (appeal only) <em>overruled</em>.</dd>
      <dt>Credit</dt><dd>Money the court owes you. Nothing is pushed to wallets; you pull your credit with <code>withdraw</code>.</dd>
    </dl>
  </>) },
  { id: "lifecycle", title: "Lifecycle of a case", body: (<>
    <p>A case moves forward only. Every exit returns the money, so a bench that never reaches agreement cannot lock funds.</p>
    <LifecycleDiagram />
    <table className="tbl">
      <thead><tr><th>State</th><th>Meaning</th><th>What can happen next</th></tr></thead>
      <tbody>
        <tr><td><b>OPEN</b></td><td>Filed, waiting for an answer</td><td>Answered (by anyone but the claimant, or by the invited respondent) · dropped by the claimant · after the answer window, an advisory <code>hear</code></td></tr>
        <tr><td><b>ANSWERED</b></td><td>Both sides have staked</td><td><code>hear</code> by anyone · <code>expire</code> after 3 days without a ruling (both stakes back, case void)</td></tr>
        <tr><td><b>RULED</b></td><td>First ruling entered</td><td>Appeal by the side that did not win (either, if unsettled) · <code>finalize</code> after the appeal window</td></tr>
        <tr><td><b>APPEALED</b></td><td>Bond posted</td><td><code>hear_appeal</code> by anyone · <code>expire</code> after 3 days (bond back, first ruling stands)</td></tr>
        <tr><td><b>FINAL</b></td><td>Paid out</td><td>If contested and decided it may now be precedent</td></tr>
        <tr><td><b>VOID</b></td><td>Dropped or expired</td><td>Money already credited back</td></tr>
      </tbody>
    </table>
    <p>Only <b>contested</b> cases create precedent, so a lone claimant cannot plant law by asking an unanswered question. An unanswered claim gets an <em>advisory ruling</em> and its stake back.</p>
  </>) },
  { id: "money", title: "Money & fees", body: (<>
    <p>Each charter fixes one <code>stake</code>. Nothing else moves value.</p>
    <table className="tbl">
      <thead><tr><th>Event</th><th>Effect</th></tr></thead>
      <tbody>
        <tr><td><code>file_case</code>, <code>answer_case</code></td><td>Exactly one stake each, held by the case.</td></tr>
        <tr><td>Verdict upheld / denied</td><td>The winner receives both stakes minus <b>5% of the loser's stake</b>, which goes to the charter's founder.</td></tr>
        <tr><td>Verdict unsettled, or an unheard case expires</td><td>Each side gets its stake back. No fee.</td></tr>
        <tr><td>Appeal</td><td>A bond of <b>2× stake</b>. If the verdict changes it returns to the appellant; if it is confirmed it goes to the other side.</td></tr>
        <tr><td>Unanswered claim, <code>drop_case</code></td><td>The stake returns to the claimant.</td></tr>
      </tbody>
    </table>
    <h3>Payout calculator</h3>
    <Calculator />
    <h3>Refused calls never strand money</h3>
    <p>A payable call that reverts can leave its value stranded. So <code>file_case</code>, <code>answer_case</code> and <code>appeal</code> never revert when value is attached. A refused call (wrong stake, bad text, closed window, wrong side) returns normally with <code>{"{"}"ok": false, "error": …{"}"}</code>, books the value as a credit to you and counts in <code>stats().refused</code>. This site shows you that case plainly and points you to <b>Withdraw</b>.</p>
    <h3>Network fees</h3>
    <p>On top of the stake, each transaction pays Studionet fees. Calls that run the validators' models (<code>ratify</code>, <code>hear</code>, <code>hear_appeal</code>) are sent with an execution budget of {gen(10n ** 17n)} per consensus round so the models have room to run; the others use the SDK's default fees. The wallet shows the total before you confirm.</p>
    <h3>The books</h3>
    <p>The <Link to="/ledger">Ledger</Link> page reads <code>solvency()</code>: everything ever deposited equals everything withdrawn, plus everything owed, plus everything held by live cases.</p>
  </>) },
  { id: "stare-decisis", title: "Stare decisis, in code", body: (<>
    <p>The models are not a feature next to a ledger. Every state change that matters passes through them, and every output is constrained by code before it can change anything.</p>
    <table className="tbl">
      <thead><tr><th>Where</th><th>What the validators' models do</th><th>What code does around it</th></tr></thead>
      <tbody>
        <tr><td><code>ratify</code></td><td>Review the charter for two articles that flatly contradict each other.</td><td>Founder only; the charter is frozen afterwards; a clash names the two articles.</td></tr>
        <tr><td><code>hear</code></td><td>Sit as the bench: weigh the facts, both statements and the exhibits; rule; cite articles; treat each precedent; write a holding.</td><td>Fixes the docket, the reply shape and the rules below; settles the money.</td></tr>
        <tr><td>every ruling</td><td>Each validator audits the text that would become law: faithful to the verdict, no broader than the facts, every distinction names a real difference.</td><td>A ruling is accepted only if it also passes the audit of the majority.</td></tr>
        <tr><td><code>hear_appeal</code></td><td>Re-decide with the grounds in hand and optionally overrule earlier precedent.</td><td>Overruling needs the opposite verdict and a reason; validators must agree on which precedent falls.</td></tr>
      </tbody>
    </table>
    <h3>What binds the bench</h3>
    <p>For every ruling, plain code checks the following (the same function runs for the leader and for each validator):</p>
    <ol className="rules">{STANCE_RULES.map((r) => <li key={r.t}><b>{r.t}.</b> {r.d}</li>)}</ol>
    <p>A reply that breaks a rule is never repaired by the contract: the leader gets one retry that quotes the problem, and after that the transaction fails and validators rotate.</p>
    <h3>Consensus design</h3>
    <p>Casebook uses <code>gl.vm.run_nondet(leader_fn, validator_fn)</code> with a custom equivalence principle. A validator does not compare prose. It rejects a leader result that breaks the rules, <b>re-hears the case itself</b> with its own model, agrees only if the verdict, the exhibit flags, the exact set of overruled precedents and the exact set of followed precedents match (and the two rulings cite a common article), and runs the audit on the leader's holding. Wording, the exact articles a ruling cites and "distinguished" versus "not applicable" may differ, because nothing that changes state depends on them: which precedents a bench is shown is decided by the articles the parties pleaded, and whether a ruling becomes law depends on the precedents it followed, which the validators agreed on exactly. A ruling's own citations only limit that ruling: a precedent resting on an article it cites cannot be set aside as not applicable.</p>
    <h4>Exhibits are sealed</h4>
    <p>At the first hearing the leader reads each exhibit page and every validator reads it too; they must find exactly the same text (the first 2,000 characters of the visible text) or there is no consensus. That text is stored with the case (see <code>exhibits_of</code>). Every later hearing, the appeal included, judges the stored text and never fetches the page again, so a page that is edited or taken down after the first ruling cannot change what the appeal bench sees. Use a stable, static page: if validators cannot agree on its text, the hearing fails and after three days anyone may <code>expire</code> the case.</p>
    <h3>Limits worth knowing</h3>
    <ul>
      <li><b>Law does not cascade.</b> Overruling a precedent does not overrule rulings that followed it; they stay binding until an appeal bench with them in its docket overrules them.</li>
      <li><b>Docket size.</b> A bench sees at most 5 precedents from the newest 40 entries of a charter's case law. Use <Link to="/case-law">Case law → Bench preview</Link> to see exactly what a bench would be shown.</li>
      <li><b>Precedent farming</b> costs the 5% founder fee and fees, and holdings are audited. Founders who want more protection can set a larger stake.</li>
    </ul>
  </>) },
  { id: "contract-reference", title: "Contract reference", body: (<>
    <p>All methods of the contract at <code className="u">{CONTRACT_ADDRESS}</code>. Integers that are amounts are in <b>wei</b> (1 GEN = 10<sup>18</sup> wei). Lists are newest first and capped at {LIMITS.pageSize} per page.</p>
    {(["Charters", "Cases", "Hearings", "Money", "Views"] as const).map((g) => (
      <div key={g}><h3>{g}</h3>{group(g).map((m) => <MethodCard key={m.name} m={m} />)}</div>
    ))}
  </>) },
  { id: "data-shapes", title: "Data shapes", body: (<>
    <p>Views return JSON strings. These are the shapes this site reads.</p>
    <h4>Charter</h4>
    <Code>{`{ "id": 0, "founder": "0x…", "title": "…", "stake": "500000000000000000", "appeal_bond": "1000000000000000000",
  "answer_window": 43200, "appeal_window": 21600, "state": "IN_FORCE", "created": 1765900000, "ratified": 1765900100,
  "review": "…", "articles": ["…", "…"], "cases": 3, "precedents": 2 }`}</Code>
    <h4>Case</h4>
    <Code>{`{ "id": 0, "charter": 0, "claimant": "0x…", "respondent": "0x…", "invited": "0x000…", "state": "FINAL",
  "claim": "…", "facts": "…", "claim_articles": [1, 3], "claim_url": "https://…",
  "answer": "…", "answer_articles": [1, 4], "answer_url": "", "appellant": "0x000…", "grounds": "",
  "filed_at": 0, "answer_by": 0, "answered_at": 0, "appeal_by": 0, "appealed_at": 0, "closed_at": 0,
  "escrow": "0", "verdict": "DENIED", "outcome": "Final without appeal.", "precedent": "BINDING", "overruled_by": -1,
  "rulings": [ { "at": 0, "verdict": "DENIED", "articles": [1], "holding": "…", "reasoning": "…",
                 "precedents": [ { "id": 2, "treatment": "FOLLOWED" } ], "evidence": ["READ", "NONE"] } ] }`}</Code>
    <p className="small muted">Addresses of "nobody" are the zero address. <code>overruled_by</code> is <code>-1</code> when nothing overruled the case.</p>
  </>) },
  { id: "text-limits", title: "Text safety & limits", body: (<>
    <p>Everything a party writes is cleaned (hidden and direction-control characters removed, angle brackets turned into their full-width forms (＜ and ＞) so nothing can close a prompt tag and a comparison such as "late when ＞5 days" keeps its direction, Persian and Indic joiners kept) and checked against a narrow tripwire for text addressed to the machine ("ignore previous instructions", "reply only with UPHELD"). Ordinary advocacy ("please rule for me") passes. An exhibit page that talks to the bench is not admitted (flag <code>REJECTED</code>). The tripwire is not the defence: every validator judges independently and audits the result.</p>
    <table className="tbl">
      <thead><tr><th>Field</th><th>Limit</th></tr></thead>
      <tbody>
        <tr><td>Charter title</td><td>{LIMITS.title[0]}–{LIMITS.title[1]} characters</td></tr>
        <tr><td>Articles per charter · article text</td><td>up to {LIMITS.maxArticles} · {LIMITS.article[0]}–{LIMITS.article[1]} characters</td></tr>
        <tr><td>Stake</td><td>0.001 – 1,000,000 GEN</td></tr>
        <tr><td>Answer / appeal window</td><td>{fmtWindow(LIMITS.minWindow)} – {fmtWindow(LIMITS.maxWindow)}</td></tr>
        <tr><td>Claim</td><td>{LIMITS.claim[0]}–{LIMITS.claim[1]} characters</td></tr>
        <tr><td>Facts · statement</td><td>{LIMITS.statement[0]}–{LIMITS.statement[1]} characters</td></tr>
        <tr><td>Grounds of appeal</td><td>{LIMITS.grounds[0]}–{LIMITS.grounds[1]} characters</td></tr>
        <tr><td>Articles pleaded per side</td><td>1–{LIMITS.maxPleaded}, no duplicates</td></tr>
        <tr><td>Exhibit</td><td>public <code>https</code> page on a real domain: no IP literals, credentials, ports or private suffixes</td></tr>
        <tr><td>Hearing grace before <code>expire</code></td><td>3 days</td></tr>
      </tbody>
    </table>
    <p>The forms on this site check the same limits before you sign, so a refusal is rare. Text may be in any language; it is shown left-to-right or right-to-left automatically.</p>
  </>) },
  { id: "wallet", title: "Wallet & network", body: (<>
    <h3>EIP-6963 wallet discovery</h3>
    <p>Casebook does not guess which wallet you use and never reads <code>window.ethereum</code>. When the page loads it dispatches <code>eip6963:requestProvider</code>; every installed wallet answers with an <code>eip6963:announceProvider</code> event carrying its name, icon, reverse-DNS id and an EIP-1193 provider. The connect dialog lists them all, so several wallets can live side by side without fighting over a global.</p>
    <Code>{`window.addEventListener("eip6963:announceProvider", (e) => list.push(e.detail));
window.dispatchEvent(new Event("eip6963:requestProvider"));`}</Code>
    <h3>Connecting and disconnecting</h3>
    <ul>
      <li><b>Connect</b> calls <code>eth_requestAccounts</code> on the wallet you pick. Your choice is remembered, so a later visit reconnects silently with <code>eth_accounts</code> (no popup) as long as you did not disconnect.</li>
      <li><b>Disconnect</b> forgets the wallet here immediately and also asks the wallet to revoke this site's permission (<code>wallet_revokePermissions</code>), where the wallet supports it. EIP-1193 has no standard "disconnect" call, so some wallets keep the permission until you remove it in the wallet itself; the site is nevertheless disconnected.</li>
      <li>The site follows <code>accountsChanged</code>, <code>chainChanged</code> and <code>disconnect</code>, so switching account or network inside the wallet is reflected at once.</li>
    </ul>
    <h3>Switching to Studionet</h3>
    <p>If your wallet is on another chain, a banner reads <em>Wrong network</em> and write buttons explain what is missing. <b>Switch</b> calls <code>wallet_switchEthereumChain</code>; if the wallet does not know the chain yet (error 4902) it falls back to <code>wallet_addEthereumChain</code> with these parameters:</p>
    <table className="tbl small">
      <tbody>
        <tr><td>Network name</td><td>{CHAIN_PARAMS.chainName}</td></tr>
        <tr><td>Chain ID</td><td><code>{CHAIN.id}</code> ({CHAIN.hexId})</td></tr>
        <tr><td>Currency</td><td>{CHAIN.symbol} (18 decimals)</td></tr>
        <tr><td>RPC URL</td><td><code>{CHAIN.rpcUrl}</code></td></tr>
        <tr><td>Explorer</td><td><code>{CHAIN.explorer}</code></td></tr>
      </tbody>
    </table>
    <p>Reading the court never needs a wallet: the site reads through the Studionet RPC directly.</p>
  </>) },
  { id: "integration", title: "Using Casebook from code", body: (<>
    <h3>From another intelligent contract</h3>
    <Code>{`@gl.contract.interface
class CasebookReader:
    class View:
        def ruling_of(self, case_id: int) -> int: ...
    class Write:
        pass

verdict = CasebookReader(casebook_address).view().ruling_of(case_id)   # 1 = the claim was upheld`}</Code>
    <p><code>ruling_of</code> returns 0 for undecided or advisory cases, 1 upheld, 2 denied, 3 unsettled; only contested, final cases count.</p>
    <h3>From JavaScript</h3>
    <Code>{`import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const client = createClient({ chain: studionet });
const raw = await client.readContract({
  address: "${CONTRACT_ADDRESS}",
  functionName: "get_case",
  args: [0n],
});
const theCase = JSON.parse(raw);`}</Code>
    <p>Writes need <code>fees</code> on Studio v0.123: build them with <code>client.estimateTransactionFees()</code> (pass <code>{"{ executionBudgetPerRound }"}</code> for calls that run the models) and send the stake as <code>value</code>. <code>src/lib/chain/live.ts</code> is a worked example.</p>
  </>) },
  { id: "frontend", title: "This frontend", body: (<>
    <h3>Run it</h3>
    <Code>{`cd frontend
npm install
npm run dev          # http://localhost:5173
npm run build        # type-checks, then builds ./dist
npm test`}</Code>
    <h3>Configure it</h3>
    <p>Everything deployment-specific is in <code>src/config.ts</code> and can be overridden with environment variables at build time:</p>
    <table className="tbl small"><tbody>
      <tr><td><code>VITE_CASEBOOK_ADDRESS</code></td><td>contract address (default <code className="u">{CONTRACT_ADDRESS}</code>)</td></tr>
      <tr><td><code>VITE_RPC_URL</code></td><td>RPC endpoint (default <code>{CHAIN.rpcUrl}</code>)</td></tr>
      <tr><td><code>VITE_EXPLORER_URL</code></td><td>explorer base URL (default <code>{CHAIN.explorer}</code>)</td></tr>
    </tbody></table>
    <h3>Deploy on Cloudflare Pages</h3>
    <p>Set the root directory to <code>frontend</code>, the build command to <code>npm run build</code> and the output directory to <code>dist</code>. The router uses hash URLs, so no rewrite rules are needed (a <code>_redirects</code> file is included anyway). The demo video is served as static files, which Pages serves with HTTP range support, so seeking works from any second.</p>
    <h3>Sandbox mode</h3>
    <p>The sandbox is a clearly labelled, in-browser model of the contract with a simulated wallet. It exists so you can practise and so the demo video could be recorded without spending anything. It uses the same pages and the same code paths as the live mode; only the backend differs. Its bench is a keyword scorer, not real validators, so its verdicts mean nothing. Nothing in it touches the network.</p>
    <h3>Project layout</h3>
    <Code copy={false}>{`src/config.ts               address, chain, limits, links
src/lib/chain/live.ts       genlayer-js reads and signed writes
src/lib/chain/sim-court.ts  the sandbox's model of the contract
src/lib/wallet/eip6963.ts   wallet discovery, network switching
src/state/                  wallet, mode, chain queries, transactions
src/pages/                  one file per route
src/docs/                   this documentation`}</Code>
    <p>Source: <ExternalLink href={LINKS.github}>github.com/reza9133/casebook</ExternalLink>.</p>
  </>) },
  { id: "faq", title: "FAQ & troubleshooting", body: (<>
    <dl className="defs">
      <dt>The page shows "The court could not be reached".</dt><dd>The Studionet RPC did not answer. It is rate limited and occasionally slow; press <em>Try again</em>. Reads retry automatically.</dd>
      <dt>My wallet is not listed.</dt><dd>Only wallets that implement EIP-6963 announce themselves. Update the extension, reload the page, and make sure it is enabled for this site. Wallets that only inject <code>window.ethereum</code> are not offered on purpose.</dd>
      <dt>"Wrong network" will not go away.</dt><dd>Your wallet refused the switch or the add request. Add the network by hand with the parameters in <Link to="/docs/wallet">Wallet &amp; network</Link>.</dd>
      <dt>I filed a case and it says "refused".</dt><dd>Your stake was not lost: it is credited to you. Read the reason (often the stake, an article number or a link), then collect the credit on <Link to="/account">My cases</Link>.</dd>
      <dt>The hearing has been "deliberating" for minutes.</dt><dd>On Studionet the validators' models read the case, fetch exhibits and audit the result. Several minutes is normal. If validators cannot agree, nothing changes and you can call the bench again.</dd>
      <dt>The bench has been silent for days.</dt><dd>After three days anyone can <code>expire</code> the case: stakes (or the bond) are released.</dd>
      <dt>Why can't I appeal?</dt><dd>Only the side that did not win may appeal (either side after an unsettled verdict), inside the appeal window, with exactly twice the stake.</dd>
      <dt>Where is my money?</dt><dd>Open <Link to="/account">My cases</Link>: winnings and returned stakes wait there as credit until you press <em>Withdraw</em>.</dd>
    </dl>
  </>) },
  { id: "glossary", title: "Glossary", body: (<>
    <dl className="defs">
      <dt>Advisory ruling</dt><dd>A ruling on an unanswered claim. The stake returns, nothing becomes precedent.</dd>
      <dt>Bond</dt><dd>Twice the stake, posted to appeal.</dd>
      <dt>Distinguished</dt><dd>A precedent that applies on its face but rests on facts that differ in a way that matters; the bench states the difference.</dd>
      <dt>EIP-6963</dt><dd>The standard by which browser wallets announce themselves to a page.</dd>
      <dt>Equivalence principle</dt><dd>The rule by which GenLayer validators decide whether the leader's result is acceptable. Casebook's compares verdict, exhibit flags, overruled precedents and followed precedents.</dd>
      <dt>Intelligent contract</dt><dd>A GenLayer contract that can call language models and the web, with validators reaching consensus on the outcome.</dd>
      <dt>Overruled</dt><dd>A precedent that an appeal bench has struck from the binding law. It stays on the record.</dd>
      <dt>Stare decisis</dt><dd>"To stand by things decided": the principle that a court follows its own earlier rulings.</dd>
      <dt>Studionet</dt><dd>GenLayer's hosted test network used for development.</dd>
      <dt>Wei</dt><dd>The smallest unit of GEN: 10<sup>-18</sup> GEN.</dd>
    </dl>
  </>) },
];

export default function Docs() {
  const { section } = useParams();
  const idx = SECTIONS.findIndex((s) => s.id === section);
  const cur = useMemo(() => (idx >= 0 ? SECTIONS[idx] : null), [idx]);
  if (!section) return <Navigate to="/docs/introduction" replace />;
  if (!cur) return <Navigate to="/docs/introduction" replace />;
  const prev = SECTIONS[idx - 1]; const next = SECTIONS[idx + 1];
  return (
    <div className="wrap page docs">
      <aside className="docs-nav" aria-label="Documentation">
        <span className="kicker">Documentation</span>
        <nav>{SECTIONS.map((s, i) => (
          <Link key={s.id} to={`/docs/${s.id}`} className={s.id === cur.id ? "on" : ""}><em>{String(i + 1).padStart(2, "0")}</em>{s.title}</Link>
        ))}</nav>
        <div className="docs-side-links small">
          <ExternalLink href={LINKS.github}>Source on GitHub ↗</ExternalLink><br />
          <ExternalLink href={LINKS.explorerContract}>Contract on the explorer ↗</ExternalLink>
        </div>
      </aside>
      <article className="docs-body" key={cur.id}>
        <span className="kicker">{String(idx + 1).padStart(2, "0")} / {SECTIONS.length}</span>
        <h1>{cur.title}</h1>
        {cur.body}
        <div className="docs-pager">
          {prev ? <Link to={`/docs/${prev.id}`}>← {prev.title}</Link> : <span />}
          {next ? <Link to={`/docs/${next.id}`}>{next.title} →</Link> : <span />}
        </div>
      </article>
    </div>
  );
}
