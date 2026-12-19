import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type DependencyList, type ReactNode } from "react";
import { CasebookApi } from "../lib/casebook";
import { useMode } from "./mode";

interface ChainCtx {
  api: CasebookApi;
  /** Bumps after every write so that every open query reads again. */
  version: number;
  bump(): void;
}
const Ctx = createContext<ChainCtx | null>(null);

export function ChainProvider({ children }: { children: ReactNode }) {
  const { backend } = useMode();
  const api = useMemo(() => new CasebookApi(backend), [backend]);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => { api.invalidate(); setVersion((v) => v + 1); }, [api]);
  const value = useMemo(() => ({ api, version, bump }), [api, version, bump]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useChain(): ChainCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useChain outside ChainProvider");
  return v;
}

export interface Query<T> {
  data?: T;
  error?: string;
  loading: boolean;
  /** True while data is being refreshed behind data that is already showing. */
  refreshing: boolean;
  reload(): void;
}

/** Runs `fn` on mount, whenever deps change and after every write; keeps the old data on screen while it refreshes. */
export function useQuery<T>(fn: (api: CasebookApi) => Promise<T>, deps: DependencyList, opts: { pollMs?: number; skip?: boolean } = {}): Query<T> {
  const { api, version } = useChain();
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean; refreshing: boolean }>({ loading: !opts.skip, refreshing: false });
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (opts.skip) { setState({ loading: false, refreshing: false }); return; }
    const mine = ++seq.current;
    setState((s) => ({ ...s, loading: s.data === undefined, refreshing: s.data !== undefined, error: undefined }));
    fnRef.current(api).then(
      (data) => { if (mine === seq.current) setState({ data, loading: false, refreshing: false }); },
      (e) => { if (mine === seq.current) setState((s) => ({ data: s.data, loading: false, refreshing: false, error: String(e?.message || e) })); },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, version, tick, opts.skip, ...deps]);

  useEffect(() => {
    if (!opts.pollMs || opts.skip) return;
    const t = setInterval(() => setTick((x) => x + 1), opts.pollMs);
    return () => clearInterval(t);
  }, [opts.pollMs, opts.skip]);

  return { ...state, reload: () => { api.invalidate(); setTick((x) => x + 1); } };
}

/** A clock that ticks once a second; the sandbox adds its time-travel offset. */
export function useNow(sandboxOffset?: () => number): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000) + (sandboxOffset?.() ?? 0));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000) + (sandboxOffset?.() ?? 0)), 1000);
    return () => clearInterval(t);
  }, [sandboxOffset]);
  return now;
}

/** Seconds since the epoch on the court's clock (the sandbox can run ahead of the real one). */
export function useClock(): number {
  const { sandbox } = useMode();
  const off = useCallback(() => sandbox?.court.offset ?? 0, [sandbox]);
  return useNow(off);
}
