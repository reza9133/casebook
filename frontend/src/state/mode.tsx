import { createContext, useContext, useMemo, type ReactNode } from "react";
import { liveBackend } from "../lib/chain/live";
import { getSandbox, sandboxEnabled, setSandbox, type Sandbox } from "../lib/chain/sandbox";
import type { Backend } from "../lib/chain/types";

interface ModeCtx {
  mode: "live" | "sandbox";
  backend: Backend;
  sandbox?: Sandbox;
  enterSandbox(): void;
  leaveSandbox(): void;
  resetSandbox(): void;
}
const Ctx = createContext<ModeCtx | null>(null);

export function ModeProvider({ children }: { children: ReactNode }) {
  const value = useMemo<ModeCtx>(() => {
    const on = sandboxEnabled();
    const sb = on ? getSandbox() : undefined;
    const go = (to: boolean) => {
      setSandbox(to);
      // a clean reload gives the new mode a clean wallet, cache and router state
      history.replaceState(null, "", location.href.replace(/[?&]sandbox=1\b/, "").replace("?#", "#"));
      location.reload();
    };
    return {
      mode: on ? "sandbox" : "live",
      backend: sb ? sb.backend : liveBackend,
      sandbox: sb,
      enterSandbox: () => go(true),
      leaveSandbox: () => go(false),
      resetSandbox: () => location.reload(),
    };
  }, []);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMode(): ModeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMode outside ModeProvider");
  return v;
}
