import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { AI_BUDGET_PER_ROUND, CHAIN, CONTRACT_ADDRESS } from "../../config";
import { describeError, isUserRejection } from "../wallet/eip6963";
import { decodeReceiptResult, plain } from "./decode";
import type { Arg, Backend, TxOutcome, TxProgress, WriteRequest } from "./types";

const POLL_MS = 3000;
const MAX_WAIT_MS = 25 * 60 * 1000;

let readClient: ReturnType<typeof createClient> | null = null;
const reader = () => (readClient ??= createClient({ chain: studionet, endpoint: CHAIN.rpcUrl }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keeps at most a few RPC reads in flight so a page full of cards does not trip the node's rate limit. */
const MAX_INFLIGHT = 4;
let inflight = 0;
const waiting: Array<() => void> = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (inflight >= MAX_INFLIGHT) await new Promise<void>((r) => waiting.push(r));
  inflight++;
  try {
    return await fn();
  } finally {
    inflight--;
    waiting.shift()?.();
  }
}

function toCalldata(a: Arg): any {
  return typeof a === "number" ? BigInt(a) : a;
}

async function retryRead<T>(fn: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      await sleep(600 * (i + 1));
    }
  }
  throw last;
}

export const liveBackend: Backend = {
  kind: "live",

  async read(method, args) {
    const value = await slot(() =>
      retryRead(() =>
        reader().readContract({
          address: CONTRACT_ADDRESS,
          functionName: method,
          args: args.map(toCalldata),
        } as any),
      ),
    );
    return plain(value);
  },

  async balanceOf(address) {
    const hex = (await reader().request({ method: "eth_getBalance", params: [address, "latest"] } as any)) as string;
    return BigInt(hex);
  },

  async write(req: WriteRequest, onProgress: (p: TxProgress) => void): Promise<TxOutcome> {
    const started = Date.now();
    const client = createClient({
      chain: studionet,
      endpoint: CHAIN.rpcUrl,
      account: req.account as `0x${string}`,
      provider: req.provider as any,
    });
    const args = req.args.map(toCalldata);
    onProgress({ phase: "preparing" });

    let fees: any;
    if (req.method === "withdraw") {
      try {
        fees = await client.estimateTransactionFeesForWrite({
          address: CONTRACT_ADDRESS,
          functionName: req.method,
          account: req.account as any,
          args,
          value: req.value ?? 0n,
        } as any);
      } catch {
        fees = await client.estimateTransactionFees();
      }
    } else {
      fees = await client.estimateTransactionFees(req.ai ? { executionBudgetPerRound: AI_BUDGET_PER_ROUND } : undefined);
    }

    onProgress({ phase: "wallet" });
    let hash: string;
    try {
      hash = (await client.writeContract({
        address: CONTRACT_ADDRESS,
        functionName: req.method,
        args,
        value: req.value ?? 0n,
        fees,
      } as any)) as string;
    } catch (err) {
      if (isUserRejection(err)) throw Object.assign(new Error(describeError(err)), { rejected: true });
      throw new Error(describeError(err));
    }
    if (typeof hash !== "string") hash = "0x" + Array.from(hash as any as Uint8Array).map((b) => b.toString(16).padStart(2, "0")).join("");

    onProgress({ phase: "submitted", hash });
    while (Date.now() - started < MAX_WAIT_MS) {
      await sleep(POLL_MS);
      let tx: any;
      try {
        tx = await client.getTransaction({ hash: hash as any });
      } catch {
        continue; // the node may not know the hash for a moment
      }
      const life = tx?.lifecycle;
      const elapsed = Math.round((Date.now() - started) / 1000);
      if (!life || life.state === "processing") {
        onProgress({ phase: "consensus", hash, note: life?.phase ?? "pending", elapsed });
        continue;
      }
      if (life.state === "canceled") return { hash, accepted: false, ok: false, error: "The transaction was canceled." };
      // decided or finalized
      const outcome = life.outcome as string | undefined;
      const vote = String(tx.resultName ?? "").toUpperCase();
      const accepted = outcome ? outcome === "accepted" : !["DISAGREE", "MAJORITY_DISAGREE", "NO_MAJORITY", "TIMEOUT"].includes(vote);
      if (!accepted) {
        return { hash, accepted: false, ok: false, error: `The validators did not reach consensus (${outcome ?? vote ?? "no majority"}). Nothing changed; you can call it again.` };
      }
      const receipts = tx.consensus_data?.leader_receipt;
      const receipt = Array.isArray(receipts) ? receipts[0] : receipts;
      const execution = String(receipt?.execution_result ?? tx.txExecutionResultName ?? "").toUpperCase();
      const decoded = decodeReceiptResult(receipt?.result);
      const ok = execution ? ["SUCCESS", "FINISHED_WITH_RETURN"].includes(execution) : decoded.kind !== "error";
      onProgress({ phase: "done", hash, elapsed });
      if (!ok) {
        const stderr = String(receipt?.genvm_result?.stderr ?? "").trim().split("\n").pop();
        const text = decoded.kind === "error" && decoded.value ? decoded.value : receipt?.error || stderr || "The contract refused the call.";
        return { hash, accepted: true, ok: false, error: cleanContractError(String(text)) };
      }
      return { hash, accepted: true, ok: true, returned: decoded.kind === "return" ? plain(decoded.value) : undefined };
    }
    return { hash, accepted: false, ok: false, error: "Timed out waiting for the validators. The transaction may still complete; check the explorer." };
  },
};

function cleanContractError(text: string): string {
  const m = /UserError\(['"]?(.*?)['"]?\)/s.exec(text);
  return (m ? m[1] : text).replace(/^\[?\w*_?ERROR\]?\s*/i, "").trim() || text;
}
