export const EXPLORER_BASE = 'https://stellar.expert/explorer/testnet';

function build(kind: 'account' | 'contract' | 'tx', value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v) return null;
  return `${EXPLORER_BASE}/${kind}/${encodeURIComponent(v)}`;
}

export const accountUrl = (key: unknown): string | null => build('account', key);
export const contractUrl = (id: unknown): string | null => build('contract', id);
export const txUrl = (hash: unknown): string | null => build('tx', hash);
