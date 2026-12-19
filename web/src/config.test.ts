import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function loadConfig() {
  vi.resetModules();
  return (await import('./config')).config;
}

it('reads every deploy setting from VITE_ variables', async () => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.fake.example/');
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', `C${'A'.repeat(55)}`);
  vi.stubEnv('VITE_SOROBAN_RPC_URL', 'https://rpc.fake.example');
  vi.stubEnv('VITE_NETWORK_PASSPHRASE', 'Fake Test Network ; 2026');
  const config = await loadConfig();
  expect(config.apiBaseUrl).toBe('https://api.fake.example'); // trailing slash trimmed
  expect(config.vaultContractId).toBe(`C${'A'.repeat(55)}`);
  expect(config.sorobanRpcUrl).toBe('https://rpc.fake.example');
  expect(config.networkPassphrase).toBe('Fake Test Network ; 2026');
});

it('defaults every setting to an empty string when unset', async () => {
  vi.stubEnv('VITE_API_BASE_URL', '');
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', '');
  vi.stubEnv('VITE_SOROBAN_RPC_URL', '');
  vi.stubEnv('VITE_NETWORK_PASSPHRASE', '');
  const config = await loadConfig();
  expect(config).toEqual({
    apiBaseUrl: '',
    vaultContractId: '',
    sorobanRpcUrl: '',
    networkPassphrase: '',
  });
});
