import { describe, expect, it } from "vitest";
import { formatUnits, gen, parseUnits, short, sameAddr, fmtDuration, roman, isEvmAddress, parseArticles, isPublicHttps, cleanPreview } from "../src/lib/format";

describe("format", () => {
  it("formats wei exactly with BigInt", () => {
    expect(formatUnits(10n ** 18n)).toBe("1");
    expect(formatUnits(5n * 10n ** 17n)).toBe("0.5");
    expect(formatUnits(1n)).toBe("<0.0001");
    expect(formatUnits(0n)).toBe("0");
    expect(gen("1000000000000000000000000")).toContain("1");
  });
  it("parses decimal input and refuses garbage", () => {
    expect(parseUnits("1")).toBe(10n ** 18n);
    expect(parseUnits("0.001")).toBe(10n ** 15n);
    expect(parseUnits("abc")).toBeNull();
    expect(parseUnits("1.0000000000000000001")).toBeNull();
    expect(parseUnits("-1")).toBeNull();
  });
  it("shortens and compares addresses", () => {
    expect(short("0x5B9C6b564C6De03f49137C89EA636A3E59d9cf5b")).toMatch(/^0x5B9C.*cf5b$/);
    expect(sameAddr("0xAbC", "0xabc")).toBe(true);
    expect(sameAddr(undefined, "0xabc")).toBe(false);
  });
  it("validates addresses, article lists and urls", () => {
    expect(isEvmAddress("0x5B9C6b564C6De03f49137C89EA636A3E59d9cf5b")).toBe(true);
    expect(isEvmAddress("0x123")).toBe(false);
    expect(parseArticles("1, 3,3")).toEqual(expect.arrayContaining([1, 3]));
    expect(isPublicHttps("https://example.org/x")).toBe(true);
    expect(isPublicHttps("http://example.org/x")).toBe(false);
    expect(isPublicHttps("https://localhost/x")).toBe(false);
  });
  it("renders durations, numerals and strips angle brackets", () => {
    expect(fmtDuration(3600)).toMatch(/1/);
    expect(roman(4)).toBe("IV");
    expect(cleanPreview("a <b>  c")).toBe("a \uff1cb\uff1e c");
    expect(cleanPreview("late when >5 days")).not.toBe(cleanPreview("late when <5 days"));
  });
});
