# Polish ledger

Numbered so a fix and a device report can refer to the same thing. Status is
`TODO` → `DONE` (shipped) or `VERIFY` (in a build, waiting on a feel check).

## Pass 1 — Touch feel

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-001 | Haptics on boop, pet reward, pick-up, landing and shake, with a Settings toggle (`save.haptics`); Android VIBRATE permission | `src/haptics.js`, `src/behavior.js`, `src/ui.js`, `src/index.html`, `AndroidManifest.xml` | VERIFY |
| P-002 | Flick-to-throw: release momentum carries him with air drag, clamped so a hard flick can't launch him off the rug; a held-still release is a straight drop | `src/input.js`, `src/behavior.js` | VERIFY |
| P-003 | The camera creeps after him while carried (rate 1.2 vs 2) instead of freezing, so he can't sit hidden behind the HUD | `src/main.js` | VERIFY |
| P-004 | He leans into the side being stroked | `src/behavior.js` (`pet`), `src/clawd.js` (`updatePose`) | VERIFY |

## Pass 2 — Device feel

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-040 | Back gesture closes a sheet/photo before leaving: the shell now dispatches a **bubbling** Escape (it didn't reach the window listener, so back used to exit the app with a sheet open) and uses `OnBackInvokedDispatcher` on API 33+ instead of the deprecated override | `MainActivity.kt`, `AndroidManifest.xml` (`enableOnBackInvokedCallback`) | VERIFY |
| P-042 | Coming back from the background: any half-finished lift is released and controls re-enabled (`cancelGrab`), and after a while away he says hello again — "you came back" at 10 min, "I missed you" at 12 h with bond 3+ | `src/main.js`, `src/input.js` (`cancelGrab`), `src/behavior.js` (`welcomeBack`) | VERIFY |

## Backlog

### Touch / input

| ID | Item | Where |
| --- | --- | --- |
| P-010 | Centralize input thresholds (tap 8px/450ms, hold 280ms, wiggle reversals) in one constants block | `src/input.js` |
| P-011 | Carry: optional blob/contact shadow that thins with height, so he reads as lifted rather than pasted on | `src/clawd.js` |
| P-012 | Multi-touch: a second finger during a carry should not steal the grab | `src/input.js` |
| P-013 | Long-press on the hat should also pick him up (hat isn't in `hitMeshes`) | `src/clawd.js`, `src/input.js` |

### Animation

| ID | Item | Where |
| --- | --- | --- |
| P-020 | Dance, eat and trip end abruptly — add a short wind-down pose | `src/behavior.js` |
| P-021 | Hat should lag/jiggle when a carried Clawd is swung | `src/clawd.js` |
| P-022 | Petting: add a small head/torso nudge toward the finger, not just lean | `src/clawd.js` |
| P-023 | Blink + gaze saccades (tiny random eye darts between blinks) | `src/clawd.js` |

### Audio

| ID | Item | Where |
| --- | --- | --- |
| P-030 | Rain patter on the umbrella while it's open | `src/audio.js`, `src/weather.js` |
| P-031 | Mug sip and balloon boing ambience/one-shots | `src/audio.js`, `src/outfits.js` |
| P-032 | Purr ducking under rain and night ambience | `src/audio.js` |
| P-033 | Footstep variation (avoid the same tick every stride) | `src/audio.js` |

### Device / UI

| ID | Item | Where |
| --- | --- | --- |
| P-041 | Notch/safe-area verification (`viewport-fit=cover` is set) | `src/style.css` |
| P-043 | Save schema version field so future updates can migrate instead of corrupting | `src/state.js` |

### Performance / correctness

| ID | Item | Where |
| --- | --- | --- |
| P-050 | Per-frame allocation audit in `tick` (Vector3/array churn), pool particles | `src/main.js`, `src/particles.js` |
| P-051 | Clamp `renderer.setPixelRatio` on high-DPI phones | `src/world.js` |
| P-052 | Test suite: per-test timeout and fewer rendered frames; it can't finish under SwiftShader today | `test/game.test.mjs` |
