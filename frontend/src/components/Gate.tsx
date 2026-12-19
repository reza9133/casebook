import { CHAIN } from "../config";
import { useWallet } from "../state/wallet";
import { RingSpinner } from "./Spinners";

/** Explains what is missing before a write: a wallet, or the right network. Renders nothing when all is well. */
export function Gate({ what = "do this" }: { what?: string }) {
  const w = useWallet();
  if (w.status === "connected" && w.onStudionet) return null;
  if (w.status !== "connected")
    return (
      <div className="notice info gate" data-testid="gate-connect">
        <div className="row"><div className="grow"><b>Connect a wallet to {what}.</b><p className="small">Reading the court never needs one; writing does, because every action is a signed transaction.</p></div>
          <button className="btn sm" onClick={() => window.dispatchEvent(new Event("casebook:connect"))}>Connect wallet</button></div>
      </div>
    );
  return (
    <div className="notice warn gate" data-testid="gate-network">
      <div className="row"><div className="grow"><b>Wrong network.</b><p className="small">Your wallet is on chain {w.chainId ?? "?"}. Switch to {CHAIN.name} (chain {CHAIN.id}) to {what}.</p></div>
        <button className="btn sm" onClick={() => w.switchNetwork()} disabled={w.switching}>{w.switching ? <><RingSpinner /> Switching…</> : `Switch to ${CHAIN.name}`}</button></div>
    </div>
  );
}

export function useCanWrite(): boolean {
  const w = useWallet();
  return w.status === "connected" && w.onStudionet;
}
