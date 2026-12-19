import { LIMITS } from "../config";
import type { Backend } from "./chain/types";
import type { Case, Charter, DocketEntry, Exhibits, PrecedentRow, Solvency, Stats } from "./types";

const TTL = 4000;

/** Typed, cached, de-duplicated reads of the Casebook views. */
export class CasebookApi {
  private cache = new Map<string, { at: number; p: Promise<unknown> }>();
  constructor(public backend: Backend) {}

  invalidate() { this.cache.clear(); }

  private async raw<T>(method: string, args: (string | number | bigint)[], parse = true): Promise<T> {
    const key = method + "|" + args.join("|");
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL) return hit.p as Promise<T>;
    const p = this.backend.read(method, args).then((v) => (parse && typeof v === "string" ? (JSON.parse(v) as T) : (v as T)));
    this.cache.set(key, { at: Date.now(), p });
    p.catch(() => this.cache.delete(key));
    return p;
  }

  stats() { return this.raw<Stats>("stats", []); }
  solvency() { return this.raw<Solvency>("solvency", []); }
  charter(id: number) { return this.raw<Charter>("get_charter", [id]); }
  charters(offset = 0, limit = LIMITS.pageSize) { return this.raw<Charter[]>("list_charters", [offset, limit]); }
  case(id: number) { return this.raw<Case>("get_case", [id]); }
  casesOfCharter(charterId: number, offset = 0, limit = LIMITS.pageSize) { return this.raw<Case[]>("list_cases", [charterId, offset, limit]); }
  casesOf(who: string, offset = 0, limit = LIMITS.pageSize) { return this.raw<Case[]>("cases_of", [who, offset, limit]); }
  precedents(charterId: number, offset = 0, limit = LIMITS.pageSize) { return this.raw<PrecedentRow[]>("precedents_of", [charterId, offset, limit]); }
  exhibits(caseId: number) { return this.raw<Exhibits>("exhibits_of", [caseId]); }
  docketFor(charterId: number, articles: string) { return this.raw<DocketEntry[]>("docket_for", [charterId, articles]); }
  async credit(who: string): Promise<bigint> { return BigInt(await this.raw<string>("credit_of", [who], false)); }

  /** The newest `count` cases of the whole court, newest first. */
  async recentCases(offset: number, count: number, total: number): Promise<Case[]> {
    const ids: number[] = [];
    for (let i = total - 1 - offset; i >= 0 && ids.length < count; i--) ids.push(i);
    return Promise.all(ids.map((id) => this.case(id)));
  }
}
