import { useEffect, useState } from 'react';

export const DESKTOP_QUERY = '(min-width: 1000px)';

function read(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/**
 * True from 1000px wide. False when matchMedia is missing (jsdom), so the phone
 * shell is the default. Subscribes to changes so a resize switches composition.
 */
export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(read);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(DESKTOP_QUERY);
    const onChange = (e: { matches: boolean }) => setDesktop(e.matches);
    setDesktop(mql.matches);
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener?.(onChange);
    return () => mql.removeListener?.(onChange);
  }, []);

  return desktop;
}
