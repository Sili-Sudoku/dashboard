# Architecture decisions

This project tests one thesis: **a generic constraint runtime can represent and
play a useful set of Sudoku variants. Hardcoded variant implementations are not
necessary.** Every decision below supports this thesis.

## 1. The engine has no variant vocabulary

`src/engine/runtime/operators.ts` is the *entire* vocabulary of the engine. It has:

- grouping: `cells`, `value`, `values`
- arithmetic: `sum`, `+`, `-`, `*`
- counting: `count`, `countValue`
- grouping predicates: `allDifferent`
- ordering: `strictIncreasing` and others
- comparison, Kleene logic, and `adjacent`

A new variant never adds an operator.

There is no `ThermometerConstraint` class and no `variant === "thermo"` branch.
Search for the variant names outside `src/engine/definitions/` and `src/engine/puzzles/`. You
find only the labels in the constraint panel.

## 2. Constraints are data (a tiny Lisp), not a language

Constraints are JSON arrays, for example `["==", ["sum", ["cells", "cage:A"]], 15]`.
This is the smallest form that composes:

- It is serializable and deterministic, because it is JSON.
- It has no parser, no grammar, and no user-defined functions. The one
  "predicate" feature is `$` inside `count`.
- To add an operator, add one entry to a lookup table. The entry is a pure function.

Trade-off: this is not a general programming language, and that is deliberate.
A new constraint that needs control flow needs a new operator or an escape
hatch. The MVP bet is that arithmetic, ordering, counting, set predicates, and
logic cover all variant Sudoku, and much more.

## 3. Three-valued evaluation

A partly filled board cannot answer "is this constraint satisfied?" with a
boolean. Every expression evaluates in Kleene logic to `true`, `false`, or
`unknown`. The player sees these as **satisfied**, **violated**, or
**incomplete**. A predicate reports a violation as early as it can. Two examples
are a duplicate in `allDifferent` and a descending pair in `strictIncreasing`.
The player gets feedback at once. A predicate never guesses a violation that it
cannot prove. This keeps "show me my errors" honest.

## 4. Definitions are injected, not imported

`compilePuzzle(def, registry)` takes the definition registry as an argument. The
runtime has **no build-time dependency** on `src/engine/definitions/`. This has two results:

- `src/engine/puzzles/mini_sudoku.ts` uses only raw primitives. It compiles with
  `compilePuzzle(def, {})`. The acceptance criterion is "delete the three
  example definitions and the runtime does not change". This criterion is a
  passing test, not only a claim.
- A definition returns `{ constraints, objects }`. It owns both its *semantics*
  and its *visuals*. The thermometer emits its `strictIncreasing` constraint and
  its bulb and track visuals from one spec. The engine provides the capability.
  The author provides the meaning.

## 4b. Dynamic behaviour is data too

Some things change with the board: cells uncovered, objects shown, constraints
switched on. Each is an entry in the puzzle `rules`. A rule has a `when`
expression and `then` effects. A rule is a pure function of the current board,
like fog. The session keeps no extra state. Undo, reload, and share links need
no new code. The compiler turns `enable` and `disable` into constraints
(`implies`/`or`). The evaluator and the solver do not change.

## 5. Geometry is an interface; the grid is one implementation

`Geometry` exposes cells, centres, corners, adjacency, region selectors, cursor
stepping, and bounds. `GridGeometry` implements it. `CompositeGeometry` also
implements it. It joins several independently tiled grids in one shared
coordinate space. The Samurai puzzle in `src/engine/puzzles/samurai.ts` runs on it. The
evaluator, session, renderer, and `sudoku` definition do not change. Nothing
assumes a size of 9, a square, or even a grid:

- `buildScene` sets the SVG `viewBox` from `geometry.bounds()`.
- The number pad takes its keys from `domain`.
- The session uses only cell ids.

A 9×9 Sudoku is a small instance. Overlapping grids use the composite geometry.
A hex board or a SudokuCon-scale world needs a new `Geometry` implementation. A
very large board also needs a viewport and culling layer in the renderer. The
evaluator, session, definitions, and format do not change.

`Geometry.boardLines()` supplies the board structure lines: the cell dividers
and the heavier region boundaries. A new geometry draws its own regions. The
renderer only styles `major` lines against minor lines and scales them to pixels.

## 6. State is a framework-agnostic class

`PuzzleSession` is plain TypeScript with a `subscribe`/`revision` pair.
A React hook connects to it with `useSyncExternalStore`. It handles:

- selection and entry
- pencil marks
- undo and redo
- memoised evaluation
- progress snapshots

`usePuzzleSession` connects it to React with `useSyncExternalStore`. The hook
owns only the app-level concerns: keyboard mapping and `localStorage`
persistence.

So the whole interaction model has unit tests that do not need React. A
different client (native, canvas, or another framework) can reuse it unchanged.

Everything in `localStorage` (progress, pen, stats, settings) is saved as `{ "v": 1, "data": ... }`
(`src/engine/runtime/saved.ts`). To change the shape of one of them, raise its `version` and add a migration
for the old version. A save without `v` is version 0, the first release. A save of a newer app is
ignored, not guessed.

## 7. The database is not canonical

The `PuzzleDefinition` artifact is canonical. `/p/<blob>` carries a whole puzzle
and needs no server. The dev "registry" (`src/engine/puzzles/index.ts`) is a `Record`.
It is a deliberate stand-in for a future content service. To use a real service,
change one function in `src/features/play/` to fetch the puzzle.

## Content-Security-Policy

`public/_headers` sets a strict policy for hosts that read that file (Netlify, Cloudflare Pages):
only the own origin, no inline script or style, images from the site or `data:` only, no framing.
It limits the damage if a hostile puzzle ever reaches the page.
GitHub Pages cannot send headers, so the build also copies the same policy into a `<meta>` tag of `index.html`
(`cspMeta` in `vite.config.ts`, without `frame-ancestors`, which browsers ignore there). There is one policy to maintain.
`index.html` loads `public/theme-init.js` as a file, so the policy needs no inline-script exception.

The policy has no `'unsafe-eval'`: the app never runs code that comes from the author or from a link.
The policy is not active in `npm run dev`, because the dev server needs inline scripts for hot reload.
Test a change to it against a production build (`npm run build`), not the dev server.

## What was intentionally left out

The MVP does not include:

- anything that needs a server to solve or author. The API is optional: accounts, publishing and the community list
  live in `src/services/` and `api/`, and the app works with the API down (`local_first.test.tsx`)
- multiplayer
- a hosted editor
- a solver or generator
- rendering of giant worlds
- compression of the URL blob

`PuzzleBuilder` and the codec byte are the places where these features attach
later. Nothing here makes any of them harder to add *architecturally*.

## Test strategy

The tests focus on `src/engine/runtime/` and `src/engine/definitions/`. They cover:

- operators: each primitive, including the three-valued edge cases
- compile: expansion, injection, validation, and error paths
- evaluate: satisfied, violated, incomplete, completion, domain checks, and incremental evaluation
- session: entry, givens, notes, undo and redo, and snapshots
- serialization: round-trip, including re-compile and re-evaluate equality, and unicode
- each definition on its own, and **the four definitions composed on one grid**
- "definitions are not privileged": the primitives that a definition emits give the same result when written by hand
- every built-in puzzle: the solution completes it, the givens are consistent, and the empty board is valid but incomplete
- one jsdom smoke test that solves `mini_sudoku` through the UI

## Source layout and import rules

The code in `src/` has layers. A folder name gives the layer of a file. `src/boundary.test.ts` checks the rules in
the table below. A violation fails the test. A runtime import cycle fails the test too. A type-only import and a lazy
`import()` do not count as a cycle.

| Layer | Folder | May import |
|---|---|---|
| engine | `engine/` | `engine/` and npm libraries. Never React. |
| model | `model/` | `model/` |
| helpers | `helpers/` | `model/` |
| services | `services/` | `model/`, `helpers/`, `engine/`. Never React. |
| hooks | `hooks/` | `model/`, `helpers/`, `services/`, `engine/` |
| ui | `components/ui/` | `components/ui/`, `hooks/`, `helpers/`, `model/` |
| board | `components/board/` | ui, `hooks/`, `helpers/`, `model/`, `engine/` |
| feature | `features/<name>/` | ui, board, `hooks/`, `services/`, `model/`, `helpers/`, `engine/` |
| layouts | `layouts/` | ui, board, `hooks/`, `helpers/`, `model/` |
| app | `app/`, `main.tsx` | everything |

Decisions that still matter:

- **Engine folder.** `engine/` holds `runtime`, `definitions`, `interop`, `authoring` and `puzzles`. The Node tools in
  `scripts/` and `src/tools/` import it. The contract generator and the validator build must give the same output.
- **Services may import the engine.** The engine is pure and has no React. The local storage code in `services/`
  needs the save format of `engine/runtime/saved.ts`.
- **One feature may import another** only through the `index` file of that feature, and only when the allow list in
  `boundary.test.ts` names the pair and gives a reason. Add a pair only when a shared part has no better layer.
- **Pages.** A feature page composes. Data loading goes into a hook in the feature. A feature can hold several page
  files, named `<name>_page.tsx`. `app/pages.ts` loads each page lazily.
- **Wiring.** `app/` holds the providers, the router, the header and the route table. It also holds the tests that
  render the whole app.
- **`PuzzleSession`.** The class owns one plain `SessionState`. Each concern is a file of plain functions that take
  the state as the first argument. The files do not use inheritance and have no import cycle. The dependency order is
  in the comment at the top of `session.ts`.
- **Big engine files.** A big importer or solver is split into stage files. A stage is a function that takes a
  context object and returns new fields. The first file of the set is the entry point and re-exports the public names.
- **Size rules.** A file has at most 250 lines and a function at most 120 lines (blank lines and comments do not
  count). ESLint reports a break as an error. Test files are not counted.
- **Names.** A hook file starts with `use_`. A file has no JSX only if its extension is `.ts`. A component sits in a
  folder with `index.tsx` and `style.css`. See `docs/CONVENTIONS.md`.
- **CSS.** `styles/tokens.css` holds the colour tokens. `styles/base.css` holds the global rules. Each component
  imports its own `style.css`. A component uses `var(--token)` and not a raw colour.

## Decisions from the community phases

These decisions come from the MVP phases of the API. The API repo holds the rest in `api/CLAUDE.md`.

- The app calls `/v1/me` on load only if a local hint says that this browser signed in. A signed-out visitor makes no
  request. `local_first.test.tsx` checks this.
- A sign-in session lasts 30 days. A password has 10 to 200 characters. A user name is unique when case is ignored.
- A browse page asks the server for the community list. Offline, it shows a notice and the bundled puzzles stay.
- The delete token of a published puzzle stays in local storage (`cpr:delete-tokens`).
- History sync copies only the best time and its date. The browser stays the source of truth. Only bundled and published
  ids sync. The sync runs once when it starts, then once after each solve (2 seconds later).
- Known gap: "Delete my synced history" while sync is on is undone by the next page load. The dialog tells the user to
  turn sync off first.
- A rating can hold stars, a felt difficulty, or both. A user cannot rate an own puzzle. `sort=top` pages by offset.
- A profile shows the user name, the bio, the counts and the published puzzles. It shows no email and no follower list.
- The validator prints `"solutions": "unknown"` for a malformed puzzle or a time-out. The API rejects such a puzzle.
