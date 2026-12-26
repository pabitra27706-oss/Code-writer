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

## Round 3 (follow-up): typing speed made accurate

Measured original engine: 39 cps ran at ~32 (−17%) while 40 cps ran at
~40.5 (humanize "thinking pause" cliff below 40 cps), and 200 cps with a
300 ms newline pause ran at ~98 (−51%) — the old scheduler waited
`delay` then revealed 1 char, so every timer/DOM cost compounded, and
the newline pause was silently capped at high speeds. Fixed with a
deadline-based scheduler (`nextCharAt` anchor, batched catch-up,
mean-preserving humanize, exact newline pauses). Verified within ±1%
at 5–200 cps including a simulated 6 ms/render DOM cost. The "~Xs"
estimate now also includes typo-correction time.

---

## Round 4: complete audit + competitive research (2026-12-26)

Full re-read of every source file, automated test passes (real
highlight.js from npm, stubbed canvas/audio harnesses), and a market
scan. Scorecard:

| Area | Grade | Notes |
|---|---|---|
| Correctness | B+ → A− | Emoji/tab/settings bugs found & fixed this round (below) |
| Performance | A− | ~70 KB gzip first load (self-hosted); deadline typing; minimap now line-change-guarded |
| Mobile UX | B+ | Drawer, safe areas OK; swipe-close no longer fights scrolling |
| Accessibility | B | Toasts now announced (`aria-live`); dialog focus added; focus-visible rings from round 1 |
| PWA | B+ | Proper maskable 512 icon now; screenshots still missing (rich-install only) |
| Code health | C+ | Works, but desktop/mobile control wiring is ~480 lines of duplicated sync code (top refactor candidate); no tests/CI in repo |
| Features vs market | B | Video+sound+free is a strong niche; PNG stills now added; GIF/focus modes missing |

### Bugs found & fixed this round

1. **P0 — code was never persisted.** `saveSettings()` didn't include
   the code and `loadSettings()` never restored it: reload = empty
   editor. Now saved (with a quota fallback that drops the code but
   keeps settings) and restored; import/clear also save immediately.
2. **P1 — shared links were clobbered by saved settings.**
   `loadSettings()` applied `?c=…` params *before* localStorage, so the
   recipient's own language/speed/theme/code overwrote the link's.
   Order reversed (storage → link), params validated/clamped.
3. **P1 — emoji split into lone surrogates.** The parser iterated
   UTF-16 units: `charCount` counted 37 units for 34 code points, and
   mid-typing frames emitted `�`. Now code-point iteration
   (verified: no partial build ever contains a lone surrogate).
4. **P1 — three different tab widths.** Textarea `tab-size: 4`,
   preview raw tab = browser 8-col stop, recording = 1 blank cell.
   Tabs now expand to 4 spaces in the parser — one canonical shape
   everywhere (matches VS Code at tabSize 4).
5. **P2 — Space double-toggle.** After clicking Play, the button kept
   focus; Space fired both the shortcut handler and the native button
   activation. Space on a focused `BUTTON` is now left native.
6. **P2 — Esc didn't close the download overlay** (it reset the
   animation instead), and Esc on a confirm dialog also reset.
   Overlay closes first; toast confirm stops propagation, traps
   focus on Cancel, and has `role="alertdialog"`.
7. **P2 — minimap redrawn fully every tick** (all lines, 200×/s).
   Now skipped unless the current line or size changed.
8. **P2 — canvas font scales for Large/X-Large were 1.25/1.50** vs
   DOM ratios 1.23/1.54 (16px/13px, 20px/13px). Aligned; parity test
   now ±1%.
9. **P2 — keyboard speed changes didn't persist** or refresh the
   estimate. Fixed. **Download filenames** now strip `\ / : * ? " < > |`
   (a file named `a/b.js` previously produced an illegal name).
10. **Polish** — social unfurl (Open Graph/Twitter) meta added;
    highlight.js moved out of `<head>` (was blocking first paint);
    proper maskable 512 icon (`icon-maskable-512.png`, generated);
    SW console logs removed, cache bumped to `codetype-v2.3.3`;
    stale comments corrected.

### New feature shipped this round: PNG frame export

All comparable tools lead with still-image export — Carbon/ray.so/
CodeSnap are PNG/SVG machines [1](https://www.screensnap.pro/blog/best-code-to-image-tools),
and video tools add GIF/MP4 [1](https://www.screensnap.pro/blog/best-code-to-image-tools).
CodeType now has **🖼️ PNG Frame** in the download overlay
(`Recorder.capturePNG()`): saves the finished frame at full recording
resolution — instantly usable as a video thumbnail, README hero, or
social post, no screen-capture middleman.

### What the market does that we don't (research)

- **Video competitors** Snappify and HackReels animate typing *and*
  diffs between steps; Snappify adds multi-window slides, annotations,
  embeds, and (paid) 60 fps [4](https://snappify.com/docs/slides/animations/code-editor)
  [5](https://www.navgood.com/en/tool-details/snappify-10c36). Free tiers
  watermark exports [1](https://www.screensnap.pro/blog/best-code-to-image-tools).
  Screenshot Studio exports GIF/WebM/MP4 free [2](https://www.screenshot-studio.com/guides/best-code-to-image-tools).
  → Our edge: free, no account, no watermark, typing *sound*, accurate
  speed. GIF export and a "focus current line / dim the rest" mode are
  the two highest-value gaps.
- **Stills table stakes** we now mostly meet: themes/languages
  (Carbon: 29 themes, 77 languages [1](https://www.screensnap.pro/blog/best-code-to-image-tools)),
  custom theme creator, copy-image-to-clipboard, transparent
  backgrounds (Screenshot Studio/CodeSnap [2](https://www.screenshot-studio.com/guides/best-code-to-image-tools)
  [3](https://codeshotapp.com/posts/carbon-now-sh-alternatives-2026/)),
  window-chrome styles (none/color/gray/outline [1](https://www.screensnap.pro/blog/best-code-to-image-tools)),
  line-number toggle, shareable URL state (already had
  [2](https://www.screenshot-studio.com/guides/best-code-to-image-tools)),
  padding control.
- **Differentiation ideas from rivals**: Chalk.ist's diff mode [3](https://codeshotapp.com/posts/carbon-now-sh-alternatives-2026/),
  CodeImage's snippet library, ray.so's deliberate minimalism [3](https://codeshotapp.com/posts/carbon-now-sh-alternatives-2026/).

### Recommended roadmap (impact ÷ effort)

**Next (small, high value)**
1. **GIF export** — sample the canvas at ~12–15 fps through a small
   encoder; the #1 share format for GitHub/X that we lack. (M effort)
2. **Focus mode**: dim all but the current ±2 lines (Snappify's
   signature look) — a translucent overlay pass in `drawCode`. (S)
3. **Countdown (3-2-1)** before recording starts; **60 fps** option
   on desktop. (S each)
4. **Sample-code presets** per language (one click from empty state)
   + a **shortcuts help popover (`?`)** — our shortcuts are currently
   undiscoverable. (S)
5. **Line-numbers toggle** and **window-dots toggle** in the recorder
   (both trivial draw-time flags). (S)

**Later (bigger bets)**
6. Custom font choice (2–3 mono families), transparent-background
   WebM, copy-PNG-to-clipboard, PWA screenshots for richer installs.
7. Multi-step animations (type → pause → edit/diff) — the Snappify
   model; turns the tool from "typewriter" into "storyteller". (L)
8. Engineering: commit the node test harness (parser/emoji/tabs,
   theme parity, id cross-check, speed accuracy) + CI; collapse the
   duplicated desktop/mobile bindings into one data-driven table
   (~480 → ~150 lines); generate `themes.css` from `themes.js` (or
   vice versa) to kill the duplication risk — currently in sync,
   verified by test, but only by discipline.

### Known limitations (accepted, documented)

- Recording while the tab is backgrounded: `requestAnimationFrame`
  pauses, so frames freeze (browser platform limit; audio continues).
- Wide emoji in the *recording* render as fallback-font glyphs wider
  than one cell and may touch the next character (DOM preview is fine).
- DOM preview wraps by width; the recording wraps by character grid —
  identical for monospace text, approximate only for exotic glyphs.
- "Fullscreen" is a CSS mode, not the Fullscreen API (by design: the
  recording canvas is what matters, and true fullscreen would hide
  the Record button behind permission prompts on some browsers).

### Verification this round

- 16/16 audit tests pass (emoji code points, tab expansion, CRLF,
  entities, empty/null, 5000-char line, theme parity, 124-element id
  cross-check, font parity ±1%, manifest/maskable).
- Recorder stub suite still passes (9:16→19.5:9, scales, chrome).
- Speed spot-check 200 cps + 300 ms newline: 0.8% off expected.
- All JS incl. service worker: `node --check` clean; manifest valid JSON.
- Payload: ~70 KB gzip self-hosted JS/CSS/HTML (+ CDN fonts/hljs, SW-cached).

## Round 5: "speed not working when recording" — investigated & fixed

Reproduced with a full-app jsdom simulation (real app scripts, stubbed
canvas/MediaRecorder) measuring engine `totalRevealed` over time:

- With newline pause = 0, preview and recording both hit the slider
  speed (±1%) at 60/200 cps, and mid-recording speed changes track
  instantly — the wiring was never broken.
- With the default 300 ms newline pause, effective speed drops
  ~17% at 60 cps (far more at 200 cps with short lines): the pause is
  *on top of* the cps rate by design and is included in the "~Xs"
  estimate. This alone explains much of the perception.

Plus three real defects that made recorded typing specifically
lurchy in a real browser (CPU contention from the render loop +
encoder doesn't exist in simulation, but the causes were in code):

1. **`_scheduleNext` was still the pre-round-3 version** — it waited a
   full fresh `_calculateDelay()` and drew the delay twice per char
   (the round-3 splice replaced `_revealNext` but missed the
   scheduler). Idle-timer tests hid it; under recording load every
   wake stacked a full interval of lateness. Now wakes *at* the
   char's deadline; exactly one delay draw per char.
2. **The hidden DOM editor was rendered every tick while recording**
   (`buildPartialLine` + `innerHTML` + layout reads on a
   `display:none` subtree). Skipped now — the canvas is the recorded
   surface; completed lines still render via `onLineComplete`, and
   the in-progress line is flushed when returning to the editor.
3. **Backgrounds repainted from scratch every frame** (full-frame
   gradients, thousands of dots). Static backgrounds are now painted
   once to an offscreen canvas and blitted; only the animated mesh
   stays live.

Verified after fix: full-app simulation preview/record within ±1.2%
at 40–200 cps incl. mid-recording changes; node spot-check
200 cps + 300 ms pause within 0.3%; recorder stub suite and the
16-test audit suite pass. SW cache bumped to `codetype-v2.3.4`.
