# browser_use / computer_use separation

User architecture amendment, 2026-09-19; applies to #1, #2, #10, #11 and #14.

## Separate contracts

| Contract | Target | Coordinates | Authority / execution |
| --- | --- | --- | --- |
| browser_use | Profile client, selected tab, frame, document, observation | viewport-css-pixels | Browser consent; fixed browser/CDP allowlist |
| computer_use | Native application/window and fresh native observation | screen-pixels | Separately authorized OS/native interaction |

The shared library exports strict BrowserTarget and ComputerTarget parsers.
Cross-domain and cross-coordinate references are rejected, never converted or
interpreted as interchangeable numeric IDs. Browser sessions/capture results now
carry domain=browser_use. Authenticated capability and request are named
browser_use.observe; transfer metadata includes the domain and coordinate tag.
No computer_use command exists in the native bridge allowlist.

These are transport/target contracts. The separate agent-facing tool registrations,
conversation session owners and action dispatchers remain #10/#11 work; existing
native Computer Use is not repurposed or silently selected by this change.

Detection, OCR, reconciliation and intent labelling may be shared algorithms.
Targets, consent, coordinate systems and execution dispatch may not be shared.

## Focus and failure policy

Production browser code never activates Chrome, raises a window, switches an active
tab, calls Page.bringToFront/Target.activateTarget or sends global mouse/keyboard
input. Page-local focus is not OS foreground focus. Browser actions use the selected CDP session, exact retained DOM identity, and a
separate one-use approval from the trusted extension popup. Successful actions
verify applicable page state and require a fresh observation before another action.

| Condition | Required browser outcome | Native fallback |
| --- | --- | --- |
| Missing extension/host, disconnected/revoked peer | Explicit bounded unavailable/denied result | Never |
| Stale document, navigation, invalid screenshot/evidence | Reject; discard partial transfer | Never |
| Wrong-domain reference | Schema/authorization rejection | Never |
| Inactive, minimized, frozen or discarded target | Currently explicitly unsupported; no activation workaround | Never |
| JavaScript dialog | Stop browser observation, report dialog; do not dismiss | Never automatic |
| Browser toolbar, OS file picker/native dialog | Explicit handoff request, separate native target/authority/fresh observation | Only after that handoff |

Returning from a native handoff must revalidate browser session/document and observe
again. There is no focus/visibility-emulation policy enabled.

## Verification state

Unit tests reject cross-domain targets and activation/global-input commands.
The Chrome adapter checks active/discarded/frozen/minimized eligibility before
attachment and before browser commands, without activation calls.
Those capability unit checks are NOT headed/background qualification.

Background operation remains unverified. #14 must separately test:
- another foreground application with an instrumented input sentinel;
- an inactive target tab while another tab stays active;
- a minimized Chrome window;
- frozen/discarded/unavailable targets.

For supported cases prove capture → page-local focus → unsubmitted typing → value
verification → clear/restore, recording foreground window/app and active tab
before, during and after, including transient focus stealing and stray input.
For unsupported cases prove bounded rejection without side effects.
Headless success is insufficient. The collector's 50 ms truncation and freshness
checks remain enforced; focus tests cannot waive observation validity.
