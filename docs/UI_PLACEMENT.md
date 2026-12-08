# Where does a new control go?

Read this **before** you write a `<button>`. Pick the bucket. Put the control in
the container for that bucket. Build it with `.btn` (`src/components/ui/button/style.css`). If no
bucket fits, this is a design question. Raise it. Do not add the control to the
nearest container.

## Buckets

| Bucket | Test: "this control…" | Variant |
| --- | --- | --- |
| **Primary action** | is the one thing a visitor comes to this page to do (Share, Check, Import) | `.btn-primary`, at most one per container |
| **Solve action** | changes the puzzle state (digit and mode keys, Undo/Redo, Reset, Check) | `.btn` |
| **View control** | changes how the board looks, not the puzzle (zoom, fit, lock) | `.btn .btn-sm` |
| **Setting / preference** | is set once and stays set (check-notes-on-leave, default zoom lock) | not a button; a field on `/settings` |
| **Disclosure / info** | shows or hides reference content (constraints, shortcuts, JSON) | the existing toggle pattern, collapsed by default |
| **Authoring action** | acts on the draft in the editor (validate, import/export, add constraint) | `.btn`; `.btn-primary` only for the single main commit |

A control that the user sets once is a setting, even if it is convenient to
have it nearby. Debug and developer controls (View JSON) are disclosure. They
are never primary.

## Containers, per page

| Bucket | Play (`/p/:ref`) | Author (`/new`) |
| --- | --- | --- |
| Primary action | header actions slot (`.play-actions`) | `.author-actions` row |
| Solve action | player sidebar: number pad, `Controls` | none |
| View control | board toolbar (`.board-zoom-toolbar`) | same toolbar |
| Setting | `/settings`; the header gear links there (the theme toggle is also in the header) | same |
| Disclosure / info | sidebar toggles (`ConstraintPanel`, `HotkeyLegend`); JSON view | solution toggle |
| Authoring action | none | `.author-actions`, `.author-interop`, visual-builder actions |

### At phone width (≤600px)

| Bucket | Behavior |
| --- | --- |
| Primary action | On board pages: icon only in the header (label hidden, `aria-label` set). On other pages: keeps its label. |
| Solve action | Stays. Below 820px the sidebar stacks under the board. |
| View control | Icon only (labels hidden). The zoom slider shrinks to fill the row. |
| Setting | No change. It is a page, not a toolbar. |
| Disclosure / info | Stays collapsed by default. It opens inline. It does not float over the board. One exception: on the player in portrait, the bar on top of the keys opens the introduction of the puzzle (title, author, description, rules) in a popup (`ui/sheet`). The same popup opens when the puzzle opens. The page has no room for the rules. |
| Authoring action | Below 900px the editor stacks above the preview. Rows wrap. |

The player sidebar uses the same groups: status strip, `.pp-solve` (solving
controls), and `.pp-reference` (disclosures). Add a control to the group for its
bucket. Do not start a new top-level item.

## Every control, in every bucket

- Build it from `.btn`. Do not add new `button { … }` rules or new hex colors.
- An icon-only control needs an `aria-label`. This includes a button whose text
  label CSS hides at phone width. `display: none` also removes the accessible
  name. A toggle needs `aria-pressed` (`.btn` styles it as active by itself). Do
  not remove the global `:focus-visible` ring.
- A keyboard user must be able to reach it. If it has a hotkey, add the hotkey
  to the hotkey legend.
- It must have a defined phone-width behavior (≤600px). It stays, or it becomes
  icon only (hide the text label, keep the `aria-label`), or it moves into the
  overflow menu or disclosure of its container. "It overflows or wraps in an
  unpredictable way" is not an answer.
- The tap target is at least 32px. `.btn` sets a 2rem minimum. Do not override
  it to a smaller size.
- Text on a `--brand` fill uses `--on-brand`, not `#fff`. White text fails
  contrast in the dark theme.
- Feedback to an action that the user just did (check result, import/export
  outcome) is a `toast()` from `src/components/ui/toast/toast.ts`. A toast floats and never
  moves the layout. Feedback about the *current state* (a JSON parse error,
  "Solved!", a missing puzzle) stays inline until its cause is fixed.

## The page is static

The layout is fixed. A new feature must fit into the layout that exists. It must not change the layout.

- A control, a message or a panel must not push other parts of the page, and must not make them jump. This
  applies when the thing appears, when it opens, and when the user changes a mode.
- Do not add a row, a panel or a block to a page for a new feature. Use a part that floats (a toast), a part
  that opens in place (a disclosure inside its own box), or a part that shows on hover or focus.
- A part that opens in place must keep its own size, or open over empty space. The parts around it stay where
  they are.
- Text that is too long for its place is cut off at a fixed height (for example 3 lines). The user opens the
  rest in place, or scrolls inside the box. The box does not grow the page.
- A part that floats must not take a tap that is meant for the control under it. On a phone, a toast lets taps
  go through.
- A mode switch (the input mode of the number pad, for example) keeps every key in its place. The keys that
  are not used in the mode stay as quiet tiles, or as a guide that has the same size.
- A test must show it. Measure the parts before and after (`getBoundingClientRect`) and compare. See the
  mode test in `e2e/phone.spec.ts`.

Two exceptions exist. The introduction popup of a puzzle floats over the page (see the table above). The page may also change on a user action that is a move by design (a route
change, a scroll).

## Checklist

1. Which bucket is it? If it fits two buckets, it is two controls or the wrong control.
2. Can a control that is already in that container take this job?
3. Does it need to be a button, or is it a setting?
4. What does it do at phone width?
5. Does the page stay where it was when this appears, opens or changes mode?
