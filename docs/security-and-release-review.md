# Security, privacy and release review — 2026-09-19

> **Partly superseded 2026-09-22.** The pairing, native-messaging, activeTab and
> storage claims below describe the earlier design and do not apply to the shipped
> 0.2.0 artifact. The current permission set, data flow and open security question
> (unauthenticated loopback transport) are recorded in
> [chrome-web-store-submission.md](chrome-web-store-submission.md). Test counts and
> hashes below refer to the earlier codebase.

Status: local implementation review; **not independent reviewer sign-off** and not
permission to publish. Tickets #15–17 remain open until their external gates pass.

## Boundary coverage

| Threat | Evidence | Remaining boundary |
| --- | --- | --- |
| Forgery/replay/reflection/version downgrade | shared pairing/resolution/action tests validate authenticated direction, monotonic sequence, session epoch, capability negotiation, strict shapes and byte budgets | same-user malware able to read process secrets is outside the isolation claim |
| Cross-conversation/connection actions | connected desktop action test rejects wrong owner and consumed observation; bridge tests reject stale epoch and pending publication after cancel | independent adversarial review still required |
| Arbitrary remote code or page instructions | remote action enum only; fixed collector/action functions; own-extension exact popup sender URL; no external messaging manifest surface; artifact policy rejects added origins/permissions/CSP | page labels are untrusted data; downstream model must retain its own prompt-injection policy |
| Stale or substituted nodes | actual CDP and connected tests cover replacement, occlusion, disabled/read-only, navigation, expiry, revoke and unknown outcome without retries | supported live-site and headed action matrix incomplete |
| Worker restart/reconnect | real worker termination loses tab authority; credentials do not restore selected tab or grants | previous production version/rollback matrix absent |
| Sensitive values | collector omits password and sensitive autocomplete; strict inventory projection has no value field; action inputs reject sensitive controls | screenshots/OCR can contain visible sensitive text; complete image redaction is NOT implemented |
| Transfer abuse | actual signed wrong PNG hash and wrong inventory binding tests reject before publication; chunk/frame/aggregate limits and cancellation tests | independent native-host/process abuse review pending |

## Actual data flow and retention

Extension-local storage holds pairing credentials and client ID. Access is limited
to trusted extension contexts (`ChromeDebuggerPort.recover`); it is not an encrypted
vault against same-user malware. Session storage records attached-tab cleanup
metadata, not resumable consent. The extension captures only the explicitly
selected tab through debugger permission. PNG and bounded browser evidence are
transient; the action registry retains exact node objects only for the original
five-second observation window. Cancellation/disconnect/revoke clears authority.
The paired desktop receives the PNG for local detectors and OCR, then receives
normalized inventory. Desktop private PNG cleanup and diagnostic export policy
are separate reviewed desktop responsibilities. Visible labels and text may reach
the user's selected conversational model through normal tool output; this is
separate from the absent vision/model-label fallback. Do not describe this as
"no page data can ever leave the device" or "all screenshots are redacted".

The extension has no direct model/network data-sharing path. It neither reads nor
copies browser cookies/profile credentials. It makes no guarantee of secure erasure
from process memory, swap, crash dumps or third-party desktop/model storage.

## Permission and dependency rationale

Shipped 0.2.0 manifest (see `manifest.json`, enforced by `tests/manifest.test.mjs`
and `scripts/inspect-artifact.mjs`):

- tabs: list/open/navigate tabs and track close/load for the desktop-selected target.
- scripting: inject bundled functions from `src/page-scripts.ts` into the target tab.
- debugger: screenshots and trusted input via CDP while a tab is controlled.
- alarms: 30 s keepalive so the MV3 worker re-establishes the loopback link.
- host_permissions `<all_urls>`: required for scripting/debugger on any user-chosen site.
- No storage, nativeMessaging or activeTab. Transport is `ws://127.0.0.1:<port>`.
- CSP: self scripts only, no eval or remote executable resources. Incognito disabled.

Historical rationale for the earlier design (activeTab / nativeMessaging / storage)
is retained in `architecture-v1.md`.

Bundled runtime: owned browser-pairing and browser-hybrid packages plus Zod 4.3.6
(MIT, notice included). Build tools are development dependencies and absent from
runtime ZIP. Owned pairing is marked UNLICENSED; hybrid has no published license
grant. Owner must approve distribution rights for owned code before publication.
`artifacts/production-audit.json` records the registry advisory scan; it is not a
source security audit or proof that no vulnerability exists. Exact source hashes
are in bundled provenance; ZIP allowlist and per-file hashes are independently
inspected. No external reporter contact or reviewer sign-off has been invented.

## Vulnerability response draft

Before publication the owner must appoint a private security intake contact,
triage owner and backup, publish response expectations, and approve disclosure
policy. On a credible authority/data-exposure report: suspend rollout, reproduce
in an isolated profile, revoke affected pairings if required, retain only minimal
sanitized evidence, coordinate a compatible desktop/extension fix, and require
regression tests plus independent review before resuming. Do not roll back to a
version known to have weaker authorization or unsupported wire compatibility.

## Bounded internal re-review, 2026-09-20

This review was performed by the implementation agent. It is not an independent
reviewer sign-off, penetration test, or approval of residual risk under issue #15.

Findings corrected in source:

- Shipped `public/options.html` incorrectly said YOLO/OCR/actions were disabled
  and diagnostic copies were never retained. `public/popup.html` did not explain
  that derived labels/OCR can reach the conversation model. Both now distinguish
  local raw browser screenshots, derived model-bound text, explicit diagnostic
  retention/export, one-use browser actions, and separately approved native
  screenshot sharing. The disclosure regression failed before the copy fix.
- Active shared `parseWire` returned MALFORMED for numeric unsupported versions.
  It now enforces frame size first, rejects unsupported positive integer versions
  with VERSION_UNSUPPORTED, and still rejects malformed version fields. No
  credential, pairing reservation or session is admitted and no downgrade occurs.
  Active shared and NativeBridge tests cover this; the trusted popup displays a
  clear compatibility explanation. Legacy protocol tests were not used as proof
  of this runtime behavior.

Reviewed boundaries and existing evidence:

- Shared HMAC/HKDF transcript binding, two confirmations, signed negotiated
  capabilities, strict schemas, sender direction, serial monotonic sequences,
  reconnect epochs, durable revocation failure behavior, UTF-8/frame/aggregate
  bounds, and signing-time cancellation: active shared suite 31/31 passed.
- Exact extension-popup sender validation; no external messaging/content-script
  manifest entry; self-only CSP; no remote executable action text; isolated-world
  retained node registry; current document/session/epoch checks; conflict rejection;
  one-use opaque grants bound to invocation; no unknown-outcome retry: extension
  verify 66/66 plus lint/typecheck/build and Chromium 16/16 passed. Connected action
  and observation evidence is recorded separately; it does not prove all adversarial
  page behavior.
- Desktop grants bind conversation to authenticated connection epoch. Private PNG
  leases drain physical readers before removal; diagnostic capture is explicitly
  armed, bounded, expires, and omits image/text by default on export. Fixed reason
  diagnostics do not store raw errors, protocol messages or page data. Source and
  focused regression coverage were reviewed; this does not claim OS-wide secure
  erasure, crash-dump exclusion or model-provider retention control.

Outstanding dispositions before security/release acceptance:

- The post-inspection focus race was demonstrated: old CDP Input.insertText
  reached an unapproved password field after focus changed during tab eligibility.
  The replacement removes all Input.* dispatch from the action transport. A fixed
  isolated-world function validates and mutates the exact retained node within
  one renderer task. Focus and select event reentrancy are checked before later
  effects. Real Chromium regressions cover password focus redirection, geometry,
  sensitive-type and replacement faults, focus reentrancy, select input-handler
  invalidation, controlled value tracking, no-retry response loss and unsupported
  keyboard paths. Current extension verify is 66/66 and Chromium is 23/23.
  Internal separate-agent source review found no additional concrete target-safety
  blocker; this is not external independent security approval. Programmatic events
  are untrusted. Connected/headed/public-site qualification must be refreshed for
  this changed contract; trusted keyboard/IME/contenteditable modes remain unsupported.
- Same-user malware with access to process/extension secrets is outside the stated
  isolation boundary; broad malicious-extension/local-client and stolen-credential
  exercises have not received independent sign-off.
- Screenshot/OCR redaction is incomplete by design and now disclosed. Permission,
  Store privacy policy, publisher/license rights, reporting contact, response owner
  and external reviewer approvals remain publication gates. A registry advisory
  scan is not a source audit.
- Prior-version desktop/browser upgrade, rollback and full supported-platform
  matrix remain separate qualification work. Public YouTube conflict denial is
  a measured action-readiness limitation, not permission to weaken evidence policy.


Final privacy/complexity follow-up: a real-browser sentinel test reproduced a
rejected sensitive control returning its value in the private CDP inspection
response. Inspection now avoids reading sensitive value/selection and returns
empty/null while retaining invalid status. The red and green regression concern
renderer-to-extension minimization; no model or diagnostic export was observed.
The desktop project's official complexity analyzer accepts these external source
paths: maximum cognitive 79.4, maximum cyclomatic 15, within its <=100/<=15 gate.
Action execution remains one synchronous renderer task with named nested helpers.
The final worker SHA256 is c02e8b5e74bd0ff37fa5f2d47869eb0db6d5bbc936c7ff4821a1584e05634272;
review ZIP SHA256 is 5ec2ff97493989eeae58ef2a1167a185504deaaa49861c740bca220b5ecd5add.
These hashes do not grant release approval.


## Additional bounded threat qualification (test-only)

- G1: the actual worker rejects share/action approval from its own options page
  with DENIED and disconnects the options status port without publishing state.
  A second disposable extension's external message/port route is blocked by
  Chrome; the ordinary page has no runtime external-message API. These browser
  pre-handler blocks are distinct from the own-options worker rejection. All
  attempts leave authority empty and issue no debugger attach/command.
- G3: incognito and chrome/file/extension/missing URL cases pass through the real
  selected-tab selection path and reject before attach or commands. Actual Chrome
  reports incognito access disallowed, blocks loading this extension's popup in
  a private context and creates no extension worker there.
- G4: a copied still-valid credential authenticates and supersedes the prior
  session, as expected when the full secret is compromised. After successful
  durable revocation, a separate Node process creates a fresh authority reading
  the same private file store: the copy is UNPAIRED, with no session/capabilities.
  This is shared authentication evidence; conversation authorization remains a
  separate desktop boundary. No claim distinguishes a stolen valid full secret
  from its legitimate owner.

These additions change only tests. Shared suite: 32 passed; extension unit suite:
71 passed. They do not establish external owner/license/privacy approval or the
prior/current/rollback installed-artifact lifecycle gates.
