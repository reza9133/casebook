import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mark } from "../components/Logo";
import { Gate, useCanWrite } from "../components/Gate";
import { LIMITS } from "../config";
import { fmtWindow, gen, parseUnits, cleanPreview } from "../lib/format";
import { useTx } from "../state/tx";
import { useWallet } from "../state/wallet";
import { useChain } from "../state/chain";
import { Ornament } from "../components/ui";

const UNITS = [{ id: "m", label: "minutes", s: 60 }, { id: "h", label: "hours", s: 3600 }, { id: "d", label: "days", s: 86400 }];

function WindowField({ label, hint, amount, unit, setAmount, setUnit }: { label: string; hint: string; amount: string; unit: string; setAmount(v: string): void; setUnit(v: string): void }) {
  const secs = Number(amount) * (UNITS.find((u) => u.id === unit)?.s ?? 1);
  const bad = !(Number.isFinite(secs) && secs >= LIMITS.minWindow && secs <= LIMITS.maxWindow && Number.isInteger(secs));
  return (
    <label className="field">
      <span className="lab">{label}<span className="hint">{hint}</span></span>
      <span className="input-group">
        <input className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select className="select" value={unit} onChange={(e) => setUnit(e.target.value)}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</select>
      </span>
      {bad && <span className="err">Between 60 seconds and 30 days, in whole seconds.</span>}
    </label>
  );
}

export default function CharterNew() {
  const nav = useNavigate();
  const tx = useTx();
  const { account } = useWallet();
  const { api } = useChain();
  const canWrite = useCanWrite();
  const [title, setTitle] = useState("");
  const [stake, setStake] = useState("0.5");
  const [aAmt, setAAmt] = useState("1"); const [aUnit, setAUnit] = useState("d");
  const [pAmt, setPAmt] = useState("12"); const [pUnit, setPUnit] = useState("h");

  const clean = cleanPreview(title);
  const stakeWei = useMemo(() => parseUnits(stake), [stake]);
  const stakeBad = stakeWei === null || stakeWei < LIMITS.minStake || stakeWei > LIMITS.maxStake;
  const titleBad = clean.length < LIMITS.title[0] || clean.length > LIMITS.title[1];
  const aSecs = Math.round(Number(aAmt) * (UNITS.find((u) => u.id === aUnit)!.s));
  const pSecs = Math.round(Number(pAmt) * (UNITS.find((u) => u.id === pUnit)!.s));
  const winBad = (s: number) => !(Number.isFinite(s) && s >= LIMITS.minWindow && s <= LIMITS.maxWindow);
  const invalid = titleBad || stakeBad || winBad(aSecs) || winBad(pSecs);

  const submit = async () => {
    if (invalid || stakeWei === null) return;
    const r = await tx.run({
      title: "Found a charter", method: "found_charter", args: [clean, stakeWei, aSecs, pSecs],
      intro: <>A new empty draft is created under your address. You add the articles next.</>,
    });
    if (r?.ok) {
      let id = typeof r.returned === "number" ? r.returned : -1;
      if (id < 0) {
        api.invalidate();
        const s = await api.stats();
        id = s.charters - 1;
        if (account) { const list = await api.charters(0, 5); const mine = list.find((c) => c.founder.toLowerCase() === account.toLowerCase()); if (mine) id = mine.id; }
      }
      nav(`/charters/${id}`);
    }
  };

  return (
    <div className="wrap page">
      <div className="page-head">
        <span className="kicker">Found a court</span>
        <h1>Found a charter</h1>
        <p className="lede">Choose a name, the stake each side must put up, and how long the other side has to answer and the loser has to appeal. Articles come next; the charter only comes into force when you ratify it, and then it can never change.</p>
      </div>
      <Gate what="found a charter" />
      <div className="split-form">
        <form className="sheet stack" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="field">
            <span className="lab">Title <span className="count">{clean.length}/{LIMITS.title[1]}</span></span>
            <input className="input" dir="auto" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Neighbourhood Tool-Share Covenant" maxLength={120} data-testid="charter-title" />
            {title && titleBad && <span className="err">Needs {LIMITS.title[0]} to {LIMITS.title[1]} characters.</span>}
          </label>
          <label className="field">
            <span className="lab">Stake per side <span className="hint">GEN, 0.001 to 1,000,000</span></span>
            <span className="input-group"><input className="input" inputMode="decimal" value={stake} onChange={(e) => setStake(e.target.value)} data-testid="charter-stake" /><span className="select" style={{ display: "grid", placeItems: "center", padding: "0 14px" }}>GEN</span></span>
            {stakeBad && <span className="err">Enter an amount between 0.001 and 1,000,000 GEN.</span>}
          </label>
          <div className="grid g2">
            <WindowField label="Answer window" hint="time to take the other side" amount={aAmt} unit={aUnit} setAmount={setAAmt} setUnit={setAUnit} />
            <WindowField label="Appeal window" hint="time for the loser to appeal" amount={pAmt} unit={pUnit} setAmount={setPAmt} setUnit={setPUnit} />
          </div>
          <div className="notice info small">
            <b>What this costs you.</b> Nothing but network fees. Founding a charter holds no stake. As founder you earn 5% of the losing stake in every decided case under it.
          </div>
          <div className="row">
            <button className="btn lg" type="submit" disabled={invalid || !canWrite || tx.busy} data-testid="charter-submit">Found the charter</button>
            {!canWrite && <span className="small muted">Connect a wallet on Studionet first.</span>}
          </div>
        </form>

        <div className="cover-wrap" aria-label="Preview of the charter's title page">
          <div className="book-cover">
            <Mark size={64} />
            <small>CHARTER · DRAFT</small>
            <h3 className="u" dir="auto">{clean || "Untitled charter"}</h3>
            <Ornament />
            <dl>
              <dt>Stake</dt><dd>{stakeWei !== null && !stakeBad ? gen(stakeWei) : "—"}</dd>
              <dt>Answer</dt><dd>{winBad(aSecs) ? "—" : fmtWindow(aSecs)}</dd>
              <dt>Appeal</dt><dd>{winBad(pSecs) ? "—" : fmtWindow(pSecs)}</dd>
              <dt>Appeal bond</dt><dd>{stakeWei !== null && !stakeBad ? gen(stakeWei * 2n) : "—"}</dd>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
