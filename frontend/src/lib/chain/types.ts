import type { Eip1193Provider } from "../wallet/eip6963";

export type Arg = string | number | bigint | boolean;

export interface TxProgress {
  phase: "preparing" | "wallet" | "submitted" | "consensus" | "done";
  hash?: string;
  /** What the network is doing right now, when the node says so. */
  note?: string;
  elapsed?: number;
}

export interface TxOutcome {
  hash: string;
  /** Validators reached consensus on the transaction. */
  accepted: boolean;
  /** …and the contract executed without raising. */
  ok: boolean;
  returned?: unknown;
  error?: string;
}

export interface WriteRequest {
  account: string;
  provider: Eip1193Provider;
  method: string;
  args: Arg[];
  value?: bigint;
  /** True when the call runs the validators' models (needs an execution budget). */
  ai?: boolean;
}

export interface Backend {
  kind: "live" | "sandbox";
  read(method: string, args: Arg[]): Promise<unknown>;
  write(req: WriteRequest, onProgress: (p: TxProgress) => void): Promise<TxOutcome>;
  balanceOf(address: string): Promise<bigint>;
}

/** Methods whose execution runs a model call on every validator. */
export const AI_METHODS = new Set(["ratify", "hear", "hear_appeal"]);
