import { describe, expect, it } from "vitest";
import { decodeReceiptResult, plain } from "../src/lib/chain/decode";

describe("decodeReceiptResult", () => {
  it("is tolerant of empty and unknown shapes", () => {
    expect(decodeReceiptResult(undefined).kind).toBe("unknown");
    expect(decodeReceiptResult("").kind).toBe("unknown");
  });
  it("reads an error text when the first byte is not 0", () => {
    const bytes = new Uint8Array([1, ...new TextEncoder().encode("boom")]);
    expect(decodeReceiptResult(bytes)).toEqual({ kind: "error", value: "boom" });
  });
  it("reads status/payload objects", () => {
    expect(decodeReceiptResult({ status: "return", payload: "ok" })).toEqual({ kind: "return", value: "ok" });
    expect(decodeReceiptResult({ status: "rollback", payload: "no" })).toEqual({ kind: "error", value: "no" });
  });
  it("flattens maps and bigints", () => {
    expect(plain(new Map([["a", 1n]]))).toEqual({ a: 1 });
    expect(plain([2n, 3n])).toEqual([2, 3]);
  });
});
