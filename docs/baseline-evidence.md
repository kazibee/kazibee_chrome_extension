# Baseline evidence — 2026-09-19

## Initial pre-implementation verification

Command (from extension root):

```sh
node --test /Users/shavauhngabay/dev/noego_manager/kazibee_packages/chrome-browser/src/hybrid/*.test.mjs
```

Exit 0: 9 tests, 9 passed, 0 failed, 0 skipped.
This verifies the existing package unit baseline only. No extension, transport,
live-site or release acceptance test ran.

## Desktop integration audit

Child `agent-msg-9469-5` completed a read-only audit; its terminal result was consumed.
No process evidence pointers were available. Parent verified the following source
ranges directly; no desktop edits were made.

Paths below are relative to desktops/demo-assistant:

- `server/services/tools/standard/computer_use/computer_use_tool.ts:205-222`:
  current observe handler requires a native windowId, calls frames.observe and
  gates on screenRecording. Browser observation needs a separate capability path;
  it must not pretend a browser tab is a native window.
- `server/services/computer_use/computer_use_frame_service.ts:268-294`:
  current perception runs detector.detect and native.detectText, merges text,
  and calls labeller.label. Reusing this entire pipeline unchanged would not
  establish the requested model-free browser baseline.
- `server/services/computer_use/computer_use_native_service.ts:79-85`:
  detectText accepts encoded PNG Buffer and delegates to the native OCR addon.
  This is a reusable image input seam, not proof of installed bridge integration.

Next implementation brief must preserve native Computer Use behavior, introduce
an explicit browser observation path, use identical screenshot bytes for both
detectors, and bind completion to conversation/session/document/observation.
Read the desktop repository's full governing instructions before editing.

## Later status

Owner subsequently approved the architecture and numeric gates. A runnable local
extension preview is now implemented. This file preserves the initial baseline;
see verification.md and ticket-ledger.md for current results and remaining work.
All 17 tickets remain open; the complete desktop/release journey is not implemented.
