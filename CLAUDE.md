# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A Manifest V3 Chrome extension (vanilla JS, ES modules, no build step, no dependencies, no tests or linter). It has an always-animated toolbar icon and a popup that opens floating timer/stopwatch/pomodoro windows. The UI uses a "hand-drawn sketchbook & cat" theme.

## Development

- No build: load the repo root as an unpacked extension at `chrome://extensions/` (Developer mode → Load unpacked). After editing, click reload on the extension card.
- Debug the background service worker from the "service worker" link on the extension card. Debug popup/floating windows by right-clicking → Inspect.
- `node --check js/<file>.js` is a quick syntax check. Pure helpers in `js/utils.js` can be run under Node directly.
- `js/dev-shim.js` (imported first by `js/popup.js`) mocks `chrome.storage`/`chrome.windows`. This lets you open `pages/popup.html` in a normal browser tab (served over HTTP, because ES modules need it). The other pages have no shim.

## Architecture

**Shared modules — reuse these, don't re-implement them**
- `js/utils.js`: time math and formatting (`formatDuration`, `msUntilTimeOfDay`, `parseHHMM`, `currentHHMM`, `padZero`) and `startSecondTicker(fn, offset)`. Every display uses this ticker, which fires once per wall-clock second, aligned to `offset` (a timer's `endTime` or a stopwatch's `startTime`). Don't add `setInterval` loops.
- `js/storage.js`: every `chrome.storage.local` key (`KEYS`, `WINDOW_ID_KEYS`, `LEGACY_KEYS`), plus the timer helpers (`getTimer`, `setTimer`, `clearTimer`, `isTimerPaused`, `timerRemainingMs`) and `onKeyChange`.
- `js/windows.js`: `openFloatingWindow(page, {width, height, idKey, reuse})` positions the window on-screen at the top right. It allows one window per kind (it focuses the existing window instead of opening another) and stores the window id under `idKey`.
- `js/sound.js`: `playAlarm()` loads `assets/idiot.mp3` only the first time it plays.

**Background icon animation (`js/background.js`, `js/icon-animator.js`, `js/gif-decoder.js`)**
- `loadIconFrames` decodes `assets/jinx.gif` once per worker lifetime. It composites frames in a JS RGBA buffer (handling disposal modes 2/3 and interlacing) and keeps only 16px and 32px `ImageData` per frame, together with each frame's GIF delay.
- A `setTimeout` chain calls `chrome.action.setIcon` using each frame's own delay. These API calls keep the worker alive. `chrome.idle` pauses the animation when the user is idle or locked (60s) so the worker can sleep. The `iconHeartbeat` alarm (30s, which is Chrome's minimum) only restarts the loop after the worker is killed. All listeners are registered synchronously at top level.
- To change the animation, replace `assets/jinx.gif`. `manifest.json`'s `default_icon` is only the static fallback.

**Popup → floating windows (`js/popup.js`)**
- The popup never runs timers itself. It writes state, calls `openFloatingWindow` for `pages/timer.html`, `pages/stopwatch.html`, or `pages/pomodoro.html`, and then closes itself. Window sizes are in the `WINDOWS` table.
- It also has a from/to time-difference calculator. Only `toTime` is saved; "from" always defaults to the current time.
- `js/time-picker.js` turns text inputs into a modal scroll-wheel 12-hour picker (`initTimePicker(input, {title})`). Input values stay in 24-hour `HH:MM` format, and a `change` event fires when a value is picked.

**Storage contract (documented at the top of `js/storage.js`)**
- `timer`: `{mode: "target"|"duration", targetTime?, endTime, remainingMs}`. Even target-time timers store an absolute `endTime`, calculated once when the timer is set, so a timer that elapses while the PC sleeps still rings on wake. Paused means `endTime: null` and `remainingMs` is set (duration mode only). Remaining time always comes from the clock.
- Timer lifecycle: only one timer exists at a time. `cancelActiveTimer()` in the popup clears the state *before* closing the window. Keep that order: otherwise `background.js`'s `windows.onRemoved` handler could wipe a newly set timer. When time is up, `timer.js` plays the alarm and removes `timer`. `background.js` clears `timer` when the timer window closes, clears all `*WindowId` keys when any floating window closes and on browser startup, and clears `LEGACY_KEYS` on install/update.
- `stopwatch`: `{startTime, elapsed, running}`. A running stopwatch keeps counting while its window is closed.
- Pomodoro (`js/pomodoro.js`) keeps its state only in memory. Phases advance on exact boundaries, even across PC sleep.

**Styling:** Every page loads `css/fonts.css` (the bundled woff2 fonts from `assets/fonts/`; there are no network font requests), then `css/theme.css`, then (except `timer.html`) the shared `css/styles.css`. Each HTML page also has a large inline `<style>` block.
- **Colors live only in `css/theme.css`** as CSS variables, with a `prefers-color-scheme: dark` override (the "night sketchbook" theme follows the system; there's no toggle). Use the tokens, not hex values, for neutrals:
  - surfaces: `--paper`, `--card`
  - text: `--ink`, `--muted`
  - borders: `--pencil`
  - lines: `rgba(var(--line-rgb), a)`
  - shadows: `rgba(var(--shadow-rgb), a)`
  - Text on colored buttons uses the fixed `--on-accent-light` / `--on-accent-dark`, so it doesn't flip with the theme.
- `pages/pomodoro.html` is always dark: it pins `--gold`/`--terracotta` locally. The cat SVG art keeps its literal colors. Line doodles that sit directly on the paper (paw, Zzz, motion dashes) are recolored from CSS, which overrides the SVG presentation attributes. The CSP is `script-src 'self'`, so inline `<script>` and inline event handlers are not allowed. Put all JS in `js/` files, and give each page exactly one `<script type="module">` entry.
