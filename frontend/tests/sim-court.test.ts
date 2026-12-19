import { describe, expect, it } from "vitest";
import { SimCourt, UserError } from "../src/lib/chain/sim-court";

const G = 10n ** 18n;
const A = "0xa11ce00000000000000000000000000000000001";
const B = "0xb4a3000000000000000000000000000000000002";
const C = "0xc1e0000000000000000000000000000000000003";
const D = "0xda4a000000000000000000000000000000000004";
const art = "A borrower must return a borrowed tool in the condition it was received.";

function court() {
  const c = new SimCourt();
  [A, B, C, D].forEach((a) => c.fund(a, 100n * G));
  c.exec(A, "found_charter", ["Tool Covenant", G / 2n, 3600, 3600]);
  c.exec(A, "add_article", [0, art]);
  c.exec(A, "add_article", [0, "A lender may not charge a fee for lending a tool to a neighbour."]);
  c.exec(A, "ratify", [0]);
  return c;
}
const view = (c: SimCourt, m: string, a: any[] = []) => JSON.parse(c.view(m, a) as string);

describe("SimCourt", () => {
  it("ratifies a charter with articles", () => {
    const c = court();
    expect(view(c, "get_charter", [0]).status).not.toBe(0);
  });
  it("refuses a bad stake as a payable refusal and credits the sender instead of reverting", () => {
    const c = court();
    const before = c.balance(B);
    const out = c.exec(B, "file_case", [0, "claim", "facts that are long enough to be accepted by the court", "1", "", ""], G / 4n) as any;
    const res = typeof out === "string" ? JSON.parse(out) : out;
    expect(res.ok).toBe(false);
    expect(view(c, "stats").refused).toBe(1);
    expect(c.balance(B)).toBe(before - G / 4n);
    expect(BigInt(view(c, "credit_of", [B]))).toBe(G / 4n);
    expect(view(c, "solvency").balanced).toBe(true);
  });
  it("rejects non-payable methods that carry value", () => {
    const c = court();
    expect(() => c.exec(A, "withdraw", [], 1n)).toThrow(UserError);
  });
  it("runs a full case to FINAL and keeps the books balanced", () => {
    const c = court();
    c.exec(B, "file_case", [0, "Cleo broke my ladder.", "Cleo returned my ladder with a cracked rail after misuse of the ladder at the weekend.", "1", "", ""], G / 2n);
    c.exec(C, "answer_case", [0, "The ladder was already cracked at hand-over, so there was only ordinary wear.", "1", ""], G / 2n);
    expect(view(c, "solvency").balanced).toBe(true);
    c.exec(D, "hear", [0]);
    const ruled = view(c, "get_case", [0]);
    expect(["UPHELD", "DENIED", "UNSETTLED"]).toContain(String(ruled.verdict).toUpperCase().replace(/^\d+$/, ""));
    c.advance(10 * 3600);
    c.exec(D, "finalize", [0]);
    expect(view(c, "solvency").balanced).toBe(true);
    const totalCredits = BigInt(view(c, "credit_of", [B])) + BigInt(view(c, "credit_of", [C])) + BigInt(view(c, "credit_of", [A]));
    expect(totalCredits).toBeGreaterThan(0n);
  });
  it("lets a creditor withdraw exactly their credit", () => {
    const c = court();
    c.exec(B, "file_case", [0, "Cleo broke my ladder.", "Cleo returned my ladder with a cracked rail after misuse of the ladder at the weekend.", "1", "", ""], G / 2n);
    c.exec(C, "answer_case", [0, "The ladder was already cracked at hand-over, so there was only ordinary wear.", "1", ""], G / 2n);
    c.exec(D, "hear", [0]); c.advance(10 * 3600); c.exec(D, "finalize", [0]);
    for (const who of [A, B, C]) {
      const credit = BigInt(view(c, "credit_of", [who]));
      const bal = c.balance(who);
      if (credit > 0n) { c.exec(who, "withdraw", []); expect(c.balance(who)).toBe(bal + credit); expect(BigInt(view(c, "credit_of", [who]))).toBe(0n); }
    }
    expect(view(c, "solvency").balanced).toBe(true);
  });
  it("blocks edits to a charter that is in force", () => {
    const c = court();
    expect(() => c.exec(A, "add_article", [0, "A late article that arrives after ratification of the charter."])).toThrow(UserError);
  });
  it("only the founder may add articles", () => {
    const c = new SimCourt(); c.fund(A, 10n * G); c.fund(B, 10n * G);
    c.exec(A, "found_charter", ["X Charter", G, 3600, 3600]);
    expect(() => c.exec(B, "add_article", [0, art])).toThrow(UserError);
  });
  it("pages lists newest first", () => {
    const c = new SimCourt(); c.fund(A, 10n * G);
    c.exec(A, "found_charter", ["One", G, 3600, 3600]); c.exec(A, "found_charter", ["Two", G, 3600, 3600]);
    const list = view(c, "list_charters", [0, 25]);
    expect(list[0].title).toBe("Two");
  });
  it("seals the exhibits at the first hearing and the appeal reuses them", () => {
    const c = court();
    c.exec(B, "file_case", [0, "Cleo broke my ladder.", "Cleo returned my ladder with a cracked rail after misuse of the ladder at the weekend.", "1", "https://example.org/photo", ""], G / 2n);
    c.exec(C, "answer_case", [0, "The ladder was already cracked at hand-over, so there was only ordinary wear.", "1", ""], G / 2n);
    expect(view(c, "get_case", [0]).sealed).toBe(false);
    expect(view(c, "exhibits_of", [0]).sealed).toBe(false);
    c.exec(D, "hear", [0]);
    const sealed = view(c, "exhibits_of", [0]);
    expect(sealed.sealed).toBe(true);
    expect(sealed.flags).toEqual(["READ", "NONE"]);
    expect(view(c, "get_case", [0]).sealed).toBe(true);
  });
  it("matches precedent on what the parties pleaded, not on what the bench cited", () => {
    const c = court();
    c.exec(B, "file_case", [0, "Cleo broke my ladder.", "The borrower did not return the borrowed tool in the condition it was received, because the tool came back with a cracked rail.", "1", "", ""], G / 2n);
    c.exec(C, "answer_case", [0, "The ladder was already cracked at hand-over, so there was only ordinary wear.", "1", ""], G / 2n);
    c.exec(D, "hear", [0]); c.advance(10 * 3600); c.exec(D, "finalize", [0]);
    const docket = view(c, "docket_for", [0, "1"]);
    expect(docket.length).toBe(1);
    expect(docket[0].articles).toEqual([1]);
  });
});
