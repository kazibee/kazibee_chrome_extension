# Store submission and user guide draft

> **Superseded 2026-09-22.** This draft describes the earlier native-messaging /
> pairing design (extension 0.1.0). The shipped extension uses a loopback
> WebSocket with no pairing. Current submission material is in
> [chrome-web-store-submission.md](chrome-web-store-submission.md). Kept for history.

**Unpublished review draft.** Publisher account, visibility, support/security
contacts, hosted privacy-policy URL, independent review, compatible signed desktop
installer and Store-approved artifact are not supplied. These are concrete release
blockers, not implied approvals. Do not submit placeholder contacts or publish.

Listing description: Kazibee Browser Companion lets a paired Kazibee desktop
observe a tab you explicitly share. Browser actions require a separate Allow once
approval showing the exact target and action. Pairing, tab sharing and action
approval are separate controls. Chrome may display debugging security notices.

Supported preview: Chrome 153+, Manifest V3 extension 0.1.0, shared wire v1 with
separately negotiated observe, resolve.v1 and actions.v1 capabilities. The local
desktop implementation is the compatible counterpart; a published desktop version
has not been qualified. Legacy observe-only peers may connect but cannot resolve
or execute actions. Unknown protocol versions/capabilities fail closed. No prior
production extension version exists here to substantiate upgrade/rollback claims.

## User journey for the eventual approved distribution

1. Install the approved desktop build and Store extension in your existing profile.
   Production users must not need Developer mode, terminal flags or copied profiles.
   Currently available unpacked artifacts are development previews only.
2. Use desktop Browser settings to install/register its native host. Begin pairing,
   enter its invitation in the extension and compare the matching code in both UIs.
   Confirm both sides; never approve an unexpected pairing prompt.
3. Open the intended tab and use the extension to share it. Chrome's debugging
   notice is expected; do not disable browser protections to hide it.
4. Authorize the conversation in desktop Browser settings. Observe before acting.
   For each supported action, inspect the extension popup and choose Allow once
   or Reject. Expired approval requires a new observation and approval.
5. Disconnect stops tab authority. Revoke pairing removes the saved relationship.
   Navigation, tab switches and worker restart require fresh tab consent.
6. To uninstall, revoke pairing, disconnect, remove the extension, then uninstall
   the native host using desktop settings. Remove the desktop app separately if
   no longer needed. Browser profile/sign-ins should remain untouched.

Troubleshooting: unavailable host requires compatible desktop installation;
version mismatch requires an explicitly compatible update; stale targets require
fresh observation; unknown action outcome requires inspecting page state before
any new action. Never automatically retry potentially executed actions. Inactive,
minimized, frozen and discarded targets are unsupported; do not activate another
window or use global input as a fallback. Native dialogs require separate native
handoff and native authority, followed by a fresh browser observation on return.

## Reviewer and rollout checklist

Provide Store reviewers a non-sensitive authored fixture and the compatible
installer, pairing instructions, permission rationale and data-flow disclosure in
security-and-release-review.md. Existing screenshots under artifacts/browser show
local test UI; final Store screenshots need owner-approved actual-product captures.
No real account passwords or production session data belong in reviewer fixtures.

Before staged rollout: approve publisher/support ownership and privacy policy;
pass independent security review, supported live/headed/OS-vault/package gates;
record exact ZIP and desktop checksums; verify clean-user install, upgrade,
revocation and uninstall. Then owner may explicitly authorize submission. Track
Store feedback and test the actual approved artifact, not just local ZIPs. Rollout
and rollback must preserve authentication/capability checks; unsupported versions
must instruct users to update/re-pair rather than silently restore authority.

Preview release notes: authenticated selected-tab observation, local detector/OCR
reconciliation, exact retained browser targets, one-use action approval, bounded
transfers, explicit cancellation and privacy-limited inventory. This is not yet a
release announcement or promise of universal site/background support.
