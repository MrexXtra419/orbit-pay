// Display-only mapping from raw error text to plain words. Never used to decide behavior.
const UNREACHABLE = 'Could not reach the API server. It may still be waking up: wait a moment and try again.';
export const NEED_AGENT_MESSAGE = 'There is no agent wallet yet. Fund one on the Home tab, then try again.';
const NOT_READY = 'The API server is not ready yet. Wait a moment and try again.';

const NETWORK_RAW = /(^fetch failed$|failed to fetch|networkerror|^load failed$|econnrefused|enotfound)/i;
const NOT_READY_RAW = /(unreadable response|HTTP\s*(502|503|504)\b)/i;

export function plainError(raw: string): string {
  if (NETWORK_RAW.test(raw.trim())) return UNREACHABLE;
  if (NOT_READY_RAW.test(raw)) return NOT_READY;
  return raw;
}
