# Chrome Web Store submission — unlisted first, public later

Status 2026-09-22: **not submitted.** This is the working checklist and the
exact text to paste into the Developer Dashboard. Sections marked OWNER need a
human with the publisher account; nothing here authorizes publication.

Note: `security-and-release-review.md` and `store-release-draft.md` describe an
earlier design (activeTab, nativeMessaging, pairing codes). The shipped code is
different: the worker connects to the desktop app over a loopback WebSocket
(`ws://127.0.0.1:<port>/kazibee-browser`) with no pairing step. Use this file,
not those, for what the extension actually declares.

## Plan

1. Publish **unlisted** — reachable only by the store link the desktop app shows.
   Goes through full Google review; lets us fix review feedback without a public
   listing. Same account, same artifact, same review as public.
2. Later flip Visibility to **Public** in the dashboard (re-review of the listing,
   not a new upload).

## OWNER: accounts and hosted pages

- [ ] Chrome Web Store developer account ($5 one-time, identity verification).
      For a company listing, create a publisher group and add the team.
- [ ] Hosted privacy policy URL (required: `debugger` + `<all_urls>` are
      "user data" permissions). Content: what the extension reads (page text,
      element metadata, screenshots of the current tab), where it goes (only to
      the Kazibee desktop app on the same machine over loopback), what is stored
      (nothing — no `storage` permission), and that no data is sent to remote
      servers by the extension itself.
- [ ] Support email shown on the listing.
- [ ] Confirm distribution rights for all bundled code (review doc flags owned
      packages as UNLICENSED; `npm run build` reports the audited inputs).
- [ ] Real icon artwork. `scripts/build.mjs` currently synthesizes placeholder
      PNGs at 16/32/48/128 — technically valid, but it is what users will see.

## Listing assets

| Asset | Requirement | Status |
| --- | --- | --- |
| Icon 128×128 | PNG | placeholder generated at build |
| Screenshots | 1–5, 1280×800 or 640×400, no device frames | none of the real product yet (`artifacts/browser/*.png` are test captures) |
| Small promo tile | 440×280, optional but recommended | none |
| Short description | ≤132 chars | below |
| Detailed description | free text | below |
| Category | Productivity / Developer Tools | choose |
| Language | English | — |

Short description (131 chars):

> Connects Chrome to the Kazibee desktop app on this computer so it can read and interact with your tabs when you ask it to.

Detailed description:

> Kazibee Browser Companion links your browser to the Kazibee desktop app
> running on the same machine. When the app is open, the extension connects
> to it over a local connection (never the internet) and lets it open tabs,
> read page content, take screenshots of the current tab and perform actions
> such as clicking, typing and scrolling on your behalf.
>
> Nothing works without the desktop app: the extension has no server, no
> account, and stores no data. Disconnect at any time by closing the desktop
> app or removing the extension. Chrome shows a "started debugging this
> browser" banner while a tab is being controlled — that is expected.

## Permission justifications (paste into the "Privacy practices" tab)

Single purpose: *Let the Kazibee desktop app installed on this computer
observe and control browser tabs the user asks it to work with.*

| Permission | Where it is used | Justification text |
| --- | --- | --- |
| `tabs` | `src/browser-control.ts`: `tabs.query`, `tabs.get`, `tabs.create`, `tabs.update`, `tabs.goBack`, `onUpdated`, `onRemoved` | Needed to list open tabs (title/URL) so the desktop app can pick a target, open a URL in a new tab, navigate, and detect when a controlled tab closes or finishes loading. |
| `scripting` | `src/browser-control.ts`, `src/visual-capture.ts`: `scripting.executeScript` with bundled functions from `src/page-scripts.ts` | Injects fixed, bundled functions into the selected tab to read visible text and element geometry and to focus, scroll, and submit elements. No remote code is ever executed. |
| `debugger` | `src/browser-control.ts`: `debugger.attach/sendCommand/detach` | Captures screenshots and dispatches trusted input (clicks, key presses) to the selected tab via the Chrome DevTools Protocol; regular DOM events are not accepted by many sites. Attached only while a tab is being controlled and detached on disconnect. |
| `alarms` | `src/worker.ts`: 30-second keepalive alarm | Manifest V3 service workers are suspended when idle; the alarm wakes the worker to re-establish the local connection to the desktop app. |
| Host permission `<all_urls>` | required by `scripting.executeScript` and `debugger.attach` on any user-chosen tab | The desktop app must be able to work on whatever site the user asks it to; the extension cannot know the set of sites in advance. Access is only exercised on tabs the desktop app targets. |

Remote code: **No.** All executable code is bundled in the ZIP; CSP is
`script-src 'self'`.

Data usage disclosures (tick in dashboard): *Website content* (page text,
screenshots) — used for app functionality only, transferred only to local
software on the user's device, not sold, not used for unrelated purposes.

## Reviewer notes (the "Notes for reviewers" field)

Google's reviewer must be able to exercise the extension, which requires the
desktop app. Provide:

- [ ] OWNER: download link to a signed Kazibee desktop build for macOS (and
      Windows if supported) plus a throwaway test login if the app needs one.
- Steps: install desktop app → install extension → the toolbar badge shows
  "ON" when connected → in the desktop app ask it to open a page and read it.
- Expected Chrome banner: "Kazibee Browser Companion started debugging this
  browser" while a tab is controlled.

Review with `debugger` + `<all_urls>` typically takes days, not hours; expect
at least one round of questions.

## Build and upload

```sh
npm ci
npm run package          # lint + typecheck + tests + build + reproducible ZIP + inspection
ls artifacts/kazibee-chrome-<version>.zip
```

Upload the ZIP in Developer Dashboard → New item. Set Visibility = Unlisted
under Distribution. Record the ZIP SHA-256 (`artifacts/*.zip.sha256`) next to
the store item ID.

Each new upload needs a higher `version` in **both** `manifest.json` and
`package.json` (`scripts/build.mjs` fails if they differ).

## Before flipping to public

- Independent security review of the loopback transport: today any local
  process that can reach `127.0.0.1:<port>` and speaks the protocol can drive
  the browser; the extension performs no authentication of the desktop app.
  Decide whether that is acceptable for public distribution.
- Real screenshots of the product, real icon.
- Support/privacy pages live and linked from the desktop app.
