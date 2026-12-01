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

## Pass 5 — Performance (no visual rewrite)

Device reports of lag. The art is unchanged: every item below removes work the
GPU or the DOM was doing per frame.

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-060 | Quality is a manual three-step choice: High (capped DPR, up to 2×), Smooth (1.5×; the save value is still `balanced`) and Potato (1× DPR + 512² shadow map for old phones). The button cycles High → Smooth → Potato. **The first version scaled itself automatically; it was removed in v1.4.3** — resizing the drawing buffer flashed the sky-blue page behind the canvas and the picture visibly softened mid-play | `src/world.js`, `src/ui.js`, `src/index.html` | VERIFY |
| P-061 | Frame pacing: panels faster than ~105 Hz are paced to ~60 fps (144 Hz to ~72) instead of rendering every vsync | `src/perf.js` | VERIFY |
| P-062 | Shadow map 2048 → 1024 and `PCFShadowMap` instead of `PCFSoftShadowMap`; same 18-unit footprint, a quarter of the shadow fill | `src/world.js` | VERIFY |
| P-063 | No MSAA on coarse pointers (DPR ≥ 1.5 already oversamples), `stencil: false`, `powerPreference: 'high-performance'` | `src/world.js` | VERIFY |
| P-064 | HUD no longer forces layout every frame: card rect cached, mood bar written only on change, bubble positioned only while visible | `src/ui.js` | VERIFY |
| P-065 | Backdrop blur removed from cards on phones (a live blur over WebGL re-composites every frame); cream becomes 93 % opaque | `src/style.css` | VERIFY |
| P-066 | Projection matrix rebuilt only when camera zoom actually changes | `src/ui.js` | VERIFY |
| P-067 | Settings gets a 📊 Performance toggle showing fps, frame ms, pixel ratio and draw calls — for reporting lag with numbers | `src/index.html`, `src/ui.js`, `src/perf.js`, `src/style.css` | VERIFY |
| P-068 | Weather section de-cluttered: Auto/Manual sits in the same row as the Clear/Rain/Snow chips instead of on its own line above them | `src/index.html`, `src/style.css` | VERIFY |
| P-072 | Settings rebuilt for normal readers: each topic is its own sticker-card group (TIME OF DAY, WEATHER, SOUND & FEEL, GRAPHICS, HELP, ABOUT) with a plain-language label plus one-line explanation and a value button on the right. PERFORMANCE → GRAPHICS, Balanced → Smooth, DEBUG LOG → HELP / Activity log (Start/Stop), SHAKE TO WAKE folded in as a row, SOUND/HAPTICS merged. Buttons now read On/Off instead of emoji+state | `src/index.html`, `src/style.css`, `src/ui.js` | VERIFY |

## Pass 6 — Diagnostics

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-070 | Settings → DEBUG LOG: console output, uncaught errors and rejections, WebGL context loss, mode/weather/pointer events and a 5 s state+fps snapshot are queued in JS and written by the native shell to `Download/ClawdLogs/clawd-<yyyyMMdd-HHmmss>.log` (MediaStore, so no permission; falls back to the app's external files dir). App lifecycle lines and the WebView console are mirrored natively. The section hides itself in a plain browser, where there is no shell to write the file. Backgrounding the app flushes the queue. | `src/debuglog.js`, `src/ui.js`, `src/main.js`, `src/index.html`, `src/state.js`, `MainActivity.kt` | VERIFY |

## Pass 7 — Wardrobe

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-073 | Darth Vader mask in FACE & EXTRAS: black helmet band and low dome with cheek flares, gloss faceplate that hides his real eyes, inward-tilted maroon lenses, silver nose ridge, three-bar triangular breathing grille and angled cheek tusks. Line: "i find your lack of treats disturbing." **v1.4.7** raises the band top to 1.55 (above the body's 1.5) and stops the faceplate at 1.46, because the first version put black and orange top faces on the same plane and they z-fought into flickering patches; the dome became a full sphere so its open underside can't be seen | `src/outfits.js` | VERIFY |
| P-074 | Wardrobe matches Settings: HATS, FACE & EXTRAS and HANDS are each a sticker-card group, and "Surprise me" is a labelled row (Random outfit / 🎲 Roll) instead of a bare full-width button | `src/index.html`, `src/style.css` | VERIFY |

## Pass 8 — Bond, battery and the home screen

| ID | Item | Where | Status |
| --- | --- | --- | --- |
| P-075 | Native home-screen widget: cream sticker card with his current mood, lvl badge, happiness bar and days together. The game pushes mood/happiness/level/days through `ClawdAndroid.updateWidget` only when the mood changes (plus a 30 s heartbeat); the provider stores them in SharedPreferences and renders a RemoteViews layout. Tapping opens the app. Reboots and launcher restarts redraw from the saved prefs. | `ClawdWidget.kt`, `MainActivity.kt`, `res/layout/widget_clawd.xml`, `res/xml/widget_info.xml`, `res/drawable/widget_bg.xml`, `res/drawable/widget_badge.xml`, `AndroidManifest.xml`, `src/ui.js` | VERIFY |
| P-076 | True bond: save v3 records `met` (first hello), Settings gets a BOND card with a level title, progress bar, "bond to next" count and days together. Levels now have names (new friend → buddy → friend → close friend → best friend → family), level-ups announce the title, and higher levels unlock warmer pet lines, spontaneous idle lines ("don't go yet", "you're my favorite") and a stronger 12 h welcome-back line. Old saves migrate `met` from `lastSeen`; nothing already owned is locked. | `src/state.js`, `src/behavior.js`, `src/index.html`, `src/style.css`, `src/ui.js` | VERIFY |
| P-077 | ~~Idle battery pacing~~ **Removed in v1.8.0** — the 30 fps idle floor read as a stuttering game on device, so every display frame now simulates and draws; the FPS counter always reports the phone's real rate. Frame pacing (the 105 Hz cap included) is gone from `perf.js` entirely. | `src/perf.js`, `src/main.js` | REMOVED |
| P-078 | Beach ball on the rug: grab it (an invisible 0.5-radius target makes it easy to catch), it floats up to chest height, follows the finger, and releases as a throw; a quick tap nudges it instead. Clawd chases for 15 s, batting it away when he reaches it, saying "got it!", and gaining a little bond each time; every bat extends the rally by 6 s. The ball has gravity, bounce, rolling rotation, and a soft radial wall that keeps it inside his walkable part of the rug, and bounces off Clawd himself with a "hey!" when thrown at him. Touching him or the rug ends the chase, so petting and calling still win. Mood: "playing ball ⚽". **v1.8.0** widens the play wall from 1.9 to 3.0 — at 1.9 the ball spawned already against an invisible wall at his feet and every throw bounced straight back — and moves the spawn to 2.5 units away. 3.0 is the limit of his reach: he walks to 2.2 and can stretch another 0.85, so a resting ball is never stranded. | `src/toy.js`, `src/input.js`, `src/main.js`, `src/state.js`, `src/ui.js`, `src/index.html` | VERIFY |
| P-079 | Quality is a chip row (High / Smooth / Potato) instead of a cycling button, so all three levels and their names are visible at once; re-picking the current level does nothing. | `src/index.html`, `src/ui.js` | VERIFY |
| P-080 | Petting feels more physical: a soft 6 ms haptic tick every ~0.34 s while the finger moves (purring against your hand), and deep calm petting (purr > 0.78) melts him into heart eyes instead of a plain smile. | `src/behavior.js`, `src/clawd.js`, `src/state.js` | VERIFY |
| P-081 | In-app update prompt: the shell build asks GitHub for the latest release at most once every 24 h (2.5 s after launch or on returning to the app), silently skipping offline or rate-limited checks. If the tag is newer than the build it shows a pill under the HUD card with the new version; tapping it opens the APK download in the browser through a native `openUrl` bridge (a WebView `target=_blank` is not reliable), and ✕ skips that version until the next release. Only GitHub-owned links from the API are ever opened. The version is baked in at build time from `CLAWD_VERSION` (CI passes the tag) or the nearest git tag. Settings → ABOUT shows the version and the once-a-day note; the manifest gains INTERNET next to VIBRATE; versionCode/versionName go to 7 / 1.7.0. | `src/update.js`, `src/main.js`, `src/index.html`, `src/style.css`, `build.mjs`, `MainActivity.kt`, `AndroidManifest.xml`, `android-apk.yml`, `android/app/build.gradle.kts` | VERIFY |
| P-082 | Vader fits without poking through: the band's lower edge and the cheek flares start at 1.0 instead of 0.93 / 0.74, because his waving, dancing and tripping arms sweep up to ~0.95 and used to cut through the black skirt (a flicker of orange inside the mask, only visible mid-animation). The flares moved out to ±1.19 and reach back to the faceplate, and the faceplate widened from 2.15 to 2.32 so the body's rounded front corners no longer leave orange strips beside the mask. | `src/outfits.js` | VERIFY |
| P-083 | Settings → ABOUT gets **Check for updates**: an explicit check ignores the 24 h wait and a previous ✕ skip, then reports "You're on the latest version" or turns the button into **Get it**, which opens the APK download. Failures say so instead of staying silent. The row hides itself in the browser build, where there is no APK to install. | `src/update.js`, `src/index.html`, `src/style.css` | VERIFY |

## Backlog

Empty — the next pass starts from device reports.
