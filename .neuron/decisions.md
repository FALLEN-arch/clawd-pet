# Category: decisions

---
id: d29367d4-b87f-4856-af99-fa8d2fb9ab8a
createdAt: 2026-11-30T16:35:29.000Z
importance: 4
tags: []
taskId: android-fork
---
Architecture decision: the Android app stays a Kotlin shell + WebView around the single-file web build. A full native rewrite (Kotlin + Filament/Compose, ~3,300 lines of Three.js game logic) was evaluated and rejected: estimated 5-8 weeks of work, permanent fork of the game logic away from upstream (every upstream change re-ported by hand), unattainable pixel parity, and no performance need (one character + particles runs at 60fps in WebView). Revisit only if a WebView-impossible feature is wanted, e.g. a live wallpaper or home-screen widget of Clawd.

---
id: 05b44861-d05a-40fd-bab1-536113cb9bbf
createdAt: 2026-11-30T16:36:32.000Z
importance: 4
tags: []
taskId: android-fork
---
Fork rebrand: renamed the Android package from io.github.ravindu644.clawd to io.github.fallenarch.clawd (namespace, applicationId, MainActivity package path) so the fork APK is a distinct installable app rather than an update-in-place over upstream. Committed android/debug.keystore on purpose (plain debug key, password android) so CI-built APKs share a signature with local builds and can upgrade each other; the release buildType also signs with it until a real key is provided. CI: every push to main builds the APK as an artifact, every v* tag attaches it to a GitHub release. Pages enabled on the fork with: gh api repos/FALLEN-arch/clawd-pet/pages -X POST -f build_type=workflow — new forks have Pages off by default.

---
id: 74bc13a8-b737-4d3e-afc9-e364954a8115
createdAt: 2026-11-30T20:36:41.000Z
importance: 4
tags: []
taskId: null
---
Weather system architecture: a standalone src/weather.js owns particles (rain/snow as Points with per-drop state arrays), splash rings, drifting cloud sprites and the auto-weather scheduler (rolls clear/rain/snow every 100–260s when save.autoWeather). Weather never mutates world.js lights directly — it only writes state.gloom/state.flake (0..1 damped values), and updateDayCycle in world.js lerps sky stops, sun/moon/star opacity and light intensities toward overcast gray based on those. The umbrella hand item opens/closes via setHandWeather() in clawd.js (userData.open/close hooks), called from setWeather() so a freshly worn umbrella matches current weather. Rain ambience is a looping low-passed noise voice in audio.js (updateRain) whose gain tracks state.gloom, mirroring the purr's long-lived-voice pattern. UI mirrors the time-of-day pattern: Auto/Manual button + chips in the settings sheet, persisted as save.weather/save.autoWeather. Testing gotcha: headless SwiftShader runs <1fps, and main.js caps dt at 0.05s, so state.gloom takes ~60s real-time to visibly settle in headless — verify via __clawd.state.gloom, don't trust a 6s wait.

---
id: 352b1f4d-8153-42db-9e29-efb51d97f46b
createdAt: 2026-11-30T21:10:11.000Z
importance: 4
tags: []
taskId: null
---
Touch/desktop pick-up-and-carry: pointerdown on Clawd still starts petting, but a 280ms hold with <12px of movement (setTimeout in input.js, cancelled/cleared on release) calls carryClawd() in behavior.js, which wakes him, cancels quests and sets state.carried. Carry is modeled as state.carry (height above his feet, damped to 1.15 while held) added into root.position.y in clawd.js updatePose; on release dropClawd() sets state.carryVel=-0.4 and updateCarry() runs simple gravity (16/s²) with squash+joltHat+thud+line on impact. Dragging while lifted raycasts the finger onto a fixed horizontal Plane at y=1.9 (the grip plane, NOT the moving plane) to convert screen motion into world XZ deltas; clampToWalkArea (now exported from behavior.js) keeps him in the walk circle. While lifted, arms go out / legs dangle (state.carry > 0.05 checks in updateArms/updateLegs), sway tilts from drag velocity (state.carrySway), expression forced happy, mood shows 'up in the air'. followClawd in main.js early-returns while state.grab so the camera stays put and the drag reads as him moving, not the world. Carrying is refused in photo mode and during spin/dizzy/cookie. Regression test in test/game.test.mjs: 'holding still on him picks him up, dragging carries him and releasing drops him' (uses the frozen-rAF __step harness, 30 virtual frames pass the 280ms hold).

---
id: 537ef55d-a949-42c0-adb1-98be09134cbe
createdAt: 2026-11-30T22:25:00.000Z
importance: 4
tags: []
taskId: null
---
Animation wind-downs use one shared scalar, state.poseEnergy (1 = full mode pose, 0 = relaxed), rather than per-mode blend fields: setMode() resets it to 1, modes with an outro assign clamp((end - modeTime) / settle, 0, 1) during their final stretch (dance 6.5s with a 0.6s settle, eat 2.1s with 0.6s), and clawd.js blends mode-driven arm angles toward the idle baseline (relaxed + (angle - relaxed) * poseEnergy) and multiplies leg angles by it. Because energy is 1 everywhere else the change is a no-op outside outtros, and the mode still ends via the existing setMode call. Hat lag is separate and velocity-based: state.swayRate (damped derivative of state.sway) feeds -clamp(swayRate * 0.045, ±0.3) into hatSocket.rotation.z, so it works for carry swings, dance and shake without per-source impulses.

---
id: d4ab2eca-e7db-4c15-b2d7-05b23cec05c8
createdAt: 2026-12-01T13:10:00.000Z
importance: 4
tags: []
taskId: null
---
v1.6.0 design decisions after device feedback. (1) Idle frame pacing now has a hard floor of 30 fps — the 24 fps idle / 20 fps sleep tiers made the FPS counter read 20 and look like a stuck game, so smoothness wins over the last bit of battery while he is quiet. (2) Quality is a chip row (High / Smooth / Potato) rather than a button that cycles through values, because a cycling button hides two of three levels and makes the setting look broken; the stored key `balanced` is kept for old saves. (3) The ball is grabbed by lifting it to chest height (HOLD_Y = REST_Y + 0.62) on pointerdown and moving it by finger *deltas* on a fixed horizontal drag plane (same technique as carrying Clawd), not by absolute ray position — raising the drag plane would otherwise teleport the ball toward the horizon on the first frame. Releasing throws it with the same 0.55/0.45 smoothed velocity as a Clawd flick. (4) A separate invisible 0.5-radius sphere is raycast for the ball hit target (MeshBasicMaterial with visible:false is still raycastable) so phone taps near the ball land; the ball must be 0.12 world units nearer the camera than Clawd before it steals a touch, so petting him still wins when the ball sits at his feet. (5) A thrown ball reflects off Clawd when moving toward him (dot(velocity, clawd→ball) < 0), which prevents his own fetch nudge from immediately re-triggering; the reaction is sfx.boing + hop + "hey!"/wince at speed. Rally extensions only happen while state.time - state.lastActivity < 8 s, so a player who walks away does not leave him batting the ball at full frame rate forever.

---
id: 5c1e8a77-3b2f-4f0d-9a61-7c2d4e8b9f10
createdAt: 2026-12-01T14:00:00.000Z
importance: 4
tags: []
taskId: null
---
v1.7.0 update prompt architecture. The Android shell gets a once-a-day GitHub Releases check that is entirely optional: src/update.js runs only when window.ClawdAndroid exists, fetches https://api.github.com/repos/FALLEN-arch/clawd-pet/releases/latest 2.5 s after boot (and on resume), and treats any HTTP answer — including 403 rate limits — as "checked", while only network failures retry. The app version is baked in by esbuild define `__APP_VERSION__`: CI passes CLAWD_VERSION (the tag) at job level so both `npm run build` and Gradle's own `node build.mjs` see it, and a plain build falls back to `git describe --tags --abbrev=0` then '0.0.0', which must never fail the build. The prompt is an anchor+pil under the HUD card, positioned from the measured `.hud .card` rect (a fixed top offset collides with the HUD on narrow phones). The click is not left to the WebView: `target=_blank`/window.open are unreliable without WebChromeClient.onCreateWindow, so the bridge gained `ClawdAndroid.openUrl(url)` and the Kotlin `openExternally` helper shared with shouldOverrideUrlLoading, which accepts only http(s). Because the game is a file:// page, `allowUniversalAccessFromFileURLs = true` is set in WebSettings — the page is our own bundled HTML, never remote — so the API fetch is not blocked as cross-origin; the API already returns Access-Control-Allow-Origin: *. Only asset URLs under https://github.com/FALLEN-arch/clawd-pet/releases/download/ are opened, with the validated release page as fallback. INTERNET was added next to VIBRATE; versionCode/versionName bumped to 7 / 1.7.0 because Android refuses a lower versionCode over an installed app. Users on <= v1.6.0 have to install v1.7.0 once by hand; after that the pill appears for every later release.

---
id: 7d2b9f31-64c8-4e1a-b0d7-3f5c2a9e6b84
createdAt: 2026-12-01T16:30:00.000Z
importance: 4
tags: []
taskId: null
---
v1.8.0 device-feedback fixes. (1) Frame pacing is removed completely: both the 30 fps idle floor and the 105 Hz cap are deleted from perf.js, and main.js now computes dt itself each rAF (first frame only seeds the clock, dt clamped to 0.05). The 30 fps floor had already made the FPS overlay look stuck, and on device the idle cadence read as stuttering; correctness note: updatePerf must be fed the same real dt, which now reports the phone's true rate. (2) The ball was spawning at distance 1.61 from the middle while its play wall was at PLAY_RADIUS - BALL_RADIUS = 1.64, i.e. it started pinned against an invisible wall at Clawd's feet and every throw bounced back at once. PLAY_RADIUS is now 3.0 (wall 2.74) and the spawn is (-2.2, 1.15). 3.0 is not arbitrary: Clawd's WALK_LIMIT is 2.2 and fetch REACH is 0.85, so 2.74 + 0.54 <= 3.05 keeps any resting ball retrievable — raising it further would strand the ball. (3) Vader's visible clipping was his arms sweeping through the helmet: the wave/trip/tickle poses rotate the arm mesh up to about y=0.95 in body coordinates, while the band skirt began at 0.93 and the cheek flares at 0.74 (and the flares were 80% buried in the 2.4-wide body, showing only a 0.06 fin). The band and flares now both start at y=1.0, the flares sit at x=±1.19 with depth 1.2 so they meet the faceplate without a gap, and the faceplate widened 2.15 -> 2.32 to cover the body's rounded front corners. (4) Settings has a Check for updates button that forces check(true), which bypasses both the 24 h guard and a stored skip; it returns 'new'/'current'/'failed'/'busy' for inline notes, and offer() turns it into a Get it button when a release is known. The row is hidden when window.ClawdAndroid is absent, matching the debug-log section.

---
id: 9e5ae5b1-a66c-40ac-b297-a8adc8f0754b
createdAt: 2026-12-01T04:04:27.000Z
importance: 4
tags: []
taskId: ball-removal
---
Decision: the ball was removed entirely in v1.9.0 rather than extended into a multi-toy category. It was a self-contained module (src/toy.js) exporting updateToy plus five pointer helpers, so removal is clean: the file is deleted and its hooks came out of input.js (pointerdown priority, pointermove routing, pointerend release, cancelGrab), main.js (import and per-frame call), state.js (ballGrab, playUntil), ui.js (the "playing ball" mood) and index.html (hint line, bond note). No save fields needed migrating because the ball never wrote to the save. No tests referenced the ball, so test/game.test.mjs is untouched. The feature as shipped in v1.6.0-v1.8.0 remains recoverable from git history; if it comes back, restore src/toy.js and re-wire those same five hooks.
