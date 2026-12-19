import { useState } from "react";
import { Link } from "react-router-dom";
import { CaseCard } from "../components/Cards";
import { Gate, useCanWrite } from "../components/Gate";
import { Address, Amount, Empty, ErrorBox, Loading, Pager } from "../components/ui";
import { LIMITS } from "../config";
import { gen } from "../lib/format";
import { useQuery } from "../state/chain";
import { useTx } from "../state/tx";
import { useWallet } from "../state/wallet";

export default function Account() {
  const w = useWallet();
  const tx = useTx();
  const canWrite = useCanWrite();
  const [page, setPage] = useState(0);
  const me = w.account;
  const credit = useQuery((api) => api.credit(me!), [me], { skip: !me, pollMs: 20000 });
  const mine = useQuery((api) => api.casesOf(me!, page * LIMITS.pageSize, LIMITS.pageSize), [me, page], { skip: !me });

  if (!me) return (
    <div className="wrap page">
      <div className="page-head"><span className="kicker">Your chambers</span><h1>My cases</h1><p className="lede">Every case you filed or answered, and the credit waiting for you to withdraw.</p></div>
      <Gate what="see your cases" />
      <Empty title="No wallet connected">Connect a wallet to list the cases you are party to and collect what you are owed.</Empty>
    </div>
  );

  return (
    <div className="wrap page">
      <div className="page-head"><span className="kicker">Your chambers</span><h1>My cases</h1><Address value={me} full /></div>
      <Gate what="withdraw" />
      <div className="grid g2" style={{ marginBottom: 34 }}>
        <section className="sheet credit-card">
          <small className="kicker">Credit waiting</small>
          <div className="big-amount" data-testid="credit">{credit.loading ? "…" : credit.data !== undefined ? gen(credit.data) : "—"}</div>
          <p className="small muted">Winnings, returned stakes and credited-back refusals accumulate here. Nothing is ever pushed to you; you pull it with one call.</p>
          <button className="btn lg brass" disabled={!canWrite || !credit.data || credit.data <= 0n || tx.busy} data-testid="withdraw"
            onClick={() => tx.run({ title: "Withdraw credit", method: "withdraw", args: [], intro: <>The whole credit of <b>{credit.data !== undefined ? gen(credit.data) : ""}</b> is paid to your wallet.</> })}>
            Withdraw {credit.data && credit.data > 0n ? gen(credit.data) : ""}
          </button>
        </section>
        <section className="sheet">
          <small className="kicker">Wallet</small>
          <div className="big-amount sm">{w.balance !== undefined ? gen(w.balance, 4) : "…"}</div>
          <p className="small muted">{w.active?.info.name} on {w.onStudionet ? "GenLayer Studionet" : `chain ${w.chainId}`}.</p>
          <div className="row"><Link className="btn secondary sm" to="/file">File a case</Link><button className="btn ghost sm" onClick={() => w.disconnect()}>Disconnect</button></div>
        </section>
      </div>
      <h2>Cases I am party to</h2>
      {mine.loading ? <Loading small /> : mine.error && !mine.data ? <ErrorBox error={mine.error} onRetry={mine.reload} /> :
        !mine.data?.length ? <Empty title="You are not party to any case yet" action={<Link className="btn" to="/docket">Browse the docket</Link>}>File a claim, or answer one on the docket.</Empty> :
          <div className="grid g2">{mine.data.map((c) => <CaseCard key={c.id} c={c} />)}</div>}
      <Pager page={page} hasMore={(mine.data?.length ?? 0) === LIMITS.pageSize} onPrev={() => setPage(page - 1)} onNext={() => setPage(page + 1)} />
      <p className="small muted" style={{ marginTop: 24 }}>Total held by all cases right now: see <Link to="/ledger">the ledger</Link>. Amounts: <Amount wei="1000000000000000000" /> = 1 GEN.</p>
    </div>
  );
}
