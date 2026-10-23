# Kazibee Browser Extension

An installable browser companion for Kazibee that works with users' existing
Chrome profiles, tabs, and signed-in sessions.

**Status (2026-09-22):** Manifest V3 extension 0.2.0, preparing an **unlisted Chrome
Web Store** release, public listing later. The worker auto-connects to the Kazibee
desktop app over a loopback WebSocket (`ws://127.0.0.1:47831–47835/kazibee-browser`)
and exposes tabs, navigate, observe, click, type, press, scroll, back and screenshot.
There is no pairing step, no extension-side storage and no remote server.
Submission checklist, listing copy and permission justifications:
[docs/chrome-web-store-submission.md](docs/chrome-web-store-submission.md).

Older docs (`architecture-v1.md`, `native-pairing.md`, `protocol.md`,
`ticket-ledger.md`, `verification.md`, `store-release-draft.md`,
`security-and-release-review.md`) describe the earlier native-messaging/pairing
design and are kept as history; they do not describe the shipped manifest.

## Purpose

Give Kazibee reliable browser context without asking a vision model to label every
control. Combine screenshot-based detection with browser evidence to:

- Identify controls and their purpose, such as **Search mail**, not merely **field**.
- Recover visible editable controls that YOLO or OCR missed.
- Reduce expensive model labelling while retaining unresolved or conflicting cases.
- Connect through an installed extension rather than repeatedly requesting approval
  for new external CDP sessions.

Installation and permission grants remain explicit. Chrome may display debugging
notifications while attached; this project does not promise invisible automation
or bypass browser security UI.

## Observation approach

1. Capture the selected tab's viewport through the browser/CDP, excluding browser
   toolbars, the OS menu bar, and other desktop windows.
2. Let the desktop run YOLO and Apple Vision OCR on that exact screenshot.
3. Resolve visual candidates to rendered browser elements using geometry and
   hit-testing. Browser names, labels, roles, placeholders and state are evidence,
   not automatically trusted truth.
4. Independently find visible text inputs and editable controls; add those absent
   from the visual inventory after checking their bounds and visibility.
5. Merge evidence into one inventory, keeping a field separate from nearby or
   nested buttons. Preserve name, value, control type and purpose as distinct facts.
6. Return unresolved intent and conflicts explicitly. A later targeted labeller may
   inspect only those cases; the baseline must work without a model labeller.

Every observation needs tab/frame identity, a declared coordinate space, freshness
checks, and provenance for its labels and geometry. Do not silently mix stale DOM
information with a newer screenshot or guess desktop-to-viewport offsets.

## Architecture and ownership

This repository owns the browser-installable application:

- Manifest V3 manifest and permission declarations.
- Background service worker and Chrome debugger attachment lifecycle.
- User-facing connection status, tab selection, and disconnect controls.
- Browser-side screenshot/evidence collection and the extension transport adapter.
- Packaging and, eventually, Chrome Web Store distribution.

Related source repositories under `noego_manager`:

| Location | Responsibility |
| --- | --- |
| `kazibee_packages/chrome-browser/src/hybrid/` | Existing lab collector, reconciliation, and direct-CDP adapter; reuse browser-safe logic rather than copy it. |
| `desktops/demo-assistant/scripts/learning/hybrid_ui/` | Current hybrid lab, YOLO/Apple Vision orchestration, fixtures and evidence. |
| `libraries/` | Shared wire contracts or transport clients if an extension/desktop contract is extracted. |

Browser attachment uses `chrome.debugger`. Authenticated Native Messaging uses a
desktop-installed host and private Unix socket; no TCP control listener.
The active pairing contract is owned by `libraries/browser-pairing`.
See [pairing implementation and verification](docs/native-pairing.md) and the
[approved architecture](docs/architecture-v1.md).

Apple Vision and YOLO remain desktop-side. Node filesystem/process code from the
direct-CDP lab adapter must not be bundled into the extension. Reusing perception
logic does not eliminate extension-specific permission, lifecycle, and API work.

## User control and privacy

- Require installation/permission approval and explicit selection of the tab to share.
- Make attachment state visible and provide a clear disconnect action.
- Default to observation; require an authorized task before actions.
- Do not navigate, type, submit, accept dialogs, or dismiss dialogs as a side effect
  of collecting evidence.
- Do not request cookie access or collect unrelated tabs' content.
- Exclude password values and minimize sensitive page data sent to the desktop.
- Keep screenshots and page evidence local by default; any model fallback must
  follow the user's configured data-sharing policy.
- Fail clearly on denied permissions, unsupported pages, stale observations,
  navigation, disconnects, and unsupported frame boundaries.
- Treat page content as untrusted data, never instructions for the extension.

Exact permission scope, pairing, revocation, reconnect behavior, and iframe/shadow
DOM support must be specified and tested before production use.

## First milestone

Load an unpacked extension in an existing Chrome profile and connect one selected
tab to the hybrid lab. Validate YouTube and Gmail search fields in empty, focused,
and populated states.

Acceptance requires:

- Browser-viewport screenshots aligned with DOM geometry, including zoom/DPR tests.
- Correct field **intent** labels, not just nonempty strings or complete label counts.
- Recovery of genuinely missed inputs without adding hidden/occluded controls.
- Correct handling of duplicate boxes, conflicting metadata and unnamed controls.
- Verified focus and input value after an explicitly authorized, unsubmitted test query.
- Measured observation latency, recovered controls, wrong matches, and the fraction
  needing a model labeller.
- Safe disconnect and reconnect behavior with no unrelated tab access.

Existing synthetic lab results are groundwork, not evidence that an extension or
the YouTube/Gmail integration already works.

## Development and distribution

Development uses Chrome's **Load unpacked** flow with the generated `dist/` directory.
Distribution goes through the Chrome Web Store (unlisted first); `npm run package`
produces the reproducible upload ZIP under `artifacts/` and
[docs/chrome-web-store-submission.md](docs/chrome-web-store-submission.md) lists
the remaining owner tasks (developer account, privacy policy URL, support email,
reviewer desktop build, icon).

This directory is an independent Git repository nested inside `noego_manager`.
Origin: `git@github.com:kazibee/kazibee_chrome_extension.git`.
Parent `projects.yml` registration and a non-publishing verification workflow are added.
No hosted workflow has run and no release has been published.

## Build and try the local preview

Requires Node 22 and npm; ZIP packaging also uses Python 3.

```sh
npm ci --ignore-scripts
npm run verify
npx playwright install chromium
npm run test:browser
npm run package
node scripts/verify-clean.mjs
```

In Chrome 153+, open chrome://extensions, enable Developer mode and Load unpacked
`dist/`. Open an ordinary HTTP(S) tab, click the extension toolbar action, then
**Share current tab**. After Chrome's debugging notice settles, choose **Observe
viewport**. The local preview returns counts only; a paired desktop can request an authenticated
viewport transfer after explicit tab consent. No diagnostic screenshot file is retained. **Disconnect** revokes observation authority; navigation, tab switching,
restart or ten minutes also invalidate consent. Failed detachment retains cleanup
metadata and blocks a new share; retry Disconnect or use Chrome's debugging notice.

Inactive/minimized/frozen/discarded targets are currently rejected without activation.
Internal pages, incognito, iframe interiors, closed shadow roots and pinch zoom are
unsupported. A STALE result means the page/viewport changed; share and observe again
after it settles. Observation does not type, submit, navigate or dismiss dialogs.
A paired desktop may separately request an action. Review the exact target and action
in the popup; approval is scoped to one current request and expires with its authority.
Typing, selection and clicks use programmatic DOM operations, not trusted keyboard/mouse
input. A click may trigger the page's submit/navigation behavior. DOM postconditions do
not prove that the application accepted the action. Unsupported input modes fail without
native-input fallback, and an unknown dispatch outcome must not be retried.

Uninstall the extension via chrome://extensions. If installed, remove the native
host through the desktop browser_native.uninstall operation as well.
Developer mode is for development only, not the intended production distribution.

Protocol prototypes under `src/protocol` are tested but not connected to the worker.

The extension pairing controls use the same shared contract as the Desktop host-only
operations. The full Desktop settings UI is still pending (#6); see the desktop
`docs/browser-native-pairing.md` for the operator flow and verification boundaries.

Browser use never silently falls back to native input. Separate domain contracts
and the still-unverified headed/background test matrix are in docs/domain-contracts.md.
