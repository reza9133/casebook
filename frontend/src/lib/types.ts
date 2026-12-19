export type CharterState = "DRAFT" | "IN_FORCE";
export type CaseState = "OPEN" | "ANSWERED" | "RULED" | "APPEALED" | "FINAL" | "VOID";
export type Verdict = "NONE" | "UPHELD" | "DENIED" | "UNSETTLED";
export type PrecedentState = "NONE" | "BINDING" | "OVERRULED";
export type Treatment = "FOLLOWED" | "DISTINGUISHED" | "NOT_APPLICABLE" | "OVERRULED";
export type ExhibitFlag = "NONE" | "READ" | "UNREADABLE" | "REJECTED";

export interface Stats {
  charters: number;
  cases: number;
  rulings: number;
  appeals: number;
  reversed: number;
  overruled: number;
  refused: number;
}

export interface Solvency {
  deposited: string;
  paid: string;
  owed: string;
  locked: string;
  balanced: boolean;
}

export interface Charter {
  id: number;
  founder: string;
  title: string;
  stake: string;
  appeal_bond: string;
  answer_window: number;
  appeal_window: number;
  state: CharterState;
  created: number;
  ratified: number;
  review: string;
  articles: string[];
  cases: number;
  precedents: number;
}

export interface TreatmentRow {
  id: number;
  treatment: Treatment;
  reason?: string;
}

export interface Ruling {
  at: number;
  verdict: Verdict;
  articles: number[];
  holding: string;
  reasoning: string;
  precedents: TreatmentRow[];
  evidence: ExhibitFlag[];
}

export interface Case {
  id: number;
  charter: number;
  claimant: string;
  respondent: string;
  invited: string;
  state: CaseState;
  claim: string;
  facts: string;
  claim_articles: number[];
  claim_url: string;
  answer: string;
  answer_articles: number[];
  answer_url: string;
  appellant: string;
  grounds: string;
  filed_at: number;
  answer_by: number;
  answered_at: number;
  appeal_by: number;
  appealed_at: number;
  closed_at: number;
  escrow: string;
  verdict: Verdict;
  outcome: string;
  precedent: PrecedentState;
  overruled_by: number;
  /** True once the first hearing has sealed the exhibits (contract from Dec 2026 on; absent on older deployments). */
  sealed?: boolean;
  rulings: Ruling[];
}

export interface PrecedentRow {
  case: number;
  state: PrecedentState;
  verdict: Verdict;
  articles: number[];
  holding: string;
  overruled_by: number;
}

export interface DocketEntry {
  id: number;
  verdict: number;
  articles: number[];
  holding: string;
}

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
export const isZero = (a: string | undefined) => !a || /^0x0+$/i.test(a);

/** The exhibits exactly as the bench read them at the first hearing. */
export interface Exhibits {
  sealed: boolean;
  flags: ExhibitFlag[];
  pages: string[];
}
