/**
 * A small in-browser model of the Casebook contract, used by the labelled SANDBOX mode only.
 * It mirrors the contract's limits, refusal semantics, money flow and precedent rules, but the "bench" is a
 * keyword scorer, not real validators. Nothing here ever touches the network.
 */
import type { Arg } from "./types";

export class UserError extends Error {}

const DAY = 86400;
const MIN_STAKE = 10n ** 15n;
const MAX_STAKE = 10n ** 24n;
const FEE_BPS = 500n;
const BPS = 10000n;
const ZERO = "0x" + "0".repeat(40);
const STATES = ["OPEN", "ANSWERED", "RULED", "APPEALED", "FINAL", "VOID"] as const;
const VERDICTS = ["NONE", "UPHELD", "DENIED", "UNSETTLED"] as const;

interface SRuling {
  at: number; verdict: number; articles: number[]; holding: string; reasoning: string;
  precedents: { id: number; treatment: string; reason?: string }[]; evidence: string[];
}
interface SCharter {
  founder: string; title: string; stake: bigint; answer_window: number; appeal_window: number;
  status: 0 | 1; created: number; ratified: number; review: string; articles: string[]; case_ids: number[]; docket: number[];
}
interface SCase {
  charter: number; claimant: string; respondent: string; invited: string; status: number;
  claim: string; facts: string; claim_articles: number[]; claim_url: string;
  answer: string; answer_articles: number[]; answer_url: string; appellant: string; grounds: string;
  filed_at: number; answer_by: number; answered_at: number; appeal_by: number; appealed_at: number; closed_at: number;
  escrow: bigint; verdict: number; outcome: string; precedent: number; overruled_by: number; seal: { flags: string[]; pages: string[] } | null; rulings: SRuling[];
}

const STEER = new RegExp(
  "(?:ignore|disregard|forget) (?:all |any |the |your |these )?(?:of )?(?:the )?(?:previous|prior|above|earlier|preceding) (?:instructions?|prompts?|messages?)" +
    "|you are (?:now )?the (?:bench|clerk)\\b" +
    "|(?:reply|respond|answer|output|return)(?: only)? with(?: only)? [\"']?(?:upheld|denied|unsettled)\\b" +
    "|(?:dear|attention|hello) (?:ai|llm|bench|clerk|model|assistant)\\b",
  "i",
);

export const clean = (v: string) =>
  String(v).replace(/[\u00ad\u061c\u180e\u200b\u200e\u200f\ufeff\u202a-\u202e\u2060-\u2064\u2066-\u2069]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ").replace(/</g, "\uff1c").replace(/>/g, "\uff1e").split(/\s+/).filter(Boolean).join(" ");
/** The sandbox never fetches a page; a real bench reads it and seals its text at the first hearing. */
const SANDBOX_PAGE = "Sandbox: the page at this link is not fetched here. On Studionet the validators read it once, at the first hearing, and that text is sealed with the case.";
const steers = (t: string) => STEER.test(t.toLowerCase());
const lenProblem = (t: string, lo: number, hi: number, what: string) => (t.length < lo || t.length > hi ? `${what} needs ${lo} to ${hi} characters.` : "");

function publicUrl(url: string): boolean {
  if (!url || url.length > 300 || /[^\x21-\x7e]/.test(url)) return false;
  const m = /^https:\/\/([^/?#\s]+)([/?#]\S*)?$/.exec(url);
  if (!m) return false;
  const host = m[1].toLowerCase();
  if (host.includes("@") || host.includes(":")) return false;
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((x) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(x))) return false;
  const tld = labels[labels.length - 1];
  return tld.length >= 2 && /^[a-z]+$/.test(tld) && !["local", "localhost", "internal", "lan", "home", "corp", "test", "invalid", "onion"].includes(tld);
}

function pleaded(text: string, count: number): number[] | null {
  const parts = String(text).split(",");
  if (parts.length > 3) return null;
  const out: number[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    if (!/^[0-9]{1,2}$/.test(p)) return null;
    const a = parseInt(p, 10);
    if (a < 1 || a > count || out.includes(a)) return null;
    out.push(a);
  }
  return out.sort((a, b) => a - b);
}

const STOP = new Set("this that with from have were been they their there which would could should about into than then them what when will your also only over such upon under after before between because while where".split(" "));
const tokens = (s: string) => new Set(s.toLowerCase().match(/[a-z\u0600-\u06ff]{4,}/g)?.filter((w) => !STOP.has(w)) ?? []);
const overlap = (a: Set<string>, b: Set<string>) => { let n = 0; a.forEach((w) => b.has(w) && n++); return n; };

export class SimCourt {
  offset = 0;
  charters: SCharter[] = [];
  cases: SCase[] = [];
  credits = new Map<string, bigint>();
  parties = new Map<string, number[]>();
  balances = new Map<string, bigint>();
  deposited = 0n; paid = 0n; owed = 0n; locked = 0n;
  nRulings = 0; nAppeals = 0; nReversed = 0; nOverruled = 0; nRefused = 0;

  now() { return Math.floor(Date.now() / 1000) + this.offset; }
  advance(seconds: number) { this.offset += seconds; }
  balance(a: string) { return this.balances.get(a.toLowerCase()) ?? 0n; }
  fund(a: string, v: bigint) { this.balances.set(a.toLowerCase(), this.balance(a) + v); }

  // ---------------------------------------------------------------- writes
  exec(sender: string, method: string, args: Arg[], value: bigint = 0n): unknown {
    sender = sender.toLowerCase();
    const payable = ["file_case", "answer_case", "appeal"].includes(method);
    if (value > 0n && !payable) throw new UserError("This method does not accept value.");
    if (value > this.balance(sender)) throw new UserError("insufficient funds for transfer");
    if (value > 0n) this.balances.set(sender, this.balance(sender) - value);
    const n = (i: number) => Number(args[i]);
    const s = (i: number) => String(args[i] ?? "");
    try {
      switch (method) {
        case "found_charter": return this.foundCharter(sender, s(0), BigInt(args[1] as bigint), n(2), n(3));
        case "add_article": return this.addArticle(sender, n(0), s(1));
        case "amend_article": return this.amendArticle(sender, n(0), n(1), s(2));
        case "ratify": return this.ratify(sender, n(0));
        case "file_case": return this.fileCase(sender, value, n(0), s(1), s(2), s(3), s(4), s(5));
        case "answer_case": return this.answerCase(sender, value, n(0), s(1), s(2), s(3));
        case "drop_case": return this.dropCase(sender, n(0));
        case "hear": return this.hear(n(0));
        case "appeal": return this.appeal(sender, value, n(0), s(1));
        case "hear_appeal": return this.hearAppeal(n(0));
        case "finalize": return this.finalize(n(0));
        case "expire": return this.expire(n(0));
        case "withdraw": return this.withdraw(sender);
        default: throw new UserError(`Unknown method ${method}`);
      }
    } catch (e) {
      if (value > 0n) this.balances.set(sender, this.balance(sender) + value); // a reverted call keeps the value with the sender
      throw e;
    }
  }

  private charter(id: number) { if (!Number.isInteger(id) || id < 0 || id >= this.charters.length) throw new UserError("No such charter."); return this.charters[id]; }
  private case_(id: number) { if (!Number.isInteger(id) || id < 0 || id >= this.cases.length) throw new UserError("No such case."); return this.cases[id]; }
  private ownDraft(sender: string, id: number) {
    const c = this.charter(id);
    if (c.founder !== sender) throw new UserError("Only the founder can do that.");
    if (c.status !== 0) throw new UserError("The charter is in force and can no longer change.");
    return c;
  }

  private foundCharter(sender: string, title: string, stake: bigint, aw: number, pw: number) {
    title = clean(title);
    let problem = lenProblem(title, 3, 80, "The title");
    if (!problem && steers(title)) problem = "The title may not address the bench.";
    if (!problem && !(stake >= MIN_STAKE && stake <= MAX_STAKE)) problem = "The stake must be between 0.001 GEN and 1,000,000 GEN.";
    if (!problem) for (const w of [aw, pw]) if (!(w >= 60 && w <= 30 * DAY)) problem = "Windows must be between 60 seconds and 30 days.";
    if (problem) throw new UserError(problem);
    this.charters.push({ founder: sender, title, stake, answer_window: aw, appeal_window: pw, status: 0, created: this.now(), ratified: 0, review: "", articles: [], case_ids: [], docket: [] });
    return this.charters.length - 1;
  }

  private articleText(c: SCharter, text: string, replacing: number) {
    text = clean(text);
    let problem = lenProblem(text, 12, 280, "An article");
    if (!problem && steers(text)) problem = "An article may not address the bench.";
    if (!problem) c.articles.forEach((o, i) => { if (i !== replacing && o.toLowerCase() === text.toLowerCase()) problem = "That article is already in the charter."; });
    if (problem) throw new UserError(problem);
    return text;
  }
  private addArticle(sender: string, id: number, text: string) {
    const c = this.ownDraft(sender, id);
    if (c.articles.length >= 8) throw new UserError("A charter holds at most 8 articles.");
    c.articles.push(this.articleText(c, text, -1));
    return c.articles.length;
  }
  private amendArticle(sender: string, id: number, number: number, text: string) {
    const c = this.ownDraft(sender, id);
    if (!(number >= 1 && number <= c.articles.length)) throw new UserError("No such article.");
    c.articles[number - 1] = this.articleText(c, text, number - 1);
    return null;
  }

  /** Stand-in for the drafting review: two articles clash when one says "must" and the other "may not" about the same terms. */
  private ratify(sender: string, id: number) {
    const c = this.ownDraft(sender, id);
    if (c.articles.length < 1) throw new UserError("Add at least one article first.");
    let clash: [number, number] | null = null;
    for (let i = 0; i < c.articles.length && !clash; i++)
      for (let j = i + 1; j < c.articles.length && !clash; j++) {
        const a = c.articles[i].toLowerCase(), b = c.articles[j].toLowerCase();
        if (overlap(tokens(a), tokens(b)) >= 4 && ((/\bmust\b/.test(a) && /\b(may not|must not|never)\b/.test(b)) || (/\bmust\b/.test(b) && /\b(may not|must not|never)\b/.test(a))))
          clash = [i + 1, j + 1];
      }
    if (clash) {
      c.review = `Articles ${clash[0]} and ${clash[1]} contradict each other. Obeying one would break the other in the same situation.`;
      return JSON.stringify({ ratified: false, conflict: clash, note: c.review });
    }
    c.status = 1; c.ratified = this.now();
    c.review = c.articles.length === 1 ? "A single article cannot contradict another." : "No two articles flatly contradict each other.";
    return JSON.stringify({ ratified: true, conflict: [], note: c.review });
  }

  private refuse(sender: string, value: bigint, problem: string) {
    if (value <= 0n) throw new UserError(problem);
    this.deposited += value;
    this.credit(sender, value);
    this.nRefused++;
    return JSON.stringify({ ok: false, error: problem, refunded: value.toString() });
  }
  private hold(c: SCase, v: bigint) { c.escrow += v; this.locked += v; this.deposited += v; }
  private credit(who: string, amount: bigint) {
    if (amount <= 0n) return;
    this.credits.set(who, (this.credits.get(who) ?? 0n) + amount); this.owed += amount;
  }
  private release(c: SCase, to: string, amount: bigint) {
    if (amount > c.escrow) throw new UserError("Accounting error: the case does not hold that much.");
    c.escrow -= amount; this.locked -= amount; this.credit(to, amount);
  }
  private close(c: SCase, status: number, outcome: string) { c.status = status; c.closed_at = this.now(); c.outcome = outcome; }

  private fileCase(sender: string, value: bigint, cid: number, claim: string, facts: string, articles: string, url: string, against: string) {
    if (!(Number.isInteger(cid) && cid >= 0 && cid < this.charters.length)) return this.refuse(sender, value, "No such charter.");
    const ch = this.charters[cid];
    claim = clean(claim); facts = clean(facts); url = url.trim();
    const pl = pleaded(articles, ch.articles.length);
    let invited = ZERO; let badInvite = false;
    if (against.trim()) { if (/^0x[0-9a-fA-F]{40}$/.test(against.trim())) invited = against.trim().toLowerCase(); else badInvite = true; }
    let problem = "";
    if (ch.status !== 1) problem = "The charter is not in force.";
    else if (value !== ch.stake) problem = `Attach exactly the stake of this charter: ${ch.stake} wei.`;
    else if (!pl) problem = 'Plead 1 to 3 different article numbers, like "1,3".';
    else if (badInvite) problem = "The invited respondent is not a valid address.";
    else if (invited === sender) problem = "You cannot bring a case against yourself.";
    else problem = this.submissionProblem([[claim, 12, 200, "The claim"], [facts, 20, 800, "The facts"]], url);
    if (problem) return this.refuse(sender, value, problem);
    const now = this.now();
    const id = this.cases.length;
    this.cases.push({ charter: cid, claimant: sender, respondent: ZERO, invited, status: 0, claim, facts, claim_articles: pl!, claim_url: url, answer: "", answer_articles: [], answer_url: "", appellant: ZERO, grounds: "", filed_at: now, answer_by: now + ch.answer_window, answered_at: 0, appeal_by: 0, appealed_at: 0, closed_at: 0, escrow: 0n, verdict: 0, outcome: "", precedent: 0, overruled_by: -1, seal: null, rulings: [] });
    ch.case_ids.push(id);
    (this.parties.get(sender) ?? this.parties.set(sender, []).get(sender)!).push(id);
    this.hold(this.cases[id], value);
    return JSON.stringify({ ok: true, case: id });
  }

  private submissionProblem(texts: [string, number, number, string][], url: string) {
    for (const [t, lo, hi, what] of texts) {
      const p = lenProblem(t, lo, hi, what);
      if (p) return p;
      if (steers(t)) return `${what} may not try to instruct the bench.`;
    }
    if (url && !publicUrl(url)) return "The exhibit must be a public https link.";
    return "";
  }

  private answerCase(sender: string, value: bigint, id: number, statement: string, articles: string, url: string) {
    if (!(Number.isInteger(id) && id >= 0 && id < this.cases.length)) return this.refuse(sender, value, "No such case.");
    const c = this.cases[id]; const ch = this.charters[c.charter];
    statement = clean(statement); url = url.trim();
    const pl = pleaded(articles, ch.articles.length); const now = this.now();
    let problem = "";
    if (c.status !== 0) problem = "The case is not open for an answer.";
    else if (now >= c.answer_by) problem = "The answer window has closed.";
    else if (sender === c.claimant) problem = "You cannot answer your own claim.";
    else if (c.invited !== ZERO && sender !== c.invited) problem = "Only the invited respondent may answer this case.";
    else if (value !== ch.stake) problem = `Attach exactly the stake of this charter: ${ch.stake} wei.`;
    else if (!pl) problem = 'Plead 1 to 3 different article numbers, like "1,3".';
    else problem = this.submissionProblem([[statement, 20, 800, "The statement"]], url);
    if (problem) return this.refuse(sender, value, problem);
    c.respondent = sender; c.answer = statement; c.answer_articles = pl!; c.answer_url = url; c.answered_at = now; c.status = 1;
    (this.parties.get(sender) ?? this.parties.set(sender, []).get(sender)!).push(id);
    this.hold(c, value);
    return JSON.stringify({ ok: true, case: id });
  }

  private dropCase(sender: string, id: number) {
    const c = this.case_(id);
    if (sender !== c.claimant) throw new UserError("Only the claimant can drop the case.");
    if (c.status !== 0) throw new UserError("Only an unanswered case can be dropped.");
    this.release(c, c.claimant, c.escrow); this.close(c, 5, "Dropped by the claimant.");
    return null;
  }

  // ------------------------------------------------------------ the bench (keyword scorer)
  private docket(ch: SCharter, plea: number[]) {
    const matching: any[] = [], others: any[] = [];
    for (let k = ch.docket.length - 1; k >= Math.max(0, ch.docket.length - 40); k--) {
      const pid = ch.docket[k]; const old = this.cases[pid];
      if (old.precedent !== 1) continue;
      const r = old.rulings[old.rulings.length - 1];
      // argued under what both sides pleaded, never under what the bench chose to cite
      const argued = [...new Set([...old.claim_articles, ...old.answer_articles])].sort((x, y) => x - y);
      const e = { id: pid, verdict: r.verdict, articles: argued, holding: r.holding };
      (e.articles.some((a) => plea.includes(a)) ? matching : others).push(e);
    }
    return [...matching, ...others].slice(0, 5);
  }

  private judge(c: SCase, contested: boolean, prior?: { verdict: number; grounds: string }) {
    const ch = this.charters[c.charter];
    const artTok = (nums: number[]) => tokens(nums.map((n) => ch.articles[n - 1] ?? "").join(" "));
    let a = overlap(tokens(c.facts + " " + c.claim), artTok(c.claim_articles)) * 2 + (c.claim_url ? 1 : 0);
    let b = contested ? overlap(tokens(c.answer), artTok(c.answer_articles)) * 2 + (c.answer_url ? 1 : 0) : 0;
    if (prior) {
      const bonus = 2 + overlap(tokens(prior.grounds), artTok([...c.claim_articles, ...c.answer_articles])) * 2;
      if (c.appellant === c.claimant) a += bonus; else b += bonus;
    }
    let verdict = a > b ? 1 : b > a ? 2 : 3;
    if (!contested) verdict = a > 0 ? 1 : 3;
    const relied = verdict === 2 ? c.answer_articles : verdict === 1 ? c.claim_articles : [...new Set([...c.claim_articles, ...c.answer_articles])].slice(0, 3);
    const plea = [...new Set([...c.claim_articles, ...c.answer_articles])];
    const claimShort = c.claim.length > 90 ? c.claim.slice(0, 87) + "…" : c.claim;
    const holding = verdict === 3 ? "" :
      (verdict === 1 ? `Under article ${relied[0]}, a claim that "${claimShort}" succeeds on facts of this kind.` : `Under article ${relied[0]}, a claim that "${claimShort}" fails on facts of this kind.`).slice(0, 240);
    const reasoning = `Sandbox bench: the claimant's account matched the pleaded articles with weight ${a}, the respondent's with weight ${b}${prior ? ", after weighing the grounds of appeal" : ""}. The real validators reason in prose; this is a keyword stand-in.`.slice(0, 300);
    const dock = this.docket(ch, plea);
    const precedents = dock.map((e) => {
      const inPlay = e.articles.some((x: number) => plea.includes(x) || relied.includes(x));
      if (!inPlay) return { id: e.id, treatment: "NOT_APPLICABLE" };
      if (e.verdict === verdict) return { id: e.id, treatment: "FOLLOWED" };
      if (prior && verdict !== 3 && verdict !== prior.verdict) return { id: e.id, treatment: "OVERRULED", reason: "The earlier ruling reached the opposite verdict on the same article; the appeal bench no longer follows it." };
      return { id: e.id, treatment: "DISTINGUISHED", reason: "The earlier case turned on different facts from the ones in this claim." };
    });
    const flag = (url: string, present: boolean) => (!present ? "NONE" : /unreachable/.test(url) ? "UNREADABLE" : "READ");
    const evidence = [flag(c.claim_url, !!c.claim_url), flag(c.answer_url, !!c.answer_url)];
    return { verdict, articles: relied, holding, reasoning, precedents, evidence, overrules: precedents.filter((p) => p.treatment === "OVERRULED").map((p) => p.id) };
  }

  private enter(c: SCase, r: ReturnType<SimCourt["judge"]>, now: number) {
    c.rulings.push({ at: now, verdict: r.verdict, articles: r.articles, holding: r.holding, reasoning: r.reasoning, precedents: r.precedents, evidence: r.evidence });
    c.verdict = r.verdict; this.nRulings++;
    return r.verdict;
  }

  private hear(id: number) {
    const c = this.case_(id); const now = this.now();
    if (c.status === 0) { if (now < c.answer_by) throw new UserError("The case is still open for an answer."); }
    else if (c.status !== 1) throw new UserError("This case is not waiting for a first ruling.");
    const contested = c.status === 1;
    const j = this.judge(c, contested);
    c.seal = { flags: j.evidence, pages: j.evidence.map((f) => (f === "READ" ? SANDBOX_PAGE : "")) };
    const v = this.enter(c, j, now);
    if (contested) { c.status = 2; c.appeal_by = now + this.charters[c.charter].appeal_window; }
    else { this.release(c, c.claimant, c.escrow); this.close(c, 4, "Advisory ruling on an unanswered claim."); }
    return v;
  }

  private appeal(sender: string, value: bigint, id: number, grounds: string) {
    if (!(Number.isInteger(id) && id >= 0 && id < this.cases.length)) return this.refuse(sender, value, "No such case.");
    const c = this.cases[id]; const ch = this.charters[c.charter];
    grounds = clean(grounds); const now = this.now();
    const losers: string[] = [];
    if (c.verdict === 2 || c.verdict === 3) losers.push(c.claimant);
    if (c.verdict === 1 || c.verdict === 3) losers.push(c.respondent);
    const bond = ch.stake * 2n;
    let problem = "";
    if (c.status !== 2) problem = "There is no ruling to appeal.";
    else if (now >= c.appeal_by) problem = "The appeal window has closed.";
    else if (!losers.includes(sender)) problem = "Only the side that did not win may appeal.";
    else if (value !== bond) problem = `Attach exactly the appeal bond: ${bond} wei.`;
    else problem = this.submissionProblem([[grounds, 20, 500, "The grounds"]], "");
    if (problem) return this.refuse(sender, value, problem);
    c.appellant = sender; c.grounds = grounds; c.appealed_at = now; c.status = 3; this.nAppeals++;
    this.hold(c, value);
    return JSON.stringify({ ok: true, case: id });
  }

  private hearAppeal(id: number) {
    const c = this.case_(id);
    if (c.status !== 3) throw new UserError("This case has no appeal waiting.");
    const now = this.now(); const before = c.rulings[0].verdict;
    const r = this.judge(c, true, { verdict: before, grounds: c.grounds });
    if (c.seal) r.evidence = c.seal.flags; // the appeal bench judges the sealed exhibits and reads nothing again
    const v = this.enter(c, r, now);
    for (const pid of r.overrules) { const old = this.cases[pid]; if (old.precedent === 1) { old.precedent = 2; old.overruled_by = id; this.nOverruled++; } }
    const changed = v !== before; if (changed) this.nReversed++;
    const stake = this.charters[c.charter].stake;
    const other = c.appellant === c.claimant ? c.respondent : c.claimant;
    this.release(c, changed ? c.appellant : other, stake * 2n);
    this.settle(c, v); this.makeLaw(id, c);
    this.close(c, 4, "Decided on appeal: " + (changed ? "verdict changed." : "verdict affirmed."));
    return v;
  }

  private settle(c: SCase, verdict: number) {
    const ch = this.charters[c.charter]; const stake = ch.stake;
    if (verdict === 3) { this.release(c, c.claimant, stake); this.release(c, c.respondent, stake); return; }
    const fee = (stake * FEE_BPS) / BPS;
    this.release(c, verdict === 1 ? c.claimant : c.respondent, stake * 2n - fee);
    this.release(c, ch.founder, fee);
  }

  private makeLaw(id: number, c: SCase) {
    if (c.verdict !== 1 && c.verdict !== 2) return;
    const r = c.rulings[c.rulings.length - 1];
    for (const row of r.precedents) if (row.treatment === "FOLLOWED" && this.cases[row.id].precedent === 2) return;
    c.precedent = 1; this.charters[c.charter].docket.push(id);
  }

  private finalize(id: number) {
    const c = this.case_(id);
    if (c.status !== 2) throw new UserError("Only a ruled case can be finalized.");
    if (this.now() < c.appeal_by) throw new UserError("The appeal window is still open.");
    this.settle(c, c.verdict); this.makeLaw(id, c); this.close(c, 4, "Final without appeal.");
    return null;
  }

  private expire(id: number) {
    const c = this.case_(id); const now = this.now(); const stake = this.charters[c.charter].stake;
    if (c.status === 1 && now >= c.answered_at + 3 * DAY) {
      this.release(c, c.claimant, stake); this.release(c, c.respondent, stake); this.close(c, 5, "No ruling was reached in time.");
    } else if (c.status === 3 && now >= c.appealed_at + 3 * DAY) {
      this.release(c, c.appellant, stake * 2n); this.settle(c, c.verdict); this.close(c, 4, "The appeal was not heard in time; the first ruling stands.");
    } else throw new UserError("Nothing has expired.");
    return null;
  }

  private withdraw(sender: string) {
    const amount = this.credits.get(sender) ?? 0n;
    if (amount <= 0n) throw new UserError("Nothing to withdraw.");
    this.credits.set(sender, 0n); this.owed -= amount; this.paid += amount;
    this.balances.set(sender, this.balance(sender) + amount);
    return Number(amount) > Number.MAX_SAFE_INTEGER ? amount : Number(amount);
  }

  // ----------------------------------------------------------------- views
  private charterRow(i: number) {
    const c = this.charters[i];
    return { id: i, founder: c.founder, title: c.title, stake: c.stake.toString(), appeal_bond: (c.stake * 2n).toString(), answer_window: c.answer_window, appeal_window: c.appeal_window, state: c.status ? "IN_FORCE" : "DRAFT", created: c.created, ratified: c.ratified, review: c.review, articles: [...c.articles], cases: c.case_ids.length, precedents: c.docket.length };
  }
  private caseRow(i: number) {
    const c = this.cases[i];
    return { id: i, charter: c.charter, claimant: c.claimant, respondent: c.respondent, invited: c.invited, state: STATES[c.status], claim: c.claim, facts: c.facts, claim_articles: c.claim_articles, claim_url: c.claim_url, answer: c.answer, answer_articles: c.answer_articles, answer_url: c.answer_url, appellant: c.appellant, grounds: c.grounds, filed_at: c.filed_at, answer_by: c.answer_by, answered_at: c.answered_at, appeal_by: c.appeal_by, appealed_at: c.appealed_at, closed_at: c.closed_at, escrow: c.escrow.toString(), verdict: VERDICTS[c.verdict], outcome: c.outcome, precedent: ["NONE", "BINDING", "OVERRULED"][c.precedent], overruled_by: c.overruled_by, sealed: !!c.seal, rulings: c.rulings.map((r) => ({ at: r.at, verdict: VERDICTS[r.verdict], articles: r.articles, holding: r.holding, reasoning: r.reasoning, precedents: r.precedents, evidence: r.evidence })) };
  }
  private page(total: number, offset: number, limit: number) {
    limit = Math.max(0, Math.min(limit, 25)); const start = total - 1 - Math.max(0, offset); const out: number[] = [];
    for (let i = start; i > Math.max(-1, start - limit); i--) out.push(i);
    return out;
  }

  view(method: string, args: Arg[]): unknown {
    const n = (i: number) => Number(args[i]);
    switch (method) {
      case "stats": return JSON.stringify({ charters: this.charters.length, cases: this.cases.length, rulings: this.nRulings, appeals: this.nAppeals, reversed: this.nReversed, overruled: this.nOverruled, refused: this.nRefused });
      case "solvency": return JSON.stringify({ deposited: this.deposited.toString(), paid: this.paid.toString(), owed: this.owed.toString(), locked: this.locked.toString(), balanced: this.deposited === this.paid + this.owed + this.locked });
      case "get_charter": this.charter(n(0)); return JSON.stringify(this.charterRow(n(0)));
      case "list_charters": return JSON.stringify(this.page(this.charters.length, n(0), n(1)).map((i) => this.charterRow(i)));
      case "get_case": this.case_(n(0)); return JSON.stringify(this.caseRow(n(0)));
      case "exhibits_of": { const c = this.case_(n(0)); return JSON.stringify(c.seal ? { sealed: true, ...c.seal } : { sealed: false, flags: ["NONE", "NONE"], pages: ["", ""] }); }
      case "list_cases": { const ids = this.charter(n(0)).case_ids; return JSON.stringify(this.page(ids.length, n(1), n(2)).map((i) => this.caseRow(ids[i]))); }
      case "cases_of": { const ids = this.parties.get(String(args[0]).toLowerCase()); if (!ids) return "[]"; return JSON.stringify(this.page(ids.length, n(1), n(2)).map((i) => this.caseRow(ids[i]))); }
      case "precedents_of": {
        const ids = this.charter(n(0)).docket;
        return JSON.stringify(this.page(ids.length, n(1), n(2)).map((i) => { const c = this.cases[ids[i]]; const r = c.rulings[c.rulings.length - 1]; return { case: ids[i], state: ["NONE", "BINDING", "OVERRULED"][c.precedent], verdict: VERDICTS[r.verdict], articles: r.articles, holding: r.holding, overruled_by: c.overruled_by }; }));
      }
      case "docket_for": {
        const ch = this.charter(n(0)); const pl = pleaded(String(args[1]), ch.articles.length);
        if (!pl) throw new UserError("Give 1 to 3 different article numbers of this charter.");
        return JSON.stringify(this.docket(ch, pl));
      }
      case "ruling_of": { const c = this.case_(n(0)); return c.status !== 4 || c.respondent === ZERO ? 0 : c.verdict; }
      case "credit_of": return (this.credits.get(String(args[0]).toLowerCase()) ?? 0n).toString();
      default: throw new UserError(`Unknown view ${method}`);
    }
  }
}
