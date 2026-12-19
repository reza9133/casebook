import { SimCourt, UserError } from "./sim-court";
import type { Arg, Backend, TxOutcome, TxProgress, WriteRequest } from "./types";
import { CHAIN_PARAMS, type Eip1193Provider, type ProviderDetail } from "../wallet/eip6963";
import { CHAIN } from "../../config";

export const PERSONAS = [
  { name: "Alice", role: "Founder", address: "0xa11ce00000000000000000000000000000000001" },
  { name: "Bram", role: "Claimant", address: "0xb4a3000000000000000000000000000000000002" },
  { name: "Cleo", role: "Respondent", address: "0xc1e0000000000000000000000000000000000003" },
  { name: "Dara", role: "Bystander", address: "0xda4a000000000000000000000000000000000004" },
] as const;

const FLAG = "casebook.sandbox";
export const sandboxEnabled = (): boolean => {
  try {
    return localStorage.getItem(FLAG) === "1" || /[?&]sandbox=1\b/.test(location.search + location.hash);
  } catch {
    return /[?&]sandbox=1\b/.test(location.search);
  }
};
export const setSandbox = (on: boolean) => {
  try {
    if (on) localStorage.setItem(FLAG, "1");
    else localStorage.removeItem(FLAG);
  } catch { /* storage can be blocked */ }
};
const speed = (): number => {
  try { return Number(localStorage.getItem("casebook.sandbox.speed") || "1"); } catch { return 1; }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms * speed()));

// ------------------------------------------------------------------ the wallet sheet bus
export type SheetRequest =
  | { kind: "connect"; persona: number }
  | { kind: "network"; add: boolean }
  | { kind: "tx"; method: string; summary: string; value: bigint; fee: string };
export type SheetAnswer = { ok: boolean; persona?: number };
type SheetListener = (req: SheetRequest | null, resolve: (a: SheetAnswer) => void) => void;
const sheetListeners = new Set<SheetListener>();
export const onSheet = (fn: SheetListener) => { sheetListeners.add(fn); return () => { sheetListeners.delete(fn); }; };
function askSheet(req: SheetRequest): Promise<SheetAnswer> {
  return new Promise((resolve) => {
    if (sheetListeners.size === 0) return resolve({ ok: true, persona: req.kind === "connect" ? req.persona : undefined });
    sheetListeners.forEach((l) => l(req, resolve));
  });
}

// ------------------------------------------------------------------ the sandbox wallet (an EIP-1193 provider)
class SandboxWallet implements Eip1193Provider {
  chainId = "0x1"; // starts on Ethereum so that the "switch network" step is real
  persona = 0;
  permitted = false;
  knowsStudionet = false;
  private listeners: Record<string, Set<(...a: any[]) => void>> = {};
  constructor(private court: SimCourt) {}

  on(ev: string, fn: (...a: any[]) => void) { (this.listeners[ev] ??= new Set()).add(fn); }
  removeListener(ev: string, fn: (...a: any[]) => void) { this.listeners[ev]?.delete(fn); }
  private emit(ev: string, ...a: any[]) { this.listeners[ev]?.forEach((f) => f(...a)); }
  get address() { return PERSONAS[this.persona].address; }

  setPersona(i: number) { this.persona = i; if (this.permitted) this.emit("accountsChanged", [this.address]); }

  async request({ method, params }: { method: string; params?: any }): Promise<any> {
    switch (method) {
      case "eth_chainId": return this.chainId;
      case "net_version": return String(parseInt(this.chainId, 16));
      case "eth_accounts": return this.permitted ? [this.address] : [];
      case "eth_requestAccounts": {
        if (this.permitted) return [this.address];
        const ans = await askSheet({ kind: "connect", persona: this.persona });
        if (!ans.ok) throw Object.assign(new Error("User rejected the request."), { code: 4001 });
        if (typeof ans.persona === "number") this.persona = ans.persona;
        this.permitted = true;
        return [this.address];
      }
      case "wallet_revokePermissions": this.permitted = false; this.emit("accountsChanged", []); return null;
      case "wallet_switchEthereumChain": {
        const id = String(params?.[0]?.chainId).toLowerCase();
        if (id === this.chainId) return null;
        if (id !== CHAIN.hexId || !this.knowsStudionet)
          throw Object.assign(new Error(`Unrecognized chain ID "${id}". Try adding the chain using wallet_addEthereumChain first.`), { code: 4902 });
        this.chainId = id; this.emit("chainChanged", id); return null;
      }
      case "wallet_addEthereumChain": {
        const p = params?.[0];
        if (String(p?.chainId).toLowerCase() !== CHAIN_PARAMS.chainId) throw new Error("Only Studionet can be added in the sandbox.");
        const ans = await askSheet({ kind: "network", add: true });
        if (!ans.ok) throw Object.assign(new Error("User rejected the request."), { code: 4001 });
        this.knowsStudionet = true; this.chainId = CHAIN.hexId; this.emit("chainChanged", this.chainId); return null;
      }
      case "eth_getBalance": return "0x" + this.court.balance(String(params?.[0] ?? this.address)).toString(16);
      default: throw Object.assign(new Error(`The sandbox wallet does not support ${method}.`), { code: -32601 });
    }
  }
}

const walletIcon =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='#1A2238'/><path d='M14 22h32a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6V24' fill='none' stroke='#F6F1E6' stroke-width='3'/><circle cx='42' cy='35' r='3.4' fill='#A67C2E'/></svg>`);

// ------------------------------------------------------------------ seed
function seed(court: SimCourt) {
  const [alice, bram, cleo, dara] = PERSONAS.map((p) => p.address);
  PERSONAS.forEach((p) => court.fund(p.address, 100n * 10n ** 18n));
  const at = (rel: number) => { court.offset = rel; };
  const G = 10n ** 18n;
  const H = 3600, D = 86400;

  at(-3 * D);
  court.exec(alice, "found_charter", ["Neighbourhood Tool-Share Covenant", G / 2n, 12 * H, 6 * H]);
  [
    "A borrower must return a borrowed tool in the condition it was received, allowing for ordinary wear.",
    "A lender may not charge a fee for lending a tool to a neighbour.",
    "A borrower who damages a tool through misuse must repair or replace it within fourteen days.",
    "The condition of a tool at hand-over is judged on the photographs taken at hand-over.",
  ].forEach((t) => court.exec(alice, "add_article", [0, t]));
  court.exec(alice, "ratify", [0]);

  at(-3 * D + H);
  court.exec(bram, "file_case", [0, "Cleo returned my ladder with a cracked rail and must replace it.",
    "I lent Cleo my aluminium ladder. She returned it with a cracked rail, caused by misuse as she stood on the top step. The photographs at hand-over show a sound ladder.",
    "1,3", "https://example.org/ladder-handover-photos", ""], G / 2n);
  at(-3 * D + 2 * H);
  court.exec(cleo, "answer_case", [0, "The ladder was already cracked at hand-over, as the photographs show. Any damage is ordinary wear, not misuse.", "1,4", ""], G / 2n);
  at(-3 * D + 3 * H);
  court.exec(dara, "hear", [0]);
  at(-3 * D + 10 * H);
  court.exec(dara, "finalize", [0]);

  at(-2 * D);
  court.exec(dara, "file_case", [0, "Bram charged me a fee for lending his drill.",
    "Bram lent me his drill for the weekend and asked for a fee of two GEN. Article 2 says a lender may not charge a fee for lending a tool to a neighbour.",
    "2", "", ""], G / 2n);
  at(-2 * D + H);
  court.exec(bram, "answer_case", [1, "The fee covered the cost of replacing worn drill bits, not the lending itself. It was a repair deposit, so no fee was charged for lending.", "2", ""], G / 2n);
  at(-2 * D + 2 * H);
  court.exec(alice, "hear", [1]);
  at(-2 * D + 9 * H);
  court.exec(alice, "finalize", [1]);

  at(-3 * H);
  court.exec(bram, "file_case", [0, "Cleo has not repaired the lawnmower she damaged.",
    "Cleo borrowed my lawnmower and damaged the blade through misuse by mowing over stones. Under article 3 she must repair or replace it within fourteen days, and the fourteen days passed.",
    "1,3", "", ""], G / 2n);
  at(-2 * H);
  court.exec(cleo, "answer_case", [2, "The blade was worn when I borrowed it, as the photographs at hand-over show. I owe nothing beyond ordinary wear.", "1,4", ""], G / 2n);
  at(-H);
  court.exec(dara, "hear", [2]);

  at(-2 * H);
  court.exec(dara, "file_case", [0, "Bram has not returned my garden shears.",
    "I lent Bram my garden shears a month ago. He has not returned them, and article 1 says a borrower must return a borrowed tool in the condition it was received.",
    "1", "", ""], G / 2n);

  at(-2 * D);
  court.exec(cleo, "found_charter", ["Open Source Maintainers' Code", G, 2 * D, D]);
  [
    "A maintainer must reply to a security report within seven days of receiving it.",
    "Credit for a contribution stays with the contributor in the changelog of every release.",
    "A maintainer may close an issue that has no reproduction steps after fourteen days.",
  ].forEach((t) => court.exec(cleo, "add_article", [1, t]));
  court.exec(cleo, "ratify", [1]);

  at(-H);
  court.exec(dara, "found_charter", ["Book Club Lending Rules", G / 4n, 6 * H, 3 * H]);
  court.exec(dara, "add_article", [2, "Every member must pass a borrowed book on to the next member within one month."]);

  at(0);
}

// ------------------------------------------------------------------ the backend
export interface Sandbox {
  court: SimCourt;
  wallet: SandboxWallet;
  backend: Backend;
  providers: ProviderDetail[];
}

let instance: Sandbox | null = null;
export function getSandbox(): Sandbox {
  if (instance) return instance;
  const court = new SimCourt();
  seed(court);
  const wallet = new SandboxWallet(court);
  const fakeHash = () => "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

  const backend: Backend = {
    kind: "sandbox",
    async read(method, args: Arg[]) {
      await sleep(120);
      try { return court.view(method, args); } catch (e) { throw e instanceof UserError ? new Error(e.message) : e; }
    },
    async balanceOf(a) { return court.balance(a); },
    async write(req: WriteRequest, onProgress: (p: TxProgress) => void): Promise<TxOutcome> {
      onProgress({ phase: "preparing" });
      await sleep(250);
      onProgress({ phase: "wallet" });
      const summary = `${req.method}(${req.args.map((a) => (typeof a === "string" ? (a.length > 28 ? `"${a.slice(0, 26)}…"` : `"${a}"`) : String(a))).join(", ")})`;
      const ans = await askSheet({ kind: "tx", method: req.method, summary, value: req.value ?? 0n, fee: req.ai ? "≈ 0.012 GEN" : "≈ 0.002 GEN" });
      if (!ans.ok) throw Object.assign(new Error("You rejected the request in your wallet."), { rejected: true });
      const hash = fakeHash();
      onProgress({ phase: "submitted", hash });
      const notes = req.ai ? ["proposing", "committing", "revealing"] : ["proposing", "committing"];
      const t0 = Date.now();
      for (const n of notes) {
        await sleep(req.ai ? 2200 : 900);
        onProgress({ phase: "consensus", hash, note: n, elapsed: Math.round((Date.now() - t0) / 1000) });
      }
      try {
        const returned = court.exec(req.account, req.method, req.args, req.value ?? 0n);
        onProgress({ phase: "done", hash });
        return { hash, accepted: true, ok: true, returned };
      } catch (e) {
        onProgress({ phase: "done", hash });
        if (e instanceof UserError) return { hash, accepted: true, ok: false, error: e.message };
        throw e;
      }
    },
  };

  const providers: ProviderDetail[] = [
    { info: { uuid: "casebook-sandbox-wallet", name: "Sandbox Wallet", icon: walletIcon, rdns: "app.casebook.sandbox" }, provider: wallet },
  ];
  instance = { court, wallet, backend, providers };
  return instance;
}
