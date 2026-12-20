# Casebook

**A common-law court on GenLayer. The bench is a panel of AI validators, and it is bound by its own past rulings.**

A founder writes a **charter** in plain language: up to eight articles. Anyone can bring a **claim** under it by staking GEN, and anyone can take the other side by matching the stake. The validators' models sit as the bench, read the charter, the facts and the exhibits, and rule. A contested ruling that survives (no appeal, or an appeal that confirms it) becomes **precedent**, and from then on the next bench has to answer to it.

That last part is the point of the project. Most "AI judge" contracts ask a model a fresh question every time, so the same facts can get different answers on different days. Casebook makes the court remember. The model proposes; plain code decides what a ruling may look like, and it refuses any ruling that relies on an article without dealing with what the court has already said under that article.

- Deployed target: **GenLayer Studionet** (Studio v0.123, Consensus v0.6, GenVM v0.4, runner `v0.6.0-rc16`).
- Contract: [`contracts/casebook.py`](contracts/casebook.py) (about 1,300 lines, no admin keys, no upgrade path).
- Verified here: 234 offline tests (Direct Mode against the real v0.4 SDK, randomized walks, static guards), and the live script rehearsed end to end on a local simulator. See [Verification](#verification) for exactly what that does and does not prove.

---

## How the AI is part of the machine

The models are not a feature next to a ledger. Every state change that matters passes through them, and every one of their outputs is constrained by code before it can change anything.

| Where | What the validators' models do | What code does around it |
| --- | --- | --- |
| `ratify` | Review the charter for two articles that flatly contradict each other. A charter only comes into force if the panel finds none. | Founder only; the charter is frozen afterwards; a clash names the two articles. |
| `hear` | Sit as the bench: weigh facts, both statements and the exhibits (read once and **sealed** at the first hearing); rule `UPHELD`, `DENIED` or `UNSETTLED`; cite articles; treat each precedent; write a one-sentence holding. | Fixes the docket, the reply shape and the rules below; settles the money. |
| every ruling | **Each validator audits the text that would become law**: a second model call that checks the holding is faithful to the verdict and no broader than the facts, and that every "distinction" names a real difference. | A ruling is accepted only if it also passes the audit of the majority. |
| `hear_appeal` | Sit as the appeal bench, re-decide with the grounds in hand, and optionally **overrule** earlier precedent. | Overruling needs the opposite verdict and a stated reason; all validators must agree on exactly which precedent falls. |

### What binds the bench

For every ruling, plain code checks (the same function runs for the leader and for each validator):

1. The verdict is one of `UPHELD`, `DENIED`, `UNSETTLED`. A decided verdict cites at least one real article and carries a holding of 20 to 240 characters; an unsettled one carries none.
2. The bench must give **every precedent in its docket a treatment**: `FOLLOWED`, `DISTINGUISHED` or `NOT_APPLICABLE` (and `OVERRULED` on appeal).
3. A precedent resting on an article that the ruling relies on **or that either party pleaded** cannot be `NOT_APPLICABLE`. The parties fix the second set, so a bench cannot step around a precedent by leaving its article out of the citation list.
4. `FOLLOWED` means the same verdict, enforced.
5. `DISTINGUISHED` and `OVERRULED` need a reason, and each validator's audit checks that the reason names a real difference.
6. `OVERRULED` (appeal only) needs the opposite, decided verdict.
7. Free text that later benches will read (holding, reasoning, reasons) may not address the bench.

A reply that breaks a rule is never repaired by the contract: the leader gets one retry that quotes the problem, and after that the transaction fails and validators rotate.

### Consensus design

Casebook uses `gl.vm.run_nondet(leader_fn, validator_fn)` with a custom equivalence principle. A validator does not compare prose. It

1. rejects the leader's result if it breaks the rules above,
2. at the first hearing **reads the exhibits itself and must find exactly the same text as the leader** (see below), then **re-hears the case itself** with its own model,
3. agrees only if the verdict, the exhibit flags (`NONE`, `READ`, `UNREADABLE`, `REJECTED`), the exact set of overruled precedents and the exact set of followed precedents match, and the two rulings cite at least one common article,
4. runs the audit above on the leader's holding.

Wording, reasoning, the exact articles a ruling cites and "distinguished" versus "not applicable" may differ between validators, because nothing that changes state depends on them: which precedents a bench is shown is decided by the articles the *parties* pleaded (never by what an earlier bench cited), and whether a ruling becomes law depends only on the precedents it followed, which the validators agreed on exactly. A ruling's own citation list only limits that ruling: the articles it relies on count as "in play" when its `NOT_APPLICABLE` treatments are checked (rule 3 above), and every validator applies that check to the leader's ruling and to its own.

**Exhibits are sealed.** At the first hearing the leader and every validator read each exhibit page and must find the same text (the first 2,000 characters of the visible text), or there is no consensus. That text is stored with the case (`exhibits_of`). Every later hearing, the appeal included, judges the stored text and never fetches the page again, so a page that is edited or removed after the first ruling cannot change what the appeal bench sees. An exhibit that was unreadable at the first hearing stays unreadable. Use a stable, static page: if validators cannot agree on its text the hearing fails, and after three days anyone may `expire` the case and both stakes return.

---

## Lifecycle

```
                       file_case (stake)               answer_case (stake)
 charter DRAFT ─ratify→ IN_FORCE ───────────→ OPEN ─────────────────────→ ANSWERED
 (AI drafting review)                          │ drop_case → VOID              │ hear (anyone)        │ expire after 3 days → VOID
                                               │ after the answer window:      ▼                      │ (both stakes back)
                                               │ hear → advisory ruling,    RULED ── appeal (loser, 2× stake) ──→ APPEALED
                                               ▼ FINAL (stake back,           │                                       │ hear_appeal
                                                 no precedent)                │ finalize after the appeal window      ▼
                                                                              ▼                                     FINAL
                                                                            FINAL ← expire after 3 days (bond back, first ruling stands, no precedent)
```

- A ruling becomes **law** only when its case is `FINAL` and contested, the verdict is decided, and nothing it followed has been overruled in the meantime.
- Only contested cases create precedent, so a lone claimant cannot plant law by asking an unanswered question. An unanswered claim gets an **advisory ruling** and its stake back.
- Everything has an exit. A bench that never reaches consensus cannot lock money: after three days anyone can `expire` the case.

## Money

Each charter fixes one `stake`. Nothing else moves value.

| Event | Effect |
| --- | --- |
| `file_case`, `answer_case` | exactly one stake each, held by the case |
| Verdict `UPHELD` / `DENIED` | winner receives both stakes minus **5% of the loser's stake**, which goes to the charter's founder |
| Verdict `UNSETTLED`, `expire` of an unheard case | each side gets its stake back, no fee |
| Appeal | bond of **2× stake**. If the verdict changes it returns to the appellant; if it is confirmed it goes to the other side |
| Unanswered claim, `drop_case` | stake returns to the claimant |

Payouts are credits that each account collects with `withdraw()` (pull payments). `solvency()` shows the books at any time: everything ever received equals everything withdrawn, owed, or held by live cases, and the tests check that identity after every step.

### A refused call never strands money

Reports from live networks say a payable call that reverts can leave its attached value inside the contract. So the three payable methods (`file_case`, `answer_case`, `appeal`) **never revert when value is attached**. A refused call (wrong stake, bad text, closed window, wrong side) returns normally with `{"ok": false, "error": ...}`, books the value as a credit to the sender and counts it in `stats().refused`. A static test enforces that these methods contain no `raise`. No model call ever shares a transaction with money.

---

## Interface

Writes (`gl.public.write`; the three payable ones are marked):

| Method | Who | Notes |
| --- | --- | --- |
| `found_charter(title, stake, answer_window, appeal_window)` | anyone | stake in wei (0.001 to 1,000,000 GEN), windows 60 s to 30 days |
| `add_article(charter_id, text)` / `amend_article(charter_id, number, text)` | founder, draft only | 12 to 280 characters, at most 8 articles |
| `ratify(charter_id)` | founder | AI drafting review; irreversible once in force |
| `file_case(charter_id, claim, facts, articles, evidence_url, against)` | anyone, **payable** | `articles` like `"1,3"` (1 to 3 pleaded); `evidence_url` optional public `https` page; `against` optional address allowed to answer |
| `answer_case(case_id, statement, articles, evidence_url)` | respondent, **payable** | before the answer window closes |
| `drop_case(case_id)` | claimant | only while unanswered |
| `hear(case_id)` | anyone | first ruling, or an advisory ruling if unanswered after the window |
| `appeal(case_id, grounds)` | losing side, **payable** | within the appeal window; either side if `UNSETTLED` |
| `hear_appeal(case_id)` | anyone | final |
| `finalize(case_id)` | anyone | after the appeal window |
| `expire(case_id)` | anyone | releases money from a silent bench after 3 days |
| `withdraw()` | anyone | pays the caller's credit |

Views (all return JSON strings unless noted): `stats`, `solvency`, `get_charter`, `list_charters(offset, limit)`, `get_case`, `exhibits_of(case_id)` (the sealed exhibit text), `list_cases(charter_id, offset, limit)`, `cases_of(address, offset, limit)`, `precedents_of(charter_id, offset, limit)`, `docket_for(charter_id, articles)` (exactly what a bench would be shown), `credit_of(address)`, and `ruling_of(case_id) -> int` for other contracts (0 undecided or advisory, 1 upheld, 2 denied, 3 unsettled; only contested `FINAL` cases count).

Lists are newest first and capped at 25 per page.

### Using a ruling from another contract

```python
@gl.contract.interface
class CasebookReader:
    class View:
        def ruling_of(self, case_id: int) -> int: ...
    class Write:
        pass

verdict = CasebookReader(casebook_address).view().ruling_of(case_id)   # 1 = the claim was upheld
```

## Text safety

Everything a party writes is cleaned (hidden and direction-control characters removed, ASCII angle brackets turned into the full-width forms `＜` and `＞` so nothing can close a prompt tag while a comparison such as "late when ＞5 days" keeps its direction, Persian and Indic joiners kept) and checked against a narrow tripwire for text addressed to the machine ("ignore previous instructions", "reply only with UPHELD", ...). Ordinary advocacy ("please rule for me") passes. An exhibit page that talks to the bench is **not admitted** (flag `REJECTED`). The tripwire is not the defence: every validator judges independently and audits the result. Exhibits must be public `https` pages on a real domain (no IP literals, credentials, ports or private suffixes).

---

## Quick start

```bash
git clone <your repo> && cd casebook
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

bash scripts/check.sh          # compile, genvm-lint, ABI schema, 234 tests (about 70 s)
```

`check.sh` downloads the GenVM runner `v0.6.0-rc16` on first use. The ABI is written to `abi/casebook.abi.json` (via the SDK itself, because `genvm-lint validate` cannot unpack v0.4 `.zip` runners).

### Rehearse the live run locally (optional, no network)

```bash
pip install "genlayer-test[sim]==0.30.0"
python tools/rehearsal_node.py &                    # local five-validator network with money added
RPC_URL=http://127.0.0.1:4000/api MIN_RPC_GAP_SECONDS=0 \
  QUICK_ANSWER_WINDOW=60 QUICK_APPEAL_WINDOW=60 python scripts/live_e2e.py
```

The rehearsal node adds what `glsim` leaves out (attached value, balances, outgoing transfers, a moving clock) and uses a keyword model. It proves the plumbing and the arithmetic, not how real models judge. Flags: `--reverse-appeals` (the appeal bench changes the verdict) and `--one-split` (the first hearing ends without consensus, so the retry path runs).

### Live run on Studionet

```bash
cp .env.example .env            # optional; the defaults target Studionet
bash scripts/run_live_e2e.sh                    # deploy a fresh contract and run everything
bash scripts/run_live_e2e.sh --deploy-only
bash scripts/run_live_e2e.sh --address 0x...    # reuse a deployed contract
```

In Codespaces run it detached so that a closed tab does not stop it: `nohup bash scripts/run_live_e2e.sh > reports/run.log 2>&1 &` then `tail -f reports/run.log`. Expect 10 to 25 minutes.

What the script does (four fresh accounts, funded through `sim_fundAccount`):

1. Preflight: chain id `61999`, `sim_getFeeConfig` (Studio v0.123 fee path).
2. Deploys, checks the receipt, extracts the address.
3. Founds three charters; the drafting review must ratify the coherent one and refuse the self-contradicting one.
4. Refused payments (wrong stake, steering text, short appeal bond) must succeed as transactions, credit the sender and open nothing.
5. Case A: contested, with an exhibit, finalized after the appeal window. Case B: heard with case A in its docket; checks that the bench dealt with it and that "followed" meant the same verdict. Case C: appeal, with the bond rule checked whichever way it goes. Case D: dropped. An unanswered claim: advisory ruling.
6. Works out from the verdicts it *reads* what every account must be owed, and compares that with `credit_of` after each stage. Never assumes a verdict.
7. Withdraws; checks the transaction, the cleared credit and the balance delta (`gained == credit - net_fee`, fee within 0.01 GEN).
8. Writes `reports/live-e2e-<timestamp>.json` and exits non-zero on any failed check.

Fees follow the Studio v0.123 rules: every write passes `fees=`; hearings and lifecycle calls use `estimate_transaction_fees` with an explicit execution budget (so the models are not run twice), and only `withdraw` (which emits a transfer) uses `estimate_transaction_fees_for_write` to include its message allocation. RPC calls are paced (`MIN_RPC_GAP_SECONDS`), reads retry on 429/502/503/504 and timeouts, and a transaction is never re-sent after an ambiguous failure. A hearing that ends without consensus changes nothing, so the script simply calls the bench again (up to three times).

---

## Verification

```
tests/test_static.py            runner header; only 3 payable methods; no `raise` in them; no model call next to money;
                                nondeterministic code cannot touch storage; v0.4 rules; full annotations
tests/direct/test_charters.py   founding, limits, drafting review, freezing, paging
tests/direct/test_cases.py      filing, answering, refusal credits, dropping, withdrawing, views, Persian text
tests/direct/test_hearing.py    rulings, advisory path, money, docket order, every stare decisis rule, exhibits, retry
tests/direct/test_appeals.py    who may appeal, bond rules, reversal, overruling, expiry
tests/direct/test_consensus.py  validator accepts/refuses: other verdicts, 21 forged leader results, failed audits
tests/direct/test_text.py       cleaning, steering hits and misses, URLs, hostile HTML, number parsing
tests/direct/test_fuzz.py       random walks over the whole interface (see below)
```

The random walks drive all 13 write methods (and the paging views) with a stand-in model that reads each prompt and answers from it (sometimes badly), so rulings, precedent and overruling happen by themselves. After every step they check: the ledger balances, escrow matches each case's state, states and precedent status only move forward, precedent counts match, a refused call changes nothing, and **a validator that sees the same prompts agrees with the leader**. Widen with `FUZZ_SEEDS`, `FUZZ_STEPS`, `FUZZ_SEED_BASE`.

**What is and is not proven.** The contract runs against the real GenVM v0.4 SDK (runner `v0.6.0-rc16`), pickling of the consensus closures is checked, and the live script's logic, receipts handling and money arithmetic were exercised against a local five-validator simulator. What no offline test can show is how the real models on Studionet will judge: their verdicts, how often validators disagree, and whether a given exhibit page is readable. The script is built so that nothing depends on a particular verdict; if a hearing keeps ending without consensus, the first thing to tune is the facts in `scripts/live_e2e.py` (make them less debatable) rather than the contract.

## Changes after review (December 2026)

A review of rejected submissions to the same programme showed four patterns that also applied here. All four are fixed in `contracts/casebook.py` and covered by tests that fail on the previous version.

| Problem | Fix |
| --- | --- |
| The articles a ruling cited only had to overlap between validators, but the stored list decided which precedents later benches were shown. | Which precedents a bench sees now depend only on the articles the **parties pleaded**. A ruling's own citation list never feeds a later docket; it only counts for that ruling, when its `NOT_APPLICABLE` treatments are checked (see the follow-up below). |
| Whether a ruling had *followed* a precedent was not compared between validators, yet it decides whether the ruling becomes law. | The exact set of followed precedents must match, like the verdict, the exhibit flags and the overruled set. |
| Cleaning turned `<` and `>` into `(` and `)`, so "late when >5 days" became ")5 days". | They become the full-width `＜` and `＞`: no ASCII bracket can close a prompt tag and the direction of a comparison is kept. |
| Every hearing re-fetched the exhibit pages, so a party could edit or remove a page after filing and block or steer the hearing and the appeal. | The first hearing reads each page once, validators must find exactly the same text, and the text is **sealed** with the case. Later hearings use the seal and never fetch. New view: `exhibits_of`. |

### Follow-up: articles a ruling relies on (December 2026)

A steward review of the first fix found a hole it had opened. A ruling could cite an article that neither party pleaded, mark a docketed precedent decided under that article `NOT_APPLICABLE`, and reach the opposite verdict with no distinction, because only the pleaded articles were checked. If validators accepted it, that verdict could settle both stakes and become binding law. The check is back to the union: a precedent resting on an article the ruling **cites** or that either party **pleaded** cannot be `NOT_APPLICABLE`, for `UPHELD` and `DENIED` alike. The prompt tells the bench the same rule. The docket, and what a ruling's citations are used for later, still depend only on the pleaded articles. Tests: `test_an_article_the_bench_relies_on_puts_its_precedent_in_play`, `test_a_contrary_verdict_under_a_cited_article_needs_a_distinction` and, at validator level, `test_a_leader_cannot_cite_an_unpleaded_article_and_set_its_precedent_aside` (all three fail on the previous version).

These changes alter the contract, so it was **deployed again**. The current revision, including the follow-up below, is live at `0x1dF4Bd8e2Eba289B8B554c2Ff4E1E9A0826c67CF` on Studionet ([explorer](https://explorer-studio.genlayer.com/address/0x1dF4Bd8e2Eba289B8B554c2Ff4E1E9A0826c67CF)) and the frontend points at it by default (`frontend/src/config.ts`, or `VITE_CASEBOOK_ADDRESS` to override). The live end-to-end run against that deployment passed 104/104 checks; the report is `reports/live-e2e-20261220-132008.md`.

## Design notes and limits

- **Exhibit pages must be static.** Validators must read the same text, so a page that shows different content to different requesters, or changes between reads, blocks the first hearing; the case can then only be released with `expire` after three days (both stakes return). Nobody can use a changed page to alter an appeal, because the appeal uses the sealed text.
- **What the exhibit seal covers.** The first 2,000 characters of the page's visible text. Put the decisive passage near the top.

- **Precedent farming.** A person with two wallets can stage a contested case and win their own stake back. It costs the 5% founder fee and tx fees, and the model still has to agree with their framing; holdings are audited to be no broader than the facts, and any later appeal bench can overrule bad law. Founders who want more protection can set a larger stake.
- **Law does not cascade.** Overruling a precedent does not automatically overrule rulings that followed it. They remain binding until an appeal bench with them in its docket overrules them. A ruling that *followed* a precedent which was overruled before it finalized does not become law.
- **Docket size.** A bench sees at most 5 precedents, chosen from the newest 40 entries of the charter's case law, those argued under the pleaded articles first (a precedent counts as argued under what its own parties pleaded). Old law can scroll out of view; `docket_for` shows exactly what a bench would see.
- **Charters are immutable once in force.** To change the rules, found a new charter.
- **Time** is the transaction timestamp. Windows are at least 60 seconds.
- **No fee to the bench, no admin.** Validators are paid by the network; the founder's 5% is the only protocol revenue, and it goes to the charter's founder.
- Cases can be filed against an invited respondent (`against`), otherwise anyone may answer first.

## Frontend

`frontend/` is a complete web app for the deployed contract (Vite, React, TypeScript, plain CSS): charters, docket, cases, case law, account, ledger, 14 documentation pages and a demo video with chapters.

- **Wallets**: hand-written EIP-6963 discovery (no `window.ethereum`), working connect and disconnect, a "wrong network" banner with a one-click switch to GenLayer Studionet (`wallet_switchEthereumChain`, falling back to `wallet_addEthereumChain`).
- **Chain access**: `genlayer-js` with the wallet's own provider; Studio fee estimation before every write; payable refusals are detected and explained (the stake is credited back).
- **Sandbox mode** (`?sandbox=1` or the button on the Demo page): an in-browser model of the contract with a simulated wallet, for trying the flow without a network. The bench there is a keyword stand-in, nothing is on-chain.

```
cd frontend
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (format, receipt decoding, contract model)
npm run build        # outputs frontend/dist
```

Deploy to Cloudflare Pages with root directory `frontend`, build command `npm run build`, output `dist`. The contract address, RPC and explorer can be overridden with the `VITE_*` variables in `frontend/.env.example`. `frontend/scripts/record-demo.cjs` and `encode-demo.sh` regenerate the demo video. The demo player needs HTTP range requests to jump to any second; if a host does not support them it downloads the video once and plays it from memory, so seeking and chapters work on any static host. Make sure `public/demo/casebook-demo.mp4` is committed (it is about 20 MB).

## Layout

```
contracts/casebook.py      the intelligent contract
abi/casebook.abi.json      generated by scripts/gen_abi.py
scripts/check.sh           every offline gate
scripts/gen_abi.py         schema from the exact Studionet runner
scripts/live_e2e.py        live end-to-end run          scripts/run_live_e2e.sh   its launcher
tools/rehearsal_node.py    local stand-in network for rehearsing the live run
tests/                     static guards and Direct Mode suites
requirements.txt  .env.example  pytest.ini
```

Versions (Studio v0.123 / GenVM v0.4): `genlayer-py==0.19.0`, `genlayer-test==0.30.0`, `genvm-linter==0.11.0`, runner `v0.6.0-rc16`, `GENVM_VERSION=v0.6.0-rc16`.
