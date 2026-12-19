# Lane C notes (web/)

> Temporary home. `DEVLOG.md` and `AGENTS.md` did not exist on any branch when
> this was written. Move these entries into them once they exist, in their format.

## Devlog

### 2026-12-19 · musty/web-test-setup
- Added vitest, jsdom, @testing-library/react, @testing-library/jest-dom and
  @testing-library/user-event as web devDependencies (approved by Musty). Root
  `package-lock.json` changed because of them.
- Added `npm -w web test` and one smoke test (App renders with fetch mocked).
- Untracked `web/tsconfig.tsbuildinfo`; `web/.gitignore` now ignores `*.tsbuildinfo`.
- Checks run: `npm -w web test` → 1 file, 1 test passed. `npm -w web run build` → built OK.
- tx hashes: none, UI only.

### 2026-12-19 · musty/web-split-components
- Split `web/src/App.tsx` (977 → 348 lines) into `types.ts`, `api.ts`, `format.ts` and `components/` (WalletCard, PolicyCard, EndpointsCard, Inspector, Ledger). State and handlers stay in `App.tsx`.
- Added one render test file per component (22 new tests); the existing App smoke test is unchanged.
- Checks run: `npm -w web test` → 6 files, 23 tests passed. `npm -w web run build` → built OK.
- no behavior change.
- tx hashes: none, UI only.

## Agent notes
- Run web checks from the repo root: `npm -w web test` and `npm -w web run build`.
- Tests mock `fetch` with `vi.stubGlobal`. Never call the live API or Stellar from tests.
- Only edit `web/`. Needs for other lanes go under "Needs from other lanes".

## Needs from other lanes
- Lane B: confirm the real Render URL (was hardcoded in `web/.env.example`).
- Lane B: confirm `CORS_ORIGIN` allows the Vercel / Cloudflare Pages origin.
- Lane B (optional): put request/response headers in `wireTrace[].detail` so the inspector can show them.
- Glory: UI text says the auditor can run on Mainnet; project rule is Testnet only. Keep or remove?
