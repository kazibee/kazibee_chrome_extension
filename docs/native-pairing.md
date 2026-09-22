# Ticket #4 — authenticated Native Messaging boundary

Implemented across the extension, Desktop and libraries/browser-pairing.
This is not completion of the whole epic or a production release.

## Delivered

- Shared strict versioned pairing/authentication/transfer schemas and browser-safe
  client/authority state machines.
- 256-bit one-time invitation, both-side comparison-code confirmation,
  HMAC/HKDF-bound installation/extension/profile/nonces, fresh session sequencing.
- Keychain-backed native host credential, protected Unix socket and OS-encrypted
  desktop pairing store; no TCP listener or plaintext credential fallback.
- Desktop-owned installer/repair/uninstall, bundled host using Desktop's Electron
  executable, and lifecycle integration across ordinary/pending host startup paths.
- Host-only typed Desktop operations for install, begin, status, confirm, revoke,
  observe and uninstall. General UDS and remote renderer policies reject them.
- Extension pairing controls, trusted-context credential storage, explicit reconnect,
  consent invalidation and acknowledged versus local-only revocation.
- Bounded authenticated PNG transfer with stop-and-wait chunk acknowledgements,
  hash/dimension verification, cancellation/disconnect cleanup and deadlines.
- Explicit browser_use domain/capability/coordinate tags and negative domain tests.
  See [domain contracts](domain-contracts.md); no native-input fallback.

Desktop operator/API flow and guide review:
`desktops/demo-assistant/docs/browser-native-pairing.md`.

## Confirmed evidence

- Shared library: 13 tests passing, including expiry, spoofing, replay/reflection,
  revocation/persistence races, concurrent reconnects, shutdown and domain rejection.
- Desktop focused integration: real testWood routes, actual native subprocess,
  stdio/Unix socket, real macOS host Keychain, durable revoke and wrong-origin rejection.
- Real Chrome for Testing connectNative: actual loaded extension and generated native
  registration; two-sided confirmation; observation denied before tab consent;
  authorized screenshot transfer; authenticated revocation acknowledged.
- The Chrome test also passed with the actual Electron executable running the native
  bundle, not an assumed separately installed Node runtime.
- Extension verification: 41 unit/contract/capability tests, six browser/artifact tests,
  lint/typecheck/build and isolated npm-ci artifact reproducibility.
- Full Desktop typecheck passed with warnings; lint had no errors. Full-suite and
  final verification details are recorded below as they complete.

The review reproduced two concrete races before fixing them: an orphaned credential
after disconnect during persistence, and two live sessions after simultaneous
reconnects. Both now have passing regressions. Management operations are serialized,
and shutdown drains pending persistence without admitting new authority.

## Substitutions and remaining qualification

The connected desktop tests substitute only Electron safeStorage with scripted
AES-GCM; auth, routing, native process, Keychain host secret, filesystem and socket
are real. Live protected pairing-file verification inside the complete packaged
Desktop application remains open. Desktop consent is exercised via the real local
operation, not a completed graphical settings surface (#6).

Full install/update/platform matrix, graphical UX, independent security review and
release sign-off remain. #10 still needs conversation-bound browser_use tools and
YOLO/OCR integration. #11 actions remain disabled. Background/foreground-isolation
qualification is not established by these headless tests.

No issue was closed. No commit, push or publication was performed.

## Resolution transport update — 2026-09-19 (#18 / #19)

The extension now negotiates `browser_use.resolve.v1` and retains one observation
lease after PNG transfer. Capture mints the canonical 32-hex observation ID once;
wire metadata, candidate resolution and inventory use that exact ID. PNG base64 is
released after delivery, while bounded capture evidence remains only for the lease.
A second observation or overlapping resolution is rejected without replacement.

The five-second freshness deadline starts at capture completion and includes PNG
transfer and waiting for candidates. Fresh evidence and every capture-binding
field are checked before and after reconciliation and inventory encoding. Only
then does inventory delivery receive its separate 30-second transport deadline;
the deadline does not extend evidence freshness. Desktop detector preparation
must occur before capture. This preserves the initial measured-policy boundary;
new platform performance qualification is still required.

Native receive processing launches response work outside its serialized receive
queue. PNG and inventory ACK families have separate keys. Cancellation always
names the original observe operation, including between phases. Navigation,
consent loss and lease expiry proactively send failure for that original ID.
Disconnect/revocation and worker termination invalidate leases and pending ACKs.
All response publication and cleanup are guarded by lease object, channel and
connection epoch. A synchronous signed-message publication callback checks lease
ownership immediately before native postMessage; cancellation consumes no secure
sequence number and cannot publish a queued stale response.

`inventory-projection.ts` consumes the owned browser package's real reconciler.
It preserves numeric observation-local browser IDs, CSS fractions, explicit nulls,
false states, unresolved intent and original source evidence counts. ARIA expanded
strings normalize to booleans/null; missing matched editable/actionable state
fails shared validation. Only source/candidateId evidence is emitted, without raw
value or redundant evidence text. These omissions are not a complete redaction
claim. Shared strict schemas validate source membership and full capture binding.

Current development dependencies deliberately link the owned source trees:
`../../libraries/browser-pairing` and
`../../kazibee_packages/chrome-browser/src/hybrid`. The browser source directory
now has a browser-safe package manifest for local linking. Vendored tarballs have
not been refreshed or represented as release artifacts; isolated distribution and
upgrade qualification must rebuild pinned artifacts as a separate release step.

Verification for this slice: `npm run verify` exits 0 with lint, strict typecheck,
59 unit/contract tests and the 93-input browser bundle. New tests include N01–N05
using real reconciliation, state/provenance rejection, captured ID continuity,
retained lease ownership, every capture binding mutation, expiry, cancellation
between phases, ACK-family separation and old completion after reconnect. The
native-port tests exercise real shared authentication, SelectedTabSession and
ObservationService with an injected Chrome/native-port adapter; they do not stand
in for the actual desktop Native Messaging journey. The full Chromium browser
suite and connected desktop test are reported separately by their actual runs.
No actions, graphical design, release publication, commits or ticket closure are
included in this slice.

Final browser run: `npm run test:browser` exits 0, all six actual Chromium tests
pass, including DPR 1/2 screenshot pixels, navigation/tab invalidation and worker
termination. `node --test ../../kazibee_packages/chrome-browser/src/hybrid/*.test.mjs`
exits 0, all ten package tests pass with complete browser-state fixtures. Shared
`npm test` exits 0 with 26 tests; `npm run typecheck` exits 0. Extension worker
SHA-256: `fb9ca26689edd61eb7bd685c79c4b5ef7f4f8f81ecaa27ceec48b833fdaf8d75`.


## Authenticated actions (#11 / desktop #214)

`browser_use.actions.v1` is negotiated independently from observation. An action
preparation binds the original normalized inventory, element ID, conversation
owner, task and tool call. Only a retained, named, actionable browser control can
become an opaque target. Its original five-second capture expiry never renews.
The extension popup displays the exact action and owner without opening or focusing
itself. Allow once mints a single-use grant; peer messages cannot mint grants.
Execution rechecks connection epoch, tab/document/generation, node identity,
geometry, visibility, sensitivity, editability and occlusion before dispatch.

Supported primitives use a fixed isolated-world function on the exact retained
node, with identity, visibility, sensitivity, geometry and hit-test checks in the
same renderer task as the effect. Focus uses the native element method; click
uses native `HTMLElement.click()` (an untrusted programmatic click). Type supports
text/search/url/tel inputs and textarea via native value setter plus synthetic
InputEvent; it does not submit. Select supports single-select controls via native
setter plus synthetic input/change events. Synchronous focus/input handlers are
revalidated before any subsequent effect. Home/End move the caret only in the
supported single-line inputs. Scroll targets only the retained scrollable element.

Trusted keyboard/IME input, Enter/Tab/arrows/deletion, contenteditable, window or
ancestor scrolling and applications requiring trusted events are unsupported.
There is no CDP Input or OS fallback. These unsupported modes remain qualification
gaps, not completed action coverage. A checked DOM postcondition is not proof of
application business success. Any lost response after a possible effect reports
unknown and is never retried. Every result requires fresh observation and approval.

The earlier trusted-input evidence below describes the superseded implementation;
it is not acceptance evidence for this programmatic action contract. The security
regression reproduced focus-directed CDP input reaching an unapproved password
field; the replacement removes that input mechanism entirely.

Verification (2026-09-19): extension verify passes 60 tests, lint, typecheck and
94-input bundle audit; browser suite passes 15 tests. Desktop
`tests/browser/browser_use_action.browser.test.ts` passes six connected cases
through real tool/history consumer, Native Messaging, loaded extension and actual
popup Allow once: Unicode insertion/restoration without submission, wrong owner,
consumed observation, untouched unrelated tab, replaced/occluded/stale/revoked
targets, and injected response loss after real input with exactly one dispatch.
Detectors/OCR and desktop credential protection in that authored-fixture journey
are controlled substitutes. Separate real-CDP action tests cover click, focus,
select, key, scroll and cancellation. Popup light/dark renderer screenshots use
mock status, and are not an installed-browser action qualification.

This is headless authored-fixture evidence. Headed foreground/background, real
OS vault, live Gmail/YouTube and packaged release acceptance remain separate gates.
