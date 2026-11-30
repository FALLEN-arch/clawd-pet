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

## Pass 3 — Animation

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-020 | Wind-downs: `state.poseEnergy` eases arm/leg mode animation to the idle pose over the last 0.6 s of a dance, keeps him savouring for 0.6 s after the last bite, and gives the trip a controlled 0.9 s stand-up instead of a damped snap | `src/state.js`, `src/clawd.js`, `src/behavior.js` | VERIFY |
| P-021 | Hat trails the roll: its rotation now includes `-swayRate * 0.045` (clamped), so swinging him, dancing or shaking leaves the hat a beat behind | `src/clawd.js`, `src/state.js` (`swayRate`, `lastSway`) | VERIFY |
| P-022 | Petting turns his body toward the finger (`petYaw`, ±0.2 rad) on top of the side lean, drifting back over ~0.3 s once the stroke stops | `src/behavior.js` (`pet`), `src/clawd.js` | VERIFY |
| P-023 | Blink saccades: 55% of blinks now dart the eyes to a new idle gaze target | `src/clawd.js` | VERIFY |

## Pass 4 — Finish the list

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-010 | Touch thresholds collected in one block at the top of `input.js` (tap 8 px/450 ms, floor tap 350 ms, hold 280 ms, lift cancel 12 px, wiggle 9 px/750 ms/5 hits, flick 150 ms) | `src/input.js` | DONE |
| P-011 | ~~Contact shadow blob~~ **Reverted in v1.4.1** — the sun already casts a real `PCFSoftShadowMap` shadow onto the rug, so the blob doubled it. Carried height still reads from the offset of the real shadow | `src/clawd.js` | REMOVED |
| P-012 | Multi-touch: while a finger owns him (grab or floor press), later pointers are ignored instead of stealing the grab | `src/input.js` | VERIFY |
| P-013 | The hat is hittable too (`hatSocket` raycast, reported as `head`), so stroking, booping and long-pressing to pick him up work on the hat | `src/clawd.js`, `src/behavior.js` (`partAt`) | VERIFY |
| P-030 | Umbrella patter: a band-passed noise layer on top of the rain bed, wobbling on `state.time`, only while `state.umbrellaOpen` (set by `setHandWeather`) | `src/audio.js`, `src/clawd.js`, `src/state.js` | VERIFY |
| P-031 | Wearables make noise: the mug tilts for a sip and slurps every 10–20 s, the balloon boings and wobbles every 7–13 s | `src/outfits.js`, `src/audio.js` (`sfx.sip`, `sfx.boing`) | VERIFY |
| P-032 | Purr ducks up to 45 % under rain (`state.gloom`) | `src/audio.js` | VERIFY |
| P-033 | Footstep variation was already there (`sfx.step` randomises pitch 190–230 Hz) — no change needed | `src/audio.js` | DONE |
| P-041 | Safe areas: HUD and photo top bar now inset with `env(safe-area-inset-top/left/right)` (bottom was already handled); `viewport-fit=cover` was already set | `src/style.css` | VERIFY |
| P-043 | Save versioning: `save.version`, a v1→v2 migration hook, and writeSave persists it | `src/state.js` | DONE |
| P-050 | Per-frame allocation audit: the pose object and the facing/gaze temporaries are reused instead of allocated each frame; particle sprites already pool nothing but spawn only on events | `src/behavior.js` | DONE |
| P-051 | Pixel ratio was already clamped to 2 on the renderer and the glow texture | `src/world.js` | DONE |
| P-052 | `npm test` now passes `--test-timeout=240000` so a SwiftShader-slow test fails alone instead of hanging the suite | `package.json` | DONE |

## Backlog

Empty — the next pass starts from device reports.
