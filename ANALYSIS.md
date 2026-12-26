# 🔍 CodeType Studio — Full Repo Analysis

Date: 2026-12-26 · Branch: `arena/6d6d6f24-code-writer`
Scope: all 8 JS files, 5 CSS files, `index.html`, `sw.js`, `manifest.json` (~8,400 lines).

---

## ✅ The two bugs you reported — root causes & fixes

### 1. "Text size larger only works on front, not in the recording"

Not one bug but three stacked problems:

| # | Cause | Evidence |
|---|-------|----------|
| a | **Front and recording used different scale tables.** DOM preview: 11/13/15/17 px. Canvas: ×0.75/1/1.25/1.5 of 24 px. Medium in a recording was already proportionally larger than Large on the front, so the step felt absent. | `css/editor.css` vs `CODE_FONT_SIZE_SCALES` in `js/recorder.js` |
| b | **The recorded editor window was edge-to-edge, not floating.** `drawEditorShadow()` computed `y = codeAreaY − titleH − tabH − pad = −pad` and a height ≈ full frame, so the editor fill covered the whole frame, corners were clipped off-screen, and the chosen background was almost completely hidden. Bigger text just wrapped earlier inside the same cramped frame. | `js/recorder.js` `drawEditorShadow()` |
| c | **Font size had no path to the canvas except at record-start**, and `responsive.css` fixed `font-size` values that fought the user's choice at mobile/tablet widths. | `js/app.js` handlers; `css/responsive.css` |

**Fixes applied**
- One shared scale table (`.85 / 1 / 1.25 / 1.5`) used by both the DOM (`--code-fs`: 11/13/16/20 px in `editor.css`) and the canvas (`recorder.js`).
- Recording now draws a proper **inset floating window** (28 px margin at 1080p, rounded corners, soft shadow, background visible around it) — matching the front preview.
- `Recorder.setFontSize()` added and wired to both desktop + mobile selects; works before the recorder is initialised, on an existing canvas, and mid-recording.
- Font sizes are now CSS variables (`--code-fs/--code-lh/--ln-fs`); the fixed-size overrides in `responsive.css` were removed so the setting wins at every breakpoint.
- Label now reads "Font Size `+ recording`" so it's discoverable.

### 2. "Typing sound is not available (in the recording)"

Confirmed — recordings were **always silent**, by construction:

- `app.js` forced it off: `soundEnabled: withRec ? false : sound`.
- Even if enabled, the clicks went only to `audioCtx.destination` (speakers), never into the recording.
- `Recorder` used `canvas.captureStream()` alone — a **video-only** stream.
- The sound itself was a square-wave beep (800–1400 Hz), which reads as a buzzer, not a keyboard. The context was also created lazily mid-typing (after async font waits), which some browsers leave suspended.

**Fixes applied**
- `TypingEngine` now builds a real keyboard sound: short **filtered-noise clicks** (band-pass, pitch jitter per key), deeper thock for space/Enter, dry tick for backspace, throttled to 1 per 24 ms so 200 chars/sec doesn't crackle.
- New `startRecordingAudio()` routes clicks to a `MediaStreamAudioDestinationNode`; `Recorder.setAudioTrack()` **muxes that track with the canvas video track**, preferring audio-capable mimeTypes (`vp9,opus` / `avc1…,mp4a…`) with a video-only fallback.
- `app.js`: sound is no longer forced off during recording; the audio track is attached before `startRecording()` and detached in `finishRec()`/`stopRecEarly()`/failure paths. `unlockAudio()` is called inside the Play/Record click gesture.
- Enter/newline now plays a (previously missing) Enter sound.

> ⚠️ Keep **Sound 🔊 on** before pressing Record — the clicks are baked into the video file. MP4-with-audio support depends on the browser (Chrome/Safari recent versions handle it; the app falls back to video-only if the muxer rejects audio).

---

## 🐛 Other bugs found & fixed

| Sev | Bug | Fix |
|-----|-----|-----|
| High | **Service worker served stale code forever.** Cache-first + hardcoded `CACHE_VERSION` never bumped; also `url.includes('./')` matched *every* same-origin URL. | Bumped to `v2.2.0`, pathname-based matching, network-first navigations, "bump per deploy" comment. **Remember to bump it on future asset changes.** |
| Med | **Per-keystroke DOM thrash.** `querySelectorAll('.code-line')` twice per character (×200/sec), plus minimap canvas realloc every tick. | Cached line elements + active-line tracking in `EditorUI`; minimap resizes only on size change. |
| Med | **Cursor blinked during typing** (new span created with `.blink` every tick, restarting animation). | VS Code behaviour: solid while typing, blink when idle/paused/done (`cursorBlinking` flag). |
| Med | **Share link broke on emoji.** `escape()/unescape()` + `btoa`, truncated at 2000 UTF-16 units — splitting a surrogate pair threw. | UTF-8 → base64url codec (`TextEncoder`), code-point-safe truncation, legacy-link decode fallback. |
| Med | **Toggle switches unreachable by keyboard** (`display:none` checkbox). No `:focus-visible` anywhere. | Visually-hidden-but-focusable checkboxes, focus rings on buttons/selects/sliders/toggles. |
| Med | **Zoom blocked**: `maximum-scale=1, user-scalable=no` in viewport. | Removed; added `viewport-fit=cover`. |
| Low | **Unescaped typo char** injected via `innerHTML` (fallback char can be `<`). | `HighlightParser.escapeHtml()` in `renderLineWithExtra`. |
| Low | **Toast messages injected unescaped** into `innerHTML`. | `esc()` in `toast.js`; confirm dialog also gains Esc=Cancel / Enter=Confirm. |
| Low | **Cursor was a `|` glyph** — curved in many fonts, took a full cell, mismatched the recorder's true bar. | Real 2 px CSS bar, zero-advance, above ghost text. Block cursor in recordings now knocks out the actual next character instead of stamping `█`. |
| Low | **PWA install prompt auto-fired after 30 s** without a gesture (rejected by Chrome, nags the user). | Capture-only; no auto-prompt. |
| Low | **Estimated time ignored newline pauses** (~300 ms × lines undercounted). | Estimate now includes `lines × newlineDelay`. |
| Low | **Fake PWA screenshot** (`icon-512.png` listed as a screenshot). | Removed `screenshots` from manifest (add a real screenshot later). |
| Low | Toasts covered the mobile bottom bar. | Offset above `--panel-header-h` + safe-area. |
| Low | Block/minimap/etc. minor: recorder set `ctx.font` per character. | Font cached, only set on style change. |

Not fixed, noted for later:
- **DOM block cursor** still shows `█` (the true next character isn't in the DOM during typing). The recording is correct; the front preview differs slightly.
- **README** project structure listed files that don't exist (`main.css`, `theme-engine.js`) — corrected in this change.
- `getVal()` picks desktop/mobile controls by `innerWidth ≤ 768`, which matches the CSS breakpoint — fine today, but resizing across 768 px mid-session doesn't re-sync until the drawer opens.

---

## 🎨 CSS / natural-look improvements applied

1. **Unified font-size variables** — one source of truth, breakpoint-proof (above).
2. **Ligatures disabled in the editor** (`font-feature-settings: "liga" 0`): code ligatures forming mid-typing (`=>`, `==`) changed glyph widths and made text visibly jump — VS Code leaves them off by default.
3. **Real caret bar** (zero-advance, paints above ghost suggestions) — front preview now matches the recorded caret.
4. **Window depth**: layered soft shadows + 1 px top highlight on the editor; glassy inset-shadow window dots; hover-only saturated dots like macOS.
5. **Tabs** get hover colour and a hover background on the close ×.
6. **Scrollbar**: thin (8 px), transparent track, theme thumb — no more chunky gutter.
7. **Active-line only** highlighting (removed mouse-hover tint, which changed the apparent current line while presenting).
8. **Studio glow** behind the front editor (subtle radial gradient) so the preview feels staged on a flat page less.
9. **Toggle switches**: knob animates via `transform` with a slight overshoot spring instead of layout-animating `left`.
10. **`transition: all` removed** (8 places) → explicit properties only; avoids animating layout surprises.
11. **`::selection`** tinted from the theme cursor colour inside the editor.
12. **Safe-area insets** for the mobile header/drawer on notched phones.
13. **`prefers-reduced-motion`** support (kills pulse/blink/loops).
14. Tabular numerals for line numbers (no width jitter as they count).

---

## 🚀 Recommended next improvements (not done here)

1. **Test in a real browser** — especially: MP4+audio muxing on Safari, iOS `captureStream` behaviour, and the new inset window at 4K.
2. **Pixel-ratio cap for 4K on mobile** — 4K + portrait is a lot of per-frame canvas work; consider warning already exists, keep it.
3. **Virtualised editor DOM** for very large files (currently one DOM line per code line — fine to ~2–3k lines).
4. **Build step / cache-busting** — hashed filenames would retire the manual `CACHE_VERSION` bump ritual entirely.
5. **Real PWA screenshots** (512×288+ wide/narrow) if install conversions matter.
6. **Recorder**: batch contiguous same-style characters into single `fillText` runs (currently per-char — fine at 30 fps, but it's the hottest loop).
7. **Accessibility audit pass**: drawer `role="dialog"` + focus trap, `aria-expanded` on the settings button, live-region for progress.

---

## ✔ Verification performed

- `node --check` on all JS + SW; `manifest.json` parses.
- Share codec: round-trip tests incl. emoji, 5,400-char input, markup — plus legacy-format decode. ✅
- Typing-engine audio: stubbed `AudioContext` — stream created, master gain connected to recording destination, disconnected on stop, playback without errors. ✅
- Recorder (stubbed canvas): font sizes render at 20/24/30/36 px for small/medium/large/xlarge (`setFontSize` included), background fills full frame, window inset `translate(28,28)` + rounded clip, audio track muxed with `vp9,opus`. ✅

---

## Round 2 (follow-up): more sizes/ratios + VS Code clone

- **6 font sizes** — added `xsmall` (10px, ×0.77) and `xxlarge` (24px, ×1.85)
  to the DOM variables, the canvas scale table, both selects, and
  `EditorUI`'s class list. XX-Large is for short lines/hooks on reels:
  long lines wrap heavily at that size (by design — same in preview
  and recording, so what you see is what you get).
- **11 aspect ratios** — added `21:9` ultrawide, `16:10` laptop, `3:2`
  classic, `2:3` photo, `19.5:9` phone to `AspectPresets` + both selects.
- **720p quality** — added to `QualityPresets` (scale 2/3, 2.5 Mbps):
  best for quick drafts and WhatsApp/Telegram-sized shares.
- **VS Code chrome in preview AND recording** (parity preserved):
  - **Activity bar** (48px rail): DOM uses inline SVG (Explorer, Search,
    Source Control, Run & Debug, Extensions, Accounts, Manage); the
    canvas draws the same icons as strokes (`_activityIcon`). Hidden
    on ≤768px front preview only (recordings always show it).
  - **Breadcrumb row** (`file › symbol`): symbol detected from
    `function/class/def/fn/func/interface/enum/type NAME` and
    `const/let/var NAME =` lines — DOM via `onLineComplete`,
    canvas via cached `_refreshSymbol()` in `updateState`.
  - **Remote-window indicator** (`><` accent block) at the far left of
    the status bar, both renderers.
  - Active tab now shows its close × (VS Code behaviour).
- Deliberately **not** added: a full Explorer sidebar (would eat code
  width in vertical video; activity-bar-only is a real VS Code layout
  with the sidebar hidden), and the blue status bar (clashes with
  several themes — e.g. lime Monokai accent). Indent guides remain a
  future item (needs per-line DOM spans to match the canvas).
