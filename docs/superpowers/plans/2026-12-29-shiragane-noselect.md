# 白銀: no text selection or callout while playing

Bug (2026-12-29, user on iPhone Safari): text selection happens during a run. The user asked for `user-select: none` and `-webkit-touch-callout: none`.

## Root cause

Checked in the harness at a Safari-sized viewport (393×660) on 4a47064:

| Fact | Evidence |
|---|---|
| During a run the page has no DOM text: `body`, `#app`, the Phaser canvas and the three.js canvas | `document.body.innerText` is empty; element list from the harness probe |
| None of them opts out of selection: `user-select` is `auto` on all four, and nothing sets `-webkit-touch-callout` or `-webkit-tap-highlight-color` | `getComputedStyle` in the probe; `grep` finds no such rule in `src`, `tools` or `index.html` |
| Steering is "hold the left or right half" (D4), so every turn is a long press | Plan D4 |
| Phaser calls `preventDefault` on touchstart only when the target is its own canvas | `node_modules/phaser/src/input/touch/TouchManager.js:270` |
| At 393×660 the game is 304 px wide, so x 0–45 and 349–393 are `#app`, where a held thumb gets no `preventDefault` | `elementFromPoint(10, 330)` is `DIV#app` |
| iOS also shows the magnifier on double-tap-and-hold over a canvas, even with touch listeners; `-webkit-user-select: none` is what suppresses the long-press loupe | WebKit bugs 231161 and 240011 |

So iOS's long-press and double-tap-and-hold gestures act on a page that never opted out of selection, and the side bars get no help from Phaser at all.

`trackTouches` (`src/scenes/snowTouches.ts`) is passive on purpose: it only reads touch positions, and Phaser's non-passive listener on the canvas already prevents the default there. Adding a non-passive `preventDefault` on `#app` would also cancel taps on DOM overlays such as the crash notice button, so the fix stays in CSS.

## Fix

| Part | Where | Behaviour |
|---|---|---|
| `blockTouchSelection(root)` | `src/ui/touchSelection.ts` | Sets `-webkit-user-select: none`, `user-select: none`, `-webkit-touch-callout: none` and `-webkit-tap-highlight-color: transparent` as inline styles on `root`, and returns a function that puts back the previous values |
| Wiring | `src/scenes/SnowScene.ts` | Calls it on the game canvas's parent (`#app`) in `create` and releases it on `SHUTDOWN`. Only 白銀 is affected; other games, and their text inputs, keep today's behaviour |

Inline styles rather than a rule in `index.html`, for two reasons: they scope the change to 白銀, and the harness (which serves its own page) exercises the same code path as the app.

## Tests

| Test | Kind | Fails before the fix because |
|---|---|---|
| `src/__tests__/touchSelection.test.ts`: sets the four properties; restores earlier values and removes ones that were unset | vitest, fake style | the module doesn't exist |
| `pnpm check:snow-select` (`tools/harness/snowSelect.ts`): during `snow-run` at 393×660, `#app` computes `user-select: none` and has the transparent tap highlight; after leaving 白銀 for the menu, both are back to `auto` and unset | Chrome through the harness | `user-select` is `auto` and the highlight is unset |

Why earlier tests missed it: no test looked at page-level CSS or touch gestures. Vitest runs in node without a DOM, and the harness shots only compare pixels. Chrome's emulated long press doesn't reproduce iOS's selection gesture (it leaves the selection empty even before the fix), so the browser check asserts the computed styles. Chrome also drops `-webkit-touch-callout`, which only WebKit supports, so that property is covered by the unit test alone. The real gesture can only be confirmed on an iPhone.
