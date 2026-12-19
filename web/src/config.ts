// Every deploy-time setting comes from here, and only from VITE_ variables.
// A contract redeploy or a new API address is a settings change, not a code change.
// Names are listed with fake placeholders in web/.env.example.
function read(value: string | undefined): string {
  return (value ?? '').trim();
}

export const config = {
  /** Public address of the OrbitPay API gateway. Empty = same origin (Vite dev proxy). */
  apiBaseUrl: read(import.meta.env.VITE_API_BASE_URL).replace(/\/$/, ''),
  /** Soroban AgentVault contract ID. Overrides the ID the gateway reports when set. */
  vaultContractId: read(import.meta.env.VITE_VAULT_CONTRACT_ID),
  /** Soroban RPC address (reserved for direct contract calls; not used by the UI yet). */
  sorobanRpcUrl: read(import.meta.env.VITE_SOROBAN_RPC_URL),
  /** Stellar network passphrase (reserved for direct contract calls; not used by the UI yet). */
  networkPassphrase: read(import.meta.env.VITE_NETWORK_PASSPHRASE),
};
