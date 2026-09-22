# Current evidence addendum — 2026-09-19

The historical preview report below is superseded where noted here. Current local
`npm run verify` passes lint/typecheck and 61 tests; clean standalone source staging
runs npm ci/verify/package without sibling checkouts and produces the identical
12-file ZIP. Required development dependencies remain local source links. Refreshed
owned tarballs and only the staged package/lockfile provide standalone builds.
Artifact inspection checks exact permissions/CSP, file allowlist and ZIP member
hashes. Production advisory scan reports zero known vulnerabilities; no independent
security sign-off is inferred. ZIP SHA256:
`1316d1bdb2c5050981875c057c458a3dd017cb30d0682b47483d324291f13299`.

Connected observation and action implementation/evidence now exist: see
native-pairing.md, security-and-release-review.md, fallback-decision.md and
store-release-draft.md. The old “no actions/no connected inventory” bullets below
are historical gaps, not current source status. Hosted CI, prior-version upgrades,
independent review, live sites and approved distribution are still unverified.

---

# Local preview verification — 2026-09-19

This is **not** all-ticket acceptance or a release qualification report.
Architecture/scope/gates approved in conversation; production implementation remains
tracked in ticket-ledger.md.

## Commands actually run

| Command | Result |
| --- | --- |
| npm run verify | exit 0: lint, strict TypeScript, 41 unit/contract/capability tests, browser bundle |
| npm run test:browser | exit 0: 6 browser/artifact tests |
| node scripts/package.mjs | exit 0: 11-file ZIP |
| node scripts/verify-clean.mjs | exit 0: isolated npm ci/verify/package, matching ZIP hash |
| node --test ../../kazibee_packages/chrome-browser/src/hybrid/*.test.mjs | exit 0: 10 package tests |
| npm audit --omit=dev --audit-level=low | exit 0: zero reported production vulnerabilities |
| node docs/ui/build-preview.mjs | exit 0: light/dark, 13 states, 1440/320 overflow checks, keyboard/focus/disabled checks |

A clean temporary **source copy**, not a Git checkout, was used because the work is
uncommitted. It contained the pinned package/lockfile and vendored hybrid tarball,
with no sibling checkout or private credentials. The design preview renderer alone
uses the neighboring desktop theme toolchain; it is excluded from production build.

ZIP: artifacts/kazibee-chrome-0.1.0.zip
Latest authenticated-bridge ZIP SHA-256: eef0b2e3f672d47db6086477aa5581713de85e9916643d6a0e183bc1fde39b13

## Browser evidence and substitutions

Chrome for Testing 153.0.8010.12, macOS 15.5 arm64; isolated temporary profile.
Tests load the actual dist extension, invoke Chrome's Extensions.triggerAction
to grant activeTab, and call the real sender-validated worker from its bundled popup
document. This is an automated consent simulation, not manual existing-profile UX
or proof of Store installation. The test-only unsafe-extension-debugging flag is
not a production user requirement.

Actual extension screenshot pixels match independently styled input border/interior
coordinates at native DPR 1 and 2. Native viewport dimensions are measured independently.
No OS/browser chrome is present in the inspected synthetic screenshot.
Test intercepts screenshot response only in the isolated worker to inspect immutable
bytes; no test hook or screenshot export is shipped.

Tests cover navigation/tab switch invalidation, popup reload, disconnect, unknown
command denial, and actual worker target termination followed by fresh no-authority
state. Separate real-browser package checks cover sensitive autocomplete omission,
ARIA disability/read-only, hidden/occluded controls and dense-page truncation.

Chrome's debugging notice changes viewport height while appearing. Early captures
correctly failed freshness checks. The test waits for five stable animation frames
after attach, rather than removing freshness checks or hiding the notice.
Playwright emulated metrics were replaced with native window/DPR settings to avoid
multiple CDP clients mutating emulation state. No stability/atomicity guarantee is
inferred for arbitrary animated pages.

## Unit evidence

Controlled seams cover late attachment after cancellation, idle consent expiry,
pending reads, dialogs left untouched, failed/hung detach preserving cleanup identity,
malformed/oversized PNG, changing document/geometry/evidence, expired resolution,
strict JSON/framing, replay/identity checks, tiny-chunk amplification, concurrent
hash completion and cancellation during hashing.

These are injected seams, not an authenticated desktop journey.
Protocol foundation is currently unconnected; see protocol.md.

## Design evidence

Generated light/dark contact sheets and narrow/focus views under docs/ui/screenshots.
Parent inspected dark contact sheet, dark focus, light narrow long-title fixture,
and the real synthetic viewport image. Long titles wrap and focus is visible in
those inspected examples. This does not establish contrast ratios or screen-reader
quality. Exact owner mockup approval remains open. No issue HTML was posted.

## Gaps that block completion/release

- Native pairing/transport implemented and connected tests passed; see native-pairing.md for remaining UI/device/package qualification.
- No extension screenshot -> YOLO/OCR -> agent-visible inventory journey.
- No actions, action grants or stable actionable node identity.
- Full shared protocol, opt-in diagnostics and measurement-based fallback choice pending.
- No live YouTube/Gmail/account actions; no complete zoom/platform/failure matrix.
- No cold/warm p50/p95 performance qualification or independent intent-accuracy report.
- Independent security/privacy/license review and production upgrade tests pending.
- Workflow added locally only; no hosted CI run, commit, push or publication.
- Store account/materials/approval/review and actual distributed install pending.

Early failing tests were used to repair cancellation cleanup, typed error propagation,
and browser harness consent/viewport handling. Their failure is not a current pass.

Latest architecture amendment and #4 connected evidence are recorded in native-pairing.md
and domain-contracts.md. The initial unit-only limitations above are historical;
headed/background operation and the whole release remain unqualified.

## Focus postcondition regression (2026-09-19)

A connected desktop/native-host/extension test reproduced a legitimate CSS
`:focus` width change being reported as an unknown action outcome. The original
node was focused exactly once and no input event occurred. The pre-fix three-case
run failed the resize case and passed replacement and redirected-focus cases.
Post-focus verification now checks the retained node identity, visibility, current
authority and actual focus without requiring the pre-action rectangle to persist.
Preparation, popup approval, and every pre-dispatch geometry/hit-point check remain
strict. Every action still requires a new observation afterward; no input is retried.

Extension verify passed all 61 tests, lint, typecheck and build. The full connected
action matrix passed 9/9, including resize, replacement, redirected focus, explicit
popup consent, Unicode entry/restoration, lost acknowledgement, occlusion, expiry
and revocation. Tested worker SHA256:
`b2bc1392e29caa65d841b48ad1763aa40f553624a766194c10e54f52bd3d7be0`.

This authored regression does not establish the cause of the earlier YouTube
unknown outcome. Public live qualification has not been repeated on this worker.
The earlier Wikipedia populated-observation STALE result remains unclassified;
whole-page evidence freshness checks were not changed. Privacy-safe failure-stage
diagnostics are prepared for the next authorized live run.

## Operation-local evidence drift (2026-09-19)

Issue #5 requires reuse of a valid authorized attachment; #19 requires stale
observation rejection and invalidation on navigation, revocation, disconnect and
expiry. Ordinary DOM drift is not a new consent grant or an attachment failure.
A native-bridge regression failed before the change (9 passed, 1 failed): changing
only noninteractive evidence coverage rejected the inventory but also revoked
selected-tab consent. A private typed evidence-drift error now preserves consent
only when frame, document, URL, time origin and current session generation still
match, and the consent deadline remains valid. The stale lease is discarded and
a new capture is required. Other failures retain fail-closed session invalidation.
An old observation catch cannot invalidate an already changed session generation.

Final verify: 64 tests plus lint/typecheck/build passed. Chromium: 16/16 passed,
including actual noninteractive DOM insertion across screenshot capture, rejected
stale capture, fresh capture under unchanged consent, and subsequent navigation
revocation. Navigation and expiry races remain covered. Worker SHA256:
`67673dc78f5f2444f98fd0b998bf3b842bf856e24f8c18d39a957bab9db5620a`.

The popup status projection now exposes only fixed invalidation/disconnect reason
categories and validated error codes for qualification diagnostics. It stores no
raw exception, protocol payload, URL or page content. Current invalidation reason
resets on explicit selection; the native field is explicitly the last disconnect.
Public live qualification has not yet been repeated on this artifact. These
authored regressions do not prove the exact cause of earlier public-site failures.
