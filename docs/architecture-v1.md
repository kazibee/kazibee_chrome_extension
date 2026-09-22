# ADR 001 — browser companion v1

Status: **APPROVED for implementation, 2026-09-19**. Owner response: yes go ahead
with all of these. Transport, scope and proposed acceptance gates are approved.
Approval is not evidence of implementation or qualification.
No release, Git commit, account creation or publication is authorized.

## Evidence and ownership

The extension directory currently contains an untracked design README.
The local browser package owns `src/hybrid/collect-browser-evidence.mjs` and
`reconcile.mjs`; both are browser-safe. Its `cdp-transport.mjs` imports Node
filesystem/process-environment code and must not enter the extension bundle.
Package source is local/uncommitted. Consume a versioned, packed browser-safe
export; do not copy its implementation or rely on a sibling checkout in releases.

The desktop hybrid lab reports synthetic direct-CDP success, not extension or live
YouTube/Gmail acceptance. Its README/FINDINGS explicitly identify missing production
integration, persistent target identity, computed AX naming and live qualification.
Existing collector observations use traversal-local integer IDs: these are not
safe persistent action handles.

Ownership: extension app/lifecycle/UI here; reusable collection/reconciliation in
@kazibee/chrome-browser; native host, desktop pairing and perception/Computer Use
integration in the desktop repository; shared versioned wire contracts in a
dedicated library only after both consumers and packaging are defined.
Preserve existing changes in all repositories. Parent projects.yml is already dirty.

## Decision proposed for approval

Use Chrome Native Messaging to a desktop-shipped host, then a private local IPC
channel into the running desktop. No HTTP/WebSocket browser-control listener.
An authenticated network bridge remains the alternative, but adds origin, port,
credential and localhost attack surfaces without eliminating installation.

Native Messaging is not sufficient authentication of arbitrary same-user processes.
The host must restrict its caller origin to the exact installed extension identity.
The desktop must independently authenticate its installed host and pairing, and
scope conversation requests. Never trust an origin command-line argument alone.
The desktop private IPC design must use a protected per-user endpoint, bounded
framing, installation-scoped credentials and challenge-response. Same-user
malware able to read process secrets remains an explicit residual risk, not a
claimed security boundary. No browser profile/cookie copying.

Pairing is user-initiated in both UIs. Exchange fresh nonces, show a matching
short authentication string derived from the full authenticated transcript, and
require confirmation on both sides within 120 seconds. Rate-limit failures.
Generate per-installation keys securely; store desktop secrets in Keychain and
extension credentials only in extension-local storage with content-script access
disabled. Do not use a global secret or put credentials into URLs/logs.
Pairing identity includes installation ID, extension ID and a random profile-scoped
client ID. Never sync credentials between profiles.

Revoke on either side closes the live port, deletes pairing credentials and
invalidates sessions, pending work and action grants. Reconnection always makes
a fresh session; saved pairing metadata never means connected or authorized.
No automatic action restoration on worker/browser/desktop restart.
Installer repair must not resurrect a revoked pairing.

## Proposed support matrix (qualification pending)

- Initial qualification target: macOS 15.5 arm64 and Chrome 153, matching this
  machine (15.5 build 24F74; Chrome 153.0.8010.52).
- These are targets, NOT a claim that extension support has been tested.
  Other OS/architecture/browser versions fail capability negotiation until qualified.
- Apple Vision and YOLO execute on desktop, never in the extension.
- Ordinary HTTP(S), one selected tab in one non-incognito profile.
- Reject internal/extension/file pages, incognito, and policy-denied attachments.
  No enterprise-policy bypass; managed environments require separate qualification.
- Top-level viewport and open shadow roots only. Iframe interiors and closed
  shadow roots explicitly remain uncovered, even when same-origin.
- DPR 1/2 and page zoom 80/100/125/150 percent are qualification cases.
  Reject pinch scale != 1, visual viewport offsets != 0, nonuniform mapping,
  excessive images and geometry changes. Fullscreen/resizes require re-observation.
  No desktop-screen coordinate guessing.

## Permission and command matrix

| Surface | Proposed authority |
| --- | --- |
| activeTab | User gesture identifies the current tab, avoiding unrelated tab inventory |
| debugger | Attach only after explicit share confirmation; required CDP subset only |
| nativeMessaging | Extension worker to the exact registered host |
| storage | Pairing metadata only; no persisted live authorization or observations |
| Host permissions / cookies | None |
| Content scripts / external messaging | None |
| Popup internal messages | Exact own extension page URL and ID; validate sender and schema |

UI permission expansion must update this matrix first. Do not request tabs access
just to populate an unrelated-tab picker. Changing the selected tab requires a new
gesture and share confirmation.

Internal CDP observation allowlist: Page.enable, Page.getFrameTree,
Page.getLayoutMetrics, Page.captureScreenshot, Runtime.enable,
Page.createIsolatedWorld, Runtime.evaluate/callFunctionOn for fixed bundled
read-only collector functions only; DOM/Accessibility read commands only where
a tested consumer needs them. Never accept method strings, expressions, function
sources or arbitrary CDP parameters from the native bridge.
Action CDP commands are a separate adapter behind validated task authorization.
No Page.navigate, dialog handling, downloads, cookie or browser-wide command API.

## Session and lifecycle

Unpaired -> pairing -> paired/disconnected -> connecting -> attached.
Operational substates: observing, stale, denied, unsupported, failed.
An action grant is separate from pairing, connection and observation consent.
The worker owns live state; popups fetch an authoritative projection on every open.
Badge contains state only, never page text. Disconnect stays prominent.

Bind every operation to connection, conversation owner, session, selected tab,
top frame, document generation and observation. Navigation (including same-document
navigation), tab replacement/close/switch, detach, port loss, dialog opening,
revocation, permission loss and worker restart invalidate in-flight results.
Keep action grants in memory only. A closing popup neither grants new authority
nor conceals the connected badge. A restarted worker starts disconnected, checks
and cleans up its own orphan attachment, and cannot infer consent from storage.

Every awaited boundary rechecks the generation token before publishing or acting.
Serialize actions per session; cancel queued work on invalidation. A timeout after
dispatch is an unknown outcome, never permission to retry a possibly executed action.
Do not navigate, focus, scroll, dismiss dialogs or otherwise mutate the page while
collecting observations.

## Proposed protocol v1

Strict UTF-8 JSON objects; reject unknown fields, invalid numbers, unknown versions,
unknown capabilities and excessive nesting before dispatch.
Envelope fields: protocolVersion (1), kind, requestId, connectionId, sessionId,
conversationId, tabId, frameId, documentId, observationId, sequence, payload.
Pre-session hello/pair messages use a separate schema, not optional identity fields
on all authenticated operations. Response echoes request and full binding.
Each direction uses monotonically increasing sequence numbers authenticated with
the session transcript; reject repeats and cross-session replay. A fresh connection
gets fresh random nonces/IDs. Never downgrade silently.

Message families:
- hello / capabilities: product and protocol versions, platform, nonce, allowlist;
- pair.request / pair.confirm / pair.reject / revoke;
- session.select / session.disconnect / session.state;
- observation.capture / observation.cancel / observation.result;
- observation.resolve: bounded visual candidates for the SAME screenshot/hash;
- action.request / action.result: task ID, grant ID, target, supported operation;
- transfer.begin / chunk / ack / end / abort;
- heartbeat / error.

Only the extension UI can create selected-tab consent or action grants. A remote
session.select can request a consent UI, not attach. Page evidence is never a
command and cannot create authority.

Proposed bounds (policy limits, NOT benchmark results):
- 256 KiB total encoded message, 128 KiB decoded chunk, 16 MiB PNG/transfer.
- At most 4 chunks in flight, one transfer and one observation per session.
- 1,500 visual/control candidates; collector visits <= 20,000 nodes.
- 10 second individual browser read timeout; 30 second full observation deadline.
- 15 second heartbeat interval, 45 second liveness expiry.
- 5 second maximum action-target age; revalidation is still mandatory.
- 10 minute idle consent expiry; action grants one-use and <= 60 seconds.
- Monotonic deadlines locally; wall-clock timestamps are evidence, not authorization.

Transfer binds full session/observation ID, MIME, byte count, chunk count and SHA-256.
Reject duplicate/out-of-order chunks, wrong count/hash, interruption and timeout;
discard partial buffers. Sender waits for acknowledgements. Cancellation frees
buffers and rejects late chunks. No persisted transfer resume across reconnects.

Errors are typed and sanitized: DENIED, UNPAIRED, VERSION_UNSUPPORTED,
CAPABILITY_UNSUPPORTED, TOO_LARGE, MALFORMED, RATE_LIMITED, BUSY, STALE,
CANCELLED, DISCONNECTED, DIALOG_OPEN, TIMEOUT, UNKNOWN_ACTION_OUTCOME.
Never forward raw exceptions containing URLs, typed values or credentials.

Required contract fixtures: valid handshake/observation/result/disconnect,
denied action, unsupported version, oversized payload, wrong owner/tab/document,
stale observation, repeated sequence, malformed/unknown command, cancellation,
interrupted chunk transfer and late response after disconnect.
Executable validation fixtures remain to be implemented after contract review.

## Observation and action safety

Bracket the immutable screenshot with document and geometry/evidence checks.
Send identical PNG bytes/hash to YOLO and OCR. Hash detects byte differences, not
semantic freshness. Metadata equality is non-atomic; transient or paint-only
changes may escape it and must be disclosed.

Start inventory from visual candidates. Resolve by verified browser identity;
independently recover visible editable fields. Retain field and nested button
separately, name/value/kind/intent separately, provenance/conflicts explicitly.
DOM heuristic names are not computed AX names. Unmatched visual text is not an
action target. Reconciliation confidence is not independent intent accuracy.

Persistent action targets must reference a current real node/document, not a reused
traversal index. Recheck identity, geometry, visibility, occlusion, editability and
grant immediately before dispatch. Do not target passwords/sensitive controls in
v1. After focus/type verify active control and actual value, then create a fresh
observation. Click/select/key/scroll each require explicit capability and outcome
checks; reject unimplemented operations. No implicit Enter/submission or blind retry.

## Threat model and privacy gates

| Threat | Required mitigation and verification |
| --- | --- |
| Untrusted page / prompt injection | Fixed collector, typed data-only payloads; no policy from page text |
| Forged peer / malicious extension | Exact host allowlist plus authenticated installation/pairing and replay tests |
| Cross-tab/conversation confused deputy | Full binding at dispatch and completion; race tests |
| Stale/replaced target | Document/node verification and one-use grant; no automatic retry |
| Oversized/malformed data | Strict schemas, pre-allocation limits and transfer deadlines |
| Worker/desktop restart | No authority persistence; revoke and downgrade tests |
| Private content leakage | No raw logs; local operational buffers only; no silent uploads |
| Supply-chain / remote executable code | Pinned dependencies, local bundles, licenses and inspected artifacts |

Password values must be omitted from browser evidence. Screenshots can still
contain sensitive data: user-selected tab consent is not blanket model-sharing
consent. No model fallback by default. Diagnostic bundles are opt-in, local, private,
bounded, previewed and deletable; no evidence retained after operational expiry
when diagnostics are disabled. Exact retention and redaction tests are issue #13.

Release blockers require regression evidence and independent security review;
a self-review or Chrome Store approval does not substitute for issue #15.

## Proposed qualification gates for owner review

Before measurement: independently annotated >= 100 target-state observations across
synthetic cases and live YouTube/Gmail, including empty/focused/populated search.
Separate reports for synthetic, live and negative/security cases.
Proposed gates: search intent and target accuracy 100% on named required scenarios;
overall resolved-control intent precision >= 99%; missed-field recovery >= 95%;
zero unauthorized actions, false actionable additions and duplicate resolved targets;
unresolved intent fraction <= 10%; mandatory model calls = 0.
Proposed latency budgets: warm p95 <= 2 seconds, cold p95 <= 10 seconds, including
capture, transfer, perception and reconciliation but excluding user consent.
Report p50/p95 separately with >= 30 cold and >= 100 warm samples.
These thresholds are proposed acceptance decisions, not measured performance.
Failure blocks release rather than silently weakening thresholds.

## Approval and release ownership

Project owner approves transport/platform/limits/quality gates and UI mockups.
Implementer provides tests/artifacts and lists gaps. Independent reviewer signs
security/privacy. Owner supplies actual Store account, extension ID, support
contact, privacy-policy host, signing/distribution access and publication approval.
No credentials should be pasted into issue comments or documentation.

All issues remain open until their actual acceptance criteria pass.
#6 requires rendered mockup approval before accepted UI implementation.
#17 additionally requires credentials, review and testing the distributed artifact.

## Official references checked 2026-09-19

- [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging):
  registered host, explicit origin allowlist, length-framed JSON and asymmetric
  message limits. The proposed application limits above are deliberately lower.
- [Debugger API](https://developer.chrome.com/docs/extensions/reference/api/debugger)
- [Worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)

These documents describe platform behavior, not proof of this extension working.

## 2026-09-19 domain amendment

The owner requires distinct browser_use and computer_use tools/session owners,
not shared target IDs, permissions, coordinates or input dispatch. See
[domain-contracts.md](domain-contracts.md) for the routing/failure/handoff matrix.
The transport now explicitly declares browser_use.observe and browser domain/viewport
tags, with negative cross-domain schema tests. Native input fallback is prohibited.
No hidden tab/window/application activation or focus emulation is enabled.
Background/headed sentinel qualification remains unverified and cannot waive
collector truncation or freshness failures. This supersedes any interpretation
of capability fallback as automatic native input.
