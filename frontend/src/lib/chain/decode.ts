import { abi } from "genlayer-js";

export type Decoded = { kind: "return"; value: unknown } | { kind: "error"; value: string } | { kind: "unknown"; value?: unknown };

function toBytes(raw: string): Uint8Array | null {
  try {
    if (/^0x[0-9a-fA-F]*$/.test(raw)) {
      const hex = raw.slice(2);
      const out = new Uint8Array(hex.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      return out;
    }
    const bin = atob(raw);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Reads the result of a leader receipt: a leading 0 byte means "returned" followed by calldata, anything else is an error text. */
export function decodeReceiptResult(result: unknown): Decoded {
  let raw: unknown = result;
  if (raw && typeof raw === "object" && !(raw instanceof Uint8Array)) {
    const o = raw as Record<string, unknown>;
    if ("raw" in o) raw = o.raw;
    else if ("payload" in o && "status" in o) {
      return String(o.status).toLowerCase() === "return" ? { kind: "return", value: o.payload } : { kind: "error", value: String(o.payload) };
    }
  }
  let bytes: Uint8Array | null = null;
  if (typeof raw === "string") bytes = toBytes(raw);
  else if (raw instanceof Uint8Array) bytes = raw;
  if (!bytes || bytes.length === 0) return { kind: "unknown" };
  if (bytes[0] === 0) {
    try {
      return { kind: "return", value: abi.calldata.decode(bytes.slice(1)) };
    } catch {
      return { kind: "unknown" };
    }
  }
  return { kind: "error", value: new TextDecoder().decode(bytes.slice(1)) };
}

/** Turns a decoded calldata value (Map, bigint, …) into plain JS. */
export function plain(value: unknown): unknown {
  if (typeof value === "bigint") return Number(value) <= Number.MAX_SAFE_INTEGER ? Number(value) : value.toString();
  if (value instanceof Map) return Object.fromEntries([...value].map(([k, v]) => [String(k), plain(v)]));
  if (Array.isArray(value)) return value.map(plain);
  return value;
}
