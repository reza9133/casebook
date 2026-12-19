export interface Param { name: string; type: string; note: string }
export interface MethodSpec {
  name: string;
  kind: "write" | "payable" | "view";
  group: "Charters" | "Cases" | "Hearings" | "Money" | "Views";
  who: string;
  ai?: boolean;
  params: Param[];
  returns: string;
  summary: string;
  notes?: string[];
}

export const METHODS: MethodSpec[] = [
  { name: "found_charter", kind: "write", group: "Charters", who: "Anyone", returns: "int — the new charter id",
    params: [{ name: "title", type: "str", note: "3–80 characters" }, { name: "stake", type: "int", note: "wei each side must put up: 0.001 – 1,000,000 GEN" }, { name: "answer_window", type: "int", note: "seconds the other side has to answer: 60 – 30 days" }, { name: "appeal_window", type: "int", note: "seconds the loser has to appeal: 60 – 30 days" }],
    summary: "Creates an empty draft charter owned by the caller. Holds no value.", notes: ["Titles that try to address the bench are rejected.", "Hidden and bidirectional control characters are stripped; angle brackets become parentheses."] },
  { name: "add_article", kind: "write", group: "Charters", who: "Founder, while the charter is a draft", returns: "int — the new article's number (1-based)",
    params: [{ name: "charter_id", type: "int", note: "" }, { name: "text", type: "str", note: "12–280 characters" }],
    summary: "Appends an article. A charter holds at most 8; duplicates (case-insensitive) are refused." },
  { name: "amend_article", kind: "write", group: "Charters", who: "Founder, while the charter is a draft", returns: "null",
    params: [{ name: "charter_id", type: "int", note: "" }, { name: "number", type: "int", note: "article number, 1-based" }, { name: "text", type: "str", note: "12–280 characters" }],
    summary: "Replaces one article of a draft." },
  { name: "ratify", kind: "write", group: "Charters", who: "Founder, while the charter is a draft", ai: true, returns: "str — JSON {ratified, conflict, note}",
    params: [{ name: "charter_id", type: "int", note: "" }],
    summary: "Asks the validators' models whether two articles flatly contradict each other. With one article there is nothing to contradict; otherwise a coherent charter comes into force and is frozen. On a conflict the draft stays editable and the review note says which articles clash." },
  { name: "file_case", kind: "payable", group: "Cases", who: "Anyone", returns: "str — JSON {ok, case} or {ok:false, error, refunded}",
    params: [{ name: "charter_id", type: "int", note: "must be in force" }, { name: "claim", type: "str", note: "12–200 characters" }, { name: "facts", type: "str", note: "20–800 characters" }, { name: "articles", type: "str", note: 'comma list of 1–3 article numbers, e.g. "1,3"' }, { name: "evidence_url", type: "str", note: "optional public https link" }, { name: "against", type: "str", note: "optional address of the only party allowed to answer" }],
    summary: "Files a claim and escrows exactly one stake (the value sent).",
    notes: ["A refused filing never reverts: the value is booked and credited to the sender, and the call returns {ok:false}.", "You cannot invite yourself."] },
  { name: "answer_case", kind: "payable", group: "Cases", who: "Anyone but the claimant (or the invited respondent)", returns: "str — JSON {ok, case} or {ok:false, error, refunded}",
    params: [{ name: "case_id", type: "int", note: "" }, { name: "statement", type: "str", note: "20–800 characters" }, { name: "articles", type: "str", note: "1–3 article numbers" }, { name: "evidence_url", type: "str", note: "optional" }],
    summary: "Takes the other side. Must be sent inside the answer window with exactly one stake." },
  { name: "drop_case", kind: "write", group: "Cases", who: "The claimant, while unanswered", returns: "null",
    params: [{ name: "case_id", type: "int", note: "" }], summary: "Withdraws an unanswered claim and credits the stake back." },
  { name: "hear", kind: "write", group: "Hearings", who: "Anyone", ai: true, returns: "int — verdict code (1 upheld, 2 denied, 3 unsettled)",
    params: [{ name: "case_id", type: "int", note: "" }],
    summary: "Convenes the bench. For an answered case this is the first (appealable) ruling. For a claim nobody answered, once the window has closed, it is an advisory ruling: the claimant's stake returns and nothing becomes precedent. The first hearing also seals the exhibits: the validators read each page, must find exactly the same text, and that text is stored with the case.",
    notes: ["If validators cannot agree, nothing changes and the call can be repeated."] },
  { name: "appeal", kind: "payable", group: "Hearings", who: "The side that did not win", returns: "str — JSON {ok, case} or {ok:false, error, refunded}",
    params: [{ name: "case_id", type: "int", note: "" }, { name: "grounds", type: "str", note: "20–500 characters" }],
    summary: "Posts an appeal bond of exactly twice the stake, inside the appeal window. After an unsettled verdict either side may appeal." },
  { name: "hear_appeal", kind: "write", group: "Hearings", who: "Anyone", ai: true, returns: "int — verdict code",
    params: [{ name: "case_id", type: "int", note: "" }],
    summary: "Convenes the appeal bench, which sees the first ruling and the grounds and is final. It may overrule earlier precedent by stating a reason. The bond returns to the appellant if the verdict changed, otherwise it goes to the other side." },
  { name: "finalize", kind: "write", group: "Hearings", who: "Anyone, after the appeal window", returns: "null",
    params: [{ name: "case_id", type: "int", note: "" }], summary: "Pays out an unappealed ruling and, if it was decided and its precedents still stand, enters it into the charter's case law." },
  { name: "expire", kind: "write", group: "Hearings", who: "Anyone, after 3 days of bench silence", returns: "null",
    params: [{ name: "case_id", type: "int", note: "" }], summary: "A safety valve. If an answered case has had no ruling for 3 days both stakes return and the case is void; if an appeal has not been heard for 3 days the bond returns and the first ruling stands." },
  { name: "withdraw", kind: "write", group: "Money", who: "Anyone with credit", returns: "int — wei paid",
    params: [], summary: "Pays the caller's whole credit to the caller. Nothing is ever pushed to anyone else." },
  { name: "stats", kind: "view", group: "Views", who: "—", returns: "JSON {charters, cases, rulings, appeals, reversed, overruled, refused}", params: [], summary: "Counters for the whole court." },
  { name: "solvency", kind: "view", group: "Views", who: "—", returns: "JSON {deposited, paid, owed, locked, balanced}", params: [], summary: "The books. balanced is true when deposited = paid + owed + locked." },
  { name: "get_charter", kind: "view", group: "Views", who: "—", returns: "JSON charter row", params: [{ name: "charter_id", type: "int", note: "" }], summary: "One charter with its articles, windows, counts and last drafting review." },
  { name: "list_charters", kind: "view", group: "Views", who: "—", returns: "JSON [charter row]", params: [{ name: "offset", type: "int", note: "from the newest" }, { name: "limit", type: "int", note: "at most 25" }], summary: "Charters, newest first." },
  { name: "get_case", kind: "view", group: "Views", who: "—", returns: "JSON case row", params: [{ name: "case_id", type: "int", note: "" }], summary: "One case with both sides' pleadings, timestamps, escrow, verdict, precedent status, whether its exhibits are sealed, and every ruling." },
  { name: "exhibits_of", kind: "view", group: "Views", who: "—", returns: "JSON {sealed, flags, pages}", params: [{ name: "case_id", type: "int", note: "" }], summary: "The exhibits exactly as the bench read them at the first hearing (flags NONE, READ, UNREADABLE or REJECTED, and the text of each admitted page). Before the first hearing nothing is sealed." },
  { name: "list_cases", kind: "view", group: "Views", who: "—", returns: "JSON [case row]", params: [{ name: "charter_id", type: "int", note: "" }, { name: "offset", type: "int", note: "" }, { name: "limit", type: "int", note: "≤ 25" }], summary: "Cases of one charter, newest first." },
  { name: "cases_of", kind: "view", group: "Views", who: "—", returns: "JSON [case row]", params: [{ name: "who", type: "str", note: "address" }, { name: "offset", type: "int", note: "" }, { name: "limit", type: "int", note: "≤ 25" }], summary: "Cases a given address filed or answered, newest first." },
  { name: "precedents_of", kind: "view", group: "Views", who: "—", returns: "JSON [{case, state, verdict, articles, holding, overruled_by}]", params: [{ name: "charter_id", type: "int", note: "" }, { name: "offset", type: "int", note: "" }, { name: "limit", type: "int", note: "≤ 25" }], summary: "A charter's case law, newest first, including overruled entries." },
  { name: "docket_for", kind: "view", group: "Views", who: "—", returns: "JSON [{id, verdict, articles, holding}]", params: [{ name: "charter_id", type: "int", note: "" }, { name: "articles", type: "str", note: 'e.g. "1,3"' }], summary: "The up-to-five binding precedents a bench would be shown for a claim pleading these articles. A precedent matches when its own parties pleaded one of them; what the bench cited in it does not matter." },
  { name: "ruling_of", kind: "view", group: "Views", who: "—", returns: "int — 0 none, 1 upheld, 2 denied, 3 unsettled", params: [{ name: "case_id", type: "int", note: "" }], summary: "For other contracts: the final verdict of a closed, contested case, or 0." },
  { name: "credit_of", kind: "view", group: "Views", who: "—", returns: "str — wei", params: [{ name: "who", type: "str", note: "address" }], summary: "How much an address can withdraw." },
];

export const STANCE_RULES = [
  { t: "A well-formed verdict", d: "The verdict is one of UPHELD, DENIED, UNSETTLED. A decided verdict cites at least one real article and carries a holding of 20 to 240 characters; an unsettled one carries none." },
  { t: "Every precedent is treated", d: "The bench must give every precedent in its docket a treatment: FOLLOWED, DISTINGUISHED or NOT_APPLICABLE (and OVERRULED on appeal)." },
  { t: "A pleaded article cannot be ignored", d: "A precedent resting on an article the ruling relies on, or that either party pleaded, cannot be NOT_APPLICABLE. The parties fix the second set, so a bench cannot step around a precedent by leaving its article out of its citations." },
  { t: "Followed means the same verdict", d: "FOLLOWED is only accepted when the new ruling reaches the same verdict as the precedent." },
  { t: "Distinguishing needs a reason", d: "DISTINGUISHED and OVERRULED carry a reason of 15 to 200 characters, and each validator's audit checks that the reason names a real difference." },
  { t: "Only the appeal bench overrules", d: "OVERRULED needs the opposite, decided verdict, and every validator must agree on exactly which precedent falls." },
  { t: "No instructions to the bench", d: "Free text that later benches will read (holding, reasoning, reasons) may not address the bench." },
];
