import { CHAIN } from "../../config";

export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | Record<string, unknown> }): Promise<any>;
  on?(event: string, listener: (...args: any[]) => void): void;
  removeListener?(event: string, listener: (...args: any[]) => void): void;
}

export interface ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

export interface ProviderDetail {
  info: ProviderInfo;
  provider: Eip1193Provider;
}

/**
 * EIP-6963 multi injected provider discovery.
 * The page asks every wallet to announce itself and keeps the list; there is no reliance on window.ethereum.
 */
export function discoverProviders(onChange: (list: ProviderDetail[]) => void): () => void {
  const found = new Map<string, ProviderDetail>();
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<ProviderDetail>).detail;
    if (!detail?.info?.uuid || !detail.provider) return;
    found.set(detail.info.uuid, detail);
    onChange([...found.values()]);
  };
  window.addEventListener("eip6963:announceProvider", handler);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  return () => window.removeEventListener("eip6963:announceProvider", handler);
}

export const parseChainId = (v: unknown): number | null => {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = v.startsWith("0x") ? parseInt(v, 16) : parseInt(v, 10);
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

export const CHAIN_PARAMS = {
  chainId: CHAIN.hexId,
  chainName: CHAIN.name,
  nativeCurrency: { name: "GEN Token", symbol: CHAIN.symbol, decimals: CHAIN.decimals },
  rpcUrls: [CHAIN.rpcUrl],
  blockExplorerUrls: [CHAIN.explorer],
};

/** Ask the wallet to move to Studionet; add the network first when the wallet does not know it. */
export async function switchToStudionet(provider: Eip1193Provider): Promise<void> {
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN.hexId }] });
  } catch (err: any) {
    const code = err?.code ?? err?.data?.originalError?.code;
    const msg = String(err?.message || "");
    if (code === 4902 || code === -32603 || /unrecogni[sz]ed chain|not (been )?added|unknown chain/i.test(msg)) {
      await provider.request({ method: "wallet_addEthereumChain", params: [CHAIN_PARAMS] });
      return;
    }
    throw err;
  }
}

export function isUserRejection(err: any): boolean {
  const code = err?.code ?? err?.cause?.code ?? err?.data?.originalError?.code;
  return code === 4001 || code === "ACTION_REJECTED" || /user (rejected|denied|cancel)/i.test(String(err?.message || ""));
}

export function describeError(err: any): string {
  if (isUserRejection(err)) return "You rejected the request in your wallet.";
  const msg: string = err?.shortMessage || err?.details || err?.message || String(err);
  if (/insufficient funds/i.test(msg)) return "Your wallet does not hold enough GEN for the stake plus network fees.";
  return msg.length > 420 ? msg.slice(0, 417) + "…" : msg;
}
