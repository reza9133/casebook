// Everything that is deployment specific lives here (and in the optional VITE_* variables).
const env = import.meta.env as Record<string, string | undefined>;

export const CONTRACT_ADDRESS = (env.VITE_CASEBOOK_ADDRESS ||
  "0x5B9C6b564C6De03f49137C89EA636A3E59d9cf5b") as `0x${string}`;

export const CHAIN = {
  id: 61999,
  hexId: "0xf22f",
  name: "GenLayer Studionet",
  rpcUrl: env.VITE_RPC_URL || "https://studio.genlayer.com/api",
  symbol: "GEN",
  decimals: 18,
  explorer: env.VITE_EXPLORER_URL || "https://explorer-studio.genlayer.com",
} as const;

export const LINKS = {
  github: "https://github.com/reza9133/casebook",
  twitter: "https://x.com/amirhp771",
  explorerContract: `${CHAIN.explorer}/address/${CONTRACT_ADDRESS}`,
  genlayer: "https://www.genlayer.com",
  genlayerDocs: "https://docs.genlayer.com",
} as const;

export const explorerAddress = (a: string) => `${CHAIN.explorer}/address/${a}`;
export const explorerTx = (h: string) => `${CHAIN.explorer}/transactions/${h}`;

/** Execution budget (wei) offered per consensus round to calls that run the validators' models. */
export const AI_BUDGET_PER_ROUND = 10n ** 17n;

export const LIMITS = {
  minStake: 10n ** 15n,
  maxStake: 10n ** 24n,
  minWindow: 60,
  maxWindow: 30 * 86400,
  title: [3, 80],
  article: [12, 280],
  claim: [12, 200],
  statement: [20, 800],
  grounds: [20, 500],
  maxArticles: 8,
  maxPleaded: 3,
  pageSize: 25 as number,
  hearingGrace: 3 * 86400,
  founderFeeBps: 500,
  appealMultiple: 2,
} as const;
