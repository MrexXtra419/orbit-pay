export function shortKey(key: string): string {
  if (!key || key.length < 12) return key || 'Initializing...';
  return `${key.slice(0, 6)}...${key.slice(-6)}`;
}
