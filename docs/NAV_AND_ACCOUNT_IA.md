# Navigation and account: information architecture

The community cluster adds accounts, publishing, ratings, comments, profiles, following and history. This note says where each
piece goes, so no page grows a control by accident. It follows [`UI_PLACEMENT.md`](UI_PLACEMENT.md) and
[`DESIGN.md`](DESIGN.md).

## Rules

1. **Signed out looks the same as today.** The header shows Puzzles, Author, Settings and the theme toggle. The only new
   item is one quiet "Sign in" link at the end. Nothing else changes for a visitor who never signs in.
2. **Nothing the player needs depends on the API.** Solve, author, import and `/p/<blob>` never call it. Every
   API-backed surface has an offline state and a fallback (see "Offline" below).
3. **Accounts are optional.** No page blocks on sign-in. A feature that needs an account shows a sign-in prompt in the
   place where its control would be.

## Header

| Item | Signed out | Signed in |
| --- | --- | --- |
| Puzzles (`/puzzles`) | yes | yes |
| Author (`/new`) | yes | yes |
| Settings gear, theme toggle | yes | yes |
| Account | "Sign in" link (`/login`) | account menu (the existing `OverflowMenu`, labelled with the username) |

The account menu holds: **Profile** (`/u/<name>`), **My history** (`/history`), **Account** (`/account`: bio, claim local
puzzles, delete account), **Sign out**. It is a menu, not a row of header items, so the header stays one line at phone width.
At ≤600px the trigger shows an icon only (`aria-label` = "Account menu").

## Routes

| Route | Page | Needs API | Signed-out behaviour |
| --- | --- | --- | --- |
| `/puzzles` | Browse: bundled puzzles plus published ones | for published | bundled puzzles, "offline" notice |
| `/p/<id>` | Play. A bundled id, a published id, or a `/p/<blob>` | for published | bundled and blob work offline |
| `/new` | Author, with a Publish step | for publishing | everything but Publish works |
| `/login`, `/signup` | Sign in, create account | yes | the pages themselves |
| `/account` | Own account settings | yes | redirects to `/login` |
| `/history` | Own solve history | yes | not in the menu; a direct visit shows a sign-in prompt |
| `/u/<name>` | Creator profile | yes | readable; Follow becomes a sign-in prompt |
| `/settings` | Preferences (sync history on/off lives here) | no | works |

## Where each control goes (buckets from UI_PLACEMENT.md)

| Control | Bucket | Container |
| --- | --- | --- |
| Publish | Authoring action, `.btn-primary` for the one main commit of the step | Publish panel on `/new`, below `.author-actions` |
| Sign in / Sign up submit | Primary action | the form on `/login` and `/signup` |
| Rate, difficulty | Disclosure / info | "Community" section under the player sidebar's reference group (`.pp-reference`), collapsed by default |
| Comment form, comment list | Disclosure / info | same section |
| Report, Delete puzzle | Solve action is wrong (they do not change the board). They are **overflow-menu items** of the play header actions | `.play-actions` overflow menu |
| Follow / Unfollow | Primary action on the profile page | profile header |
| Creator byline | text link, not a control | puzzle card, play header byline |
| Sync history | Setting | `/settings`, a field |
| Clear history, delete one entry | Authoring-style actions on the page's data | `/history` |
| Browse filters, sort | View control | a toolbar above the list (`.btn .btn-sm`) |
| "Following" tab | View control of Browse | the same toolbar |

## Offline and error states

- A request that fails with no response is **offline**: say so in one line, keep what is on screen, and offer retry.
  Browse falls back to the bundled puzzles. Publish, rate, comment, follow and sign-in show the offline line in place.
- An error response (4xx/5xx) is shown with the server's message, as text.
- Loading uses skeleton rows that match the final layout, never a spinner that shifts the page.

## What the account holds, and what stays local

Stored on the server only if you sign in or publish: username, optional email, password hash, bio, published puzzles,
ratings, comments, follows, and (opt-in) solve history. Settings, progress, notes and solve times stay in the browser's
localStorage, which remains the source of truth. The README and the privacy text say this in plain words.
