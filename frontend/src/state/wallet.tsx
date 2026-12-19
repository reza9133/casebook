import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CHAIN } from "../config";
import {
  describeError, discoverProviders, isUserRejection, parseChainId, switchToStudionet,
  type Eip1193Provider, type ProviderDetail,
} from "../lib/wallet/eip6963";
import { useMode } from "./mode";

type Status = "disconnected" | "connecting" | "connected";

interface WalletCtx {
  providers: ProviderDetail[];
  status: Status;
  active?: ProviderDetail;
  provider?: Eip1193Provider;
  account?: string;
  chainId: number | null;
  onStudionet: boolean;
  balance?: bigint;
  error?: string;
  switching: boolean;
  connect(d: ProviderDetail): Promise<void>;
  disconnect(): Promise<void>;
  switchNetwork(): Promise<void>;
  refreshBalance(): void;
  clearError(): void;
}

const Ctx = createContext<WalletCtx | null>(null);
const KEY = "casebook.wallet.rdns";
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return null; } },
  set: (v: string) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } },
  del: () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } },
};

export function WalletProvider({ children }: { children: ReactNode }) {
  const { mode, sandbox, backend } = useMode();
  const [discovered, setDiscovered] = useState<ProviderDetail[]>([]);
  const [status, setStatus] = useState<Status>("disconnected");
  const [active, setActive] = useState<ProviderDetail>();
  const [account, setAccount] = useState<string>();
  const [chainId, setChainId] = useState<number | null>(null);
  const [balance, setBalance] = useState<bigint>();
  const [error, setError] = useState<string>();
  const [switching, setSwitching] = useState(false);
  const restored = useRef(false);

  // EIP-6963 discovery (real wallets) — in the sandbox only the sandbox wallet is offered.
  useEffect(() => {
    if (mode === "sandbox") { setDiscovered(sandbox!.providers); return; }
    return discoverProviders(setDiscovered);
  }, [mode, sandbox]);

  const refreshBalance = useCallback(() => {
    if (!account) return;
    backend.balanceOf(account).then(setBalance).catch(() => setBalance(undefined));
  }, [account, backend]);

  useEffect(() => { refreshBalance(); }, [refreshBalance, chainId]);
  useEffect(() => {
    if (!account) return;
    const t = setInterval(refreshBalance, 20000);
    return () => clearInterval(t);
  }, [account, refreshBalance]);

  const reset = useCallback(() => {
    setStatus("disconnected"); setActive(undefined); setAccount(undefined); setChainId(null); setBalance(undefined);
  }, []);

  // Listen to the active wallet's events for as long as it is connected.
  useEffect(() => {
    const p = active?.provider;
    if (!p?.on) return;
    const onAccounts = (accs: string[]) => {
      if (!accs || accs.length === 0) { store.del(); reset(); } else setAccount(accs[0]);
    };
    const onChain = (id: unknown) => setChainId(parseChainId(id));
    const onDisconnect = () => { store.del(); reset(); };
    p.on("accountsChanged", onAccounts);
    p.on("chainChanged", onChain);
    p.on("disconnect", onDisconnect);
    return () => {
      p.removeListener?.("accountsChanged", onAccounts);
      p.removeListener?.("chainChanged", onChain);
      p.removeListener?.("disconnect", onDisconnect);
    };
  }, [active, reset]);

  const connect = useCallback(async (d: ProviderDetail) => {
    setError(undefined); setStatus("connecting");
    try {
      const accs: string[] = await d.provider.request({ method: "eth_requestAccounts" });
      if (!accs?.length) throw new Error("The wallet returned no account.");
      const id = parseChainId(await d.provider.request({ method: "eth_chainId" }));
      setActive(d); setAccount(accs[0]); setChainId(id); setStatus("connected");
      store.set(d.info.rdns);
    } catch (err) {
      setStatus("disconnected");
      if (!isUserRejection(err)) setError(describeError(err));
    }
  }, []);

  // Silent reconnect: only for a wallet the visitor connected earlier and never disconnected.
  useEffect(() => {
    if (restored.current || status !== "disconnected") return;
    const rdns = store.get();
    if (!rdns) return;
    const d = discovered.find((x) => x.info.rdns === rdns);
    if (!d) return;
    restored.current = true;
    (async () => {
      try {
        const accs: string[] = await d.provider.request({ method: "eth_accounts" });
        if (accs?.length) {
          const id = parseChainId(await d.provider.request({ method: "eth_chainId" }));
          setActive(d); setAccount(accs[0]); setChainId(id); setStatus("connected");
        } else store.del();
      } catch { /* leave disconnected */ }
    })();
  }, [discovered, status]);

  const disconnect = useCallback(async () => {
    const p = active?.provider;
    store.del();
    reset();
    try { await p?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }); } catch { /* not every wallet supports it */ }
  }, [active, reset]);

  const switchNetwork = useCallback(async () => {
    if (!active) return;
    setSwitching(true); setError(undefined);
    try {
      await switchToStudionet(active.provider);
      setChainId(parseChainId(await active.provider.request({ method: "eth_chainId" })));
    } catch (err) {
      if (!isUserRejection(err)) setError(describeError(err));
    } finally { setSwitching(false); }
  }, [active]);

  const value = useMemo<WalletCtx>(() => ({
    providers: discovered, status, active, provider: active?.provider, account, chainId,
    onStudionet: chainId === CHAIN.id, balance, error, switching,
    connect, disconnect, switchNetwork, refreshBalance, clearError: () => setError(undefined),
  }), [discovered, status, active, account, chainId, balance, error, switching, connect, disconnect, switchNetwork, refreshBalance]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}
