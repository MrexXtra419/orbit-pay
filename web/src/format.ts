export function shortKey(key: string): string {
  if (!key || key.length < 12) return key || 'Initializing...';
  return `${key.slice(0, 6)}...${key.slice(-6)}`;
}

export function pluralize(count: number, singular: string, plural: string = `${singular}s`): string {
  return count === 1 ? singular : plural;
}
