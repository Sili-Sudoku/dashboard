# Sili Sudoku web app

React 19, TypeScript, Vite. The puzzle engine is pure TypeScript in `src/engine/`. Read `docs/ARCHITECTURE.md` for the reasons.
The workspace has a second repo, `../api/` (Go). The contract between the two is `../api/contract/`. It is generated here.

## Layout

```
src/
  main.tsx
  app/         providers, router, header, route table, pages.ts, pwa.ts, app-level tests
  layouts/     site/ (the account menu and the styles of the page frame)
  features/    <name>/index.tsx (or <name>_page.tsx), style.css, components/<part>/, hooks/use_<thing>.ts
  components/  ui/<part>/ (generic parts), board/ (the SVG board)
  hooks/       shared hooks (theme, settings, auth, focus trap, ...)
  services/    one file for each backend resource, plus fetch.ts (the one request helper)
  model/       plain domain types
  helpers/     small pure helpers
  engine/      runtime (compile, solve, session), definitions (variants), interop (import, export), authoring, puzzles
  styles/      tokens.css and base.css (the only global CSS)
```

Where a new thing goes:

- A new page or screen: `features/<name>/`. The page composes. Data loading goes in a hook of the feature.
- A part that two features use: `components/ui/<part>/`. It knows nothing about the domain and calls no service.
- A call to the server: `services/<resource>.ts`. A type of the data goes in `model/`.
- A new variant rule: `engine/definitions/`. No other engine folder names a variant. See `docs/PUZZLE_FORMAT.md`.
- A new import or export format: `engine/interop/`.

## Import rules

`src/boundary.test.ts` enforces them. The table is in `docs/ARCHITECTURE.md`. In short:

- `engine/`, `model/`, `helpers/` and `services/` never import React.
- A feature never imports the inner files of another feature. A pair that must share goes in the allow list of `boundary.test.ts`, with a reason.
- A feature imports `components/`, `hooks/`, `services/`, `model/`, `helpers/` and `engine/`. A component in `components/ui/` never imports a service or a feature.
- No import cycle at run time. A type-only import is fine.
- Use `@/` imports. Do not use `../..`.

## Naming and size rules

- Files are `snake_case.ts`. A component is a `kebab-case/` folder with `index.tsx` and `style.css`. The component name inside is PascalCase.
- A file has `.tsx` only when it has JSX. A hook file starts with `use_`. A test sits next to its file as `name.test.ts(x)`.
- No `utils.ts` or `common.ts`. Name the file for what it does.
- A file has at most 250 lines. A function has at most 120 lines. Blank lines and comments do not count. ESLint reports an error.
- A component has at most 5 `useState` calls. More state goes in a hook.
- No `any`, no `@ts-ignore`. An `eslint-disable` needs a reason on the same line.
- Class names start with the component name. Use `var(--token)` for colours.
- Write comments and docs in ASD-STE100 Simplified Technical English. See `docs/CONVENTIONS.md`.

## Check commands

Run them in this folder. `../check.sh` runs all of them in both repos.

| Command | What it checks |
|---|---|
| `npm run typecheck` | Types. Use this and not `tsc --noEmit -p .`. |
| `npm run lint` | ESLint, with the size rules. It must show 0 problems. |
| `npm test` | Unit and component tests, and the boundary test. |
| `npm run format:check` | Prettier. Use `npx prettier --write <files>` to fix. |
| `npm run test:e2e` | Browser tests in Chromium. It takes several minutes. |
| `npm run baseline:compare` | Screenshots against `e2e/__baseline__/`. Run `baseline:record` only for a wanted visual change. |
| `npm run contract:check` | The generated files in `contract/` are up to date. After a change, run `npm run contract` and copy the files to `../api/contract/`. |
| `npm run build:validator` | The validator program that the API runs. |

Some e2e tests carry `test.fail(...)` with the text "Known:". Each marks a known bug. Do not remove a marker.
