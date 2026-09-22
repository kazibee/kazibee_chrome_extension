# Issue 6 — design deliverable (review open)

Partial deliverable: component source and local build/render harness are supplied.
**Rendered screenshots and visual inspection are still required.** No product UI
approval, production popup edit, issue mutation, upload, commit or release is implied.

## Files and local verification

- `states.html`: wrapper-free Tailwind component fragment; twelve adjacent state
  cards, closed toolbar examples, and proposed narrow/long-title fixture.
- `preview.js`: keyboard-compatible native buttons announce simulated intent;
  no extension API, authorization or persistence.
- `build-preview.mjs`: compiles the fragment with the existing neighboring desktop
  Tailwind/PostCSS installation and exact semantic tokens, emits local light/dark
  HTML wrappers and CSS, then uses this repository's installed Playwright.
  It starts no server and blocks HTTP(S) in the preview page.

Run from the extension repository:

```sh
node docs/ui/build-preview.mjs
```

Optional CSS/HTML-only build: `node docs/ui/build-preview.mjs --build-only`.
Override the neighboring checkout with `KAZIBEE_DESKTOP=/absolute/path` if needed.
No installation, package manifest or package build-script change is required.
The default desktop path is `../../desktops/demo-assistant` relative to this repo.

Intended outputs (not yet generated or inspected):
- `docs/ui/preview.css`, `preview-light.html`, `preview-dark.html`
- `docs/ui/screenshots/light-1440.png`, `dark-1440.png`
- `docs/ui/screenshots/light-320.png`, `dark-320.png`
- `docs/ui/screenshots/light-focus.png`, `dark-focus.png`
- `docs/ui/screenshots/light-long-title.png`, `dark-long-title.png`
- `docs/ui/verification.json`

The harness asserts card count, unique IDs, fragment-only markup, no external
assets/runtime calls, no horizontal overflow at 1440/320 px, keyboard focus,
Enter/Space simulation feedback, disabled action controls and no page errors.
These are planned browser checks, **not reported passes**. Open every emitted
screenshot to inspect text wrapping, focus visibility, semantic color contrast,
state differentiation and density before approval. Screen-reader announcement
quality and real popup lifecycle still require manual testing.

Performed in this handoff: read-only sandbox static validation passed: twelve
cards, unique IDs, no document/style wrappers or inline styles, required state IDs,
no external asset URLs and no Chrome API references in the fragment.
Shell/process execution is not offered in this handoff, so the command above was
not run; there is no screenshot evidence yet.

## Grounding and visual choices

New design review surface; not a replacement for the development popup.
Read `docs/architecture-v1.md` (approved architecture is not implementation),
`src/session.ts`, `src/worker.ts`, and `public/popup.html`.
Desktop references: `docs/how-to-design.md`, `ui/styles/tokens.css`,
`tailwind.config.cjs`, and
`ui/pages/chat/main/components/WorktreeBranchPicker.svelte:1069-1128`.

Semantic surface-base/raised/overlay, primary/secondary/muted, subtle/strong,
state-danger and focus-ring roles are reused via the desktop Tailwind theme.
No literal colors in component markup. Theme selection is at the preview root;
dark is the actual neutral/amber desktop theme, not an invented blue dark theme.
Compact header/badge/meta rows and clear text states follow the neighboring
picker vocabulary without copying its unrelated behavior.
Cards are a review contact sheet, not a proposed multi-tab interface.

## Schema and state mapping

Current authoritative pipeline:
Chrome events / own-popup messages → SelectedTabSession → snapshot →
worker status response → presentation. Popup must refetch status on every open.
No pairing or action grant is inferred from popup visibility or storage.

`SessionProjection` (`src/session.ts:1-9,45-48`):
`state`, `tabId: number|null`, `sessionId: string|null`, `generation`,
`lastError: ErrorCode|null`, `authority: 'none'|'observation'`.
Status adds `desktop: 'unavailable'`, `actions: 'unsupported'`
(`src/worker.ts:33`). Share/disconnect responses do not include those
capability constants; refetch authoritative status rather than merge stale state.

| Fixture | state / authority | Source / qualification |
| --- | --- | --- |
| Open | attached / observation | Successful explicit selected-tab attach |
| Connecting | connecting / none | Share pending; do not infer consent from tabId |
| Observing | observing / observation | In-progress read-only capture; no action grant |
| Disconnected | disconnected / none | Initial state or explicit disconnect |
| Failed | failed / none, TIMEOUT | Example attach timeout; cleanup can still be pending |
| Denied | denied / none, FAILED | Current attach-error mapping; not a diagnosed policy cause |
| Stale | stale / none, STALE | Invalidation clears tab/session; requires new share |
| Unsupported | unsupported / none, UNSUPPORTED | Rejected selection; no authority |
| Closed | ON / ! / empty | Actual badge: observation authority → ON; else lastError → !; otherwise empty |
| Unpaired | proposed pairing=unpaired; disconnected / none | No current runtime field |
| Waiting approval | proposed pairing=waiting-approval; disconnected / none | Both-side matching-code confirmation, 120-second expiry |
| Paired disconnected | proposed pairing=paired; disconnected / none | Pairing is not live connection or consent |
| Revoked | proposed pairing=revoked; disconnected / none | Credentials, pending work, sessions and grants invalidated |

Card OFF is a textual review status, not a proposal to change the actual empty
toolbar badge. The badge never contains selected-tab metadata.

### Explicit data gaps; no invented backend contract

- Pairing state, peer identity, verification code, expiry, local/remote confirmation,
  revoke intent and native host status are **proposed**. No existing projection or
  handler supplies them. Architecture requires authenticated transport and pairing
  before implementation. Example matching words are not a real credential.
- Proposed pairing vocabulary is separate from live-session state. Native Messaging
  has been selected but is not wired. Never present pairing as granting actions.
- A future authority value `action-authorized` is reserved for a validated real
  task-bound grant only. It is not part of today's type or any enabled fixture.
- Tab title is absent from SessionProjection. Current cards show a synthetic
  selected tabId only. The long-title test is explicitly proposed metadata;
  future selected-tab-only projection must be approved. No unrelated tab inventory.
- Last operation history, operation IDs, timestamps, pending cleanup and retry-ready
  state are absent. Connecting/observing labels derive from state; other cards
  explicitly say history is unavailable. Do not manufacture success records.
- `lastError` is the sanitized code, not raw exception text or page content.
  FAILED does not establish a permissions diagnosis.
- Current code can retain `connecting` while attachment initialization has gained
  observation authority. Render the actual authority independently of state, never
  infer it from the label. The fixture shows the earlier no-authority stage.
- There is no approved production state/view schema in these files.

### Intent and accessibility contract

Disconnect is first in the active card's tab order and visually prominent.
Revoke is first in the proposed paired card; pairing removal is deliberately
distinct from disconnect. Cancel pairing remains available while waiting.
Share/Observe map only to existing own-popup intents; proposed pairing buttons
must not be wired until authenticated protocol and consent UI exist.
All review buttons only update a polite atomic live region. Native buttons supply
Enter/Space behavior; disabled action buttons are truly disabled. Focus uses the
semantic focus-ring outline with offset; text labels carry meaning without color.
No animations are introduced, so reduced-motion renders identically.
Long text wraps instead of disappearing behind ellipsis; 320px view stacks cards.

Before production, add explicit selected-tab consent explanation/confirmation,
both-sided pairing confirmation, expiry/mismatch handling, revoke confirmation
policy, sanitized operation projection, and real lifecycle/keyboard tests.
Those are implementation/review gaps, not approval granted by this mockup.

## Acceptance gate

Exact rendered-design review approval remains OPEN. Parent must run the bounded
render command, inspect generated screenshots, record outcomes and resolve any
visual defects. Do not describe this source-only handoff as completed issue 6.

## Parent verification update

The parent ran `node docs/ui/build-preview.mjs` successfully on 2026-09-19.
All listed automated checks passed in light/dark. Dark contact sheet/focus and
light narrow long-title images were visually inspected; owner design approval
remains open. Earlier source-only statements above describe the child handoff.
Runtime has since added `disconnecting` and `cleanupPending`; a failed detach must
show Retry Disconnect and disable Share. The parent added the disconnecting card and updated the failed card with
cleanupPending=true, Retry Disconnect and disabled Share. The refreshed 13-state
render remains a design proposal, not owner approval.
