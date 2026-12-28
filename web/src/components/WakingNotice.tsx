import { useEffect, useState } from 'react';

export const WAKING_TEXT = 'Waking the server. The first call after a pause can take up to a minute.';
export const WAKING_AFTER_MS = 3000;

/** True once `active` has stayed true for `ms`. Display only: it never changes a request. */
export function useSlowNotice(active: boolean, ms: number = WAKING_AFTER_MS): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) {
      setSlow(false);
      return;
    }
    const id = setTimeout(() => setSlow(true), ms);
    return () => clearTimeout(id);
  }, [active, ms]);
  return active && slow;
}

/** Always-mounted polite status region so screen readers announce the text when it appears. */
export function WakingNotice({ running }: { running: boolean }) {
  const slow = useSlowNotice(running);
  return (
    <p role="status" aria-live="polite" className="waking-notice">
      {slow ? WAKING_TEXT : ''}
    </p>
  );
}
