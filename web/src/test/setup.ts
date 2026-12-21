import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Cold-start waits in a loaded parallel run can pass the 1 s default (two one-off flakes seen).
configure({ asyncUtilTimeout: 4000 });

afterEach(() => cleanup());

// jsdom is 1024px wide, so its own matchMedia would match (min-width: 1000px) and
// switch every App test to the desktop layout. Default to "no query matches" (the
// phone shell); App.desktop.test.tsx stubs matchMedia itself to opt in.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
