import { CHAIN } from "../config";

export function formatUnits(value: bigint, decimals = CHAIN.decimals, maxFrac = 4): string {
  const neg = value < 0n;
  const v = neg ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  let frac = (v % base).toString().padStart(decimals, "0");
  frac = frac.slice(0, maxFrac).replace(/0+$/, "");
  // a non-zero amount must never read as "0"
  if (v > 0n && whole === 0n && !frac) return (neg ? "-" : "") + "<" + (maxFrac > 0 ? "0." + "0".repeat(maxFrac - 1) + "1" : "1");
  const w = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + (frac ? `${w}.${frac}` : w);
}

/** wei (string | bigint) → "1.25 GEN" */
export function gen(wei: string | bigint | number, maxFrac = 4): string {
  const v = typeof wei === "bigint" ? wei : BigInt(wei);
  return `${formatUnits(v, CHAIN.decimals, maxFrac)} ${CHAIN.symbol}`;
}

/** Decimal text → wei. Returns null when the text is not a plain non-negative decimal. */
export function parseUnits(text: string, decimals = CHAIN.decimals): bigint | null {
  const t = text.trim();
  if (!/^\d*(\.\d*)?$/.test(t) || t === "" || t === ".") return null;
  const [w, f = ""] = t.split(".");
  if (f.length > decimals) return null;
  return BigInt(w || "0") * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}

export const short = (a: string, head = 6, tail = 4) =>
  a && a.length > head + tail + 2 ? `${a.slice(0, head)}…${a.slice(-tail)}` : a;

export const sameAddr = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return h ? `${d}d ${h}h` : `${d}d`;
  if (h > 0) return m ? `${h}h ${m}m` : `${h}h`;
  return `${m}m ${s % 60 ? `${s % 60}s` : ""}`.trim();
}

export function fmtWindow(seconds: number): string {
  if (seconds % 86400 === 0) return `${seconds / 86400} day${seconds === 86400 ? "" : "s"}`;
  if (seconds % 3600 === 0) return `${seconds / 3600} hour${seconds === 3600 ? "" : "s"}`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${seconds}s`;
}

export function fmtDate(ts: number): string {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function fmtDay(ts: number): string {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export const roman = (n: number): string => {
  const map: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  let v = Math.max(1, n);
  for (const [k, s] of map) while (v >= k) { out += s; v -= k; }
  return out;
};

export const isEvmAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a.trim());

export function parseArticles(text: string): number[] {
  return text.split(",").map((x) => parseInt(x.trim(), 10)).filter((n) => Number.isFinite(n));
}

export function isPublicHttps(url: string): boolean {
  if (!url) return true;
  if (url.length > 300 || /[^\x21-\x7e]/.test(url)) return false;
  const m = /^https:\/\/([^/?#\s]+)([/?#]\S*)?$/.exec(url);
  if (!m) return false;
  const host = m[1].toLowerCase();
  if (host.includes("@") || host.includes(":")) return false;
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((x) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(x))) return false;
  const tld = labels[labels.length - 1];
  const bad = ["local", "localhost", "internal", "lan", "home", "corp", "intranet", "test", "invalid", "onion", "arpa"];
  if (tld.length < 2 || !(/^[a-z]+$/.test(tld) || tld.startsWith("xn--")) || bad.includes(tld)) return false;
  for (let i = 0; i + 3 < labels.length + 0 && i <= labels.length - 4; i++) {
    if (labels.slice(i, i + 4).every((x) => /^\d+$/.test(x))) return false;
  }
  return !["nip.io", "sslip.io", "xip.io", "localtest.me", "lvh.me"].some((s) => host === s || host.endsWith("." + s));
}

/** Plain text the contract would store: ASCII angle brackets become the full-width forms (so a comparison keeps its direction and nothing can close a prompt tag), whitespace collapses. */
export const cleanPreview = (s: string) => s.replace(/</g, "\uff1c").replace(/>/g, "\uff1e").split(/\s+/).filter(Boolean).join(" ");
