export const NETWORK = {
  name: "Stellar Testnet",
  passphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
};

/** Public demo treasury, seeded with four sample businesses. */
export const DEFAULT_CONTRACT_ID =
  import.meta.env.VITE_CONTRACT_ID ?? "CCALRZ5BNZBHHUEKDAM2B4LLZHY7T3JRTQMABFSMQ44A662ZG4OAAUBT";
/** Installed contract code, used to create new treasuries. */
export const WASM_HASH = "0751ac95e9be63a69b8f06bba4babe524859956846faf846b0090505dbfd9774";
/** Native XLM Stellar Asset Contract on testnet. */
export const XLM_SAC = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

export const ANCHOR = {
  home: "testanchor.stellar.org",
  webAuth: "https://testanchor.stellar.org/auth",
  sep24: "https://testanchor.stellar.org/sep24",
};

const KEY = "ot.contractId";
export function getContractId(): string {
  try { return localStorage.getItem(KEY) || DEFAULT_CONTRACT_ID; } catch { return DEFAULT_CONTRACT_ID; }
}
export function setContractId(id: string | null) {
  if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY);
}
