# Category: learning

---
id: c96f5cc0-7eea-4033-88bf-4346a3fd5052
createdAt: 2026-11-30T16:23:51.478Z
importance: 4
tags: []
taskId: null
---
Fix for Android APK CI failing at setup-android: the workflow died in android-actions/setup-android@v3 before building anything. Root cause: that action tries to install the legacy 'tools' SDK package, which Google removed from the SDK repository, so sdkmanager exits 1. Resolution: drop the step entirely — ubuntu-latest runners ship a preinstalled, licensed Android SDK (AGP auto-installs missing platform/build-tools). Also bump actions/checkout@v5 and setup-java@v5 while touching the file, as v4 of both is deprecated. Edge case: after fixing the workflow, existing tag runs must be re-pointed — delete and re-push the tag (git tag -d, git push origin :refs/tags/X, re-tag at the fixed SHA) since reruns reuse the old workflow file.

---
id: 82235437-14dd-43bf-940a-8512a53daff2
createdAt: 2026-11-30T17:53:36.000Z
importance: 4
tags: []
taskId: null
---
Pattern for adding a wearable slot (hand items, e.g. the red lightsaber) to Clawd's wardrobe, mirroring the hat/face slots: define the item list + speech lines + builder in src/outfits.js (HANDS, HAND_LINES, buildHandItem), attach a socket Group in src/clawd.js to the right arm pivot (arms[1].pivot) so the item swings with wave/dance animations, add wear + ignite functions there, persist the choice as save.hand in src/state.js, wire chips in src/ui.js (makeChips + chooseHand + draw('handChips', buildHandItem) in drawWardrobeThumbnails), add the container div to src/index.html and its grid selector to src/style.css (#handChips joins the hatChips/faceChips rule). Test fixture count in test/game.test.mjs must be bumped (11→12 wardrobe thumbnails). Gotcha: the ignite/deignite on sleep mode lives in behavior.js setMode, not in the wear function, so the blade state survives mode changes.

---
id: 6f5b7c2a-9d14-4a3e-b8f0-2c1e7a4d59b3
createdAt: 2026-11-30T21:52:00.000Z
importance: 4
tags: []
taskId: null
---
Haptics in the APK: navigator.vibrate() exists in Android WebView but is a silent no-op unless the app declares android.permission.VIBRATE in android/app/src/main/AndroidManifest.xml (install-time normal permission, no runtime prompt). Added src/haptics.js exporting haptic(pattern) which no-ops when !save.haptics or document.hidden, and is called from behavior.js (boop 10ms, pet-heart 8ms, pick-up 10ms, landing 12/24ms, shake [0,35,45,35]) and the Settings toggle (hapticsBtn, save.haptics, default true). Haptics are not testable on-device from CI/headless (desktop navigator.vibrate accepts calls but nothing moves); the wiring is covered by test/game.test.mjs 'haptics fire only while the setting is on' which stubs navigator.vibrate and checks exactly one 25ms sample buzz on re-enable.

---
id: 7e8f135a-1ed3-4847-b281-b9472a163086
createdAt: 2026-11-30T21:50:00.000Z
importance: 4
tags: []
taskId: null
---
Gotcha watching CI from this fork checkout: `gh run watch <id>` resolved the run against the upstream remote (ravindu644/clawd-pet) and 404'd, even though origin is FALLEN-arch/clawd-pet and the run id came from `gh api repos/FALLEN-arch/...`. Always pass `-R FALLEN-arch/clawd-pet` to `gh run watch`, `gh run list` and `gh release view` in this repo; prefer `gh api repos/FALLEN-arch/clawd-pet/actions/runs` for polling, and note that bare `gh run list` can return stale rows missing a just-pushed tag run. Also: `neuron memory query` and `neuron exec` fail offline in this environment with a missing local reranker model (Xenova/ms-marco-MiniLM-L-6-v2) — edits to .neuron/*.md can still be appended by hand in the same frontmatter format.

---
id: c5e630e0-ded9-4d28-b93d-7a559ce9ff21
createdAt: 2026-11-30T22:20:00.000Z
importance: 4
tags: []
taskId: null
---
Synthetic keyboard events do not bubble by default: `new KeyboardEvent('keydown', {key:'Escape'})` dispatched on `document` has bubbles:false, so a window-level listener (bare `addEventListener('keydown', ...)`, as in ui.js initUI) never sees it. This made MainActivity's ESCAPE_JS back-button bridge dead code — back fell through to moveTaskToBack with the sheet still open. Fix: pass `bubbles: true`; verified in headless Chromium that the non-bubbling dispatch reaches zero listeners and the bubbling one arrives. On API 33+ also registered the handler with OnBackInvokedDispatcher (plus android:enableOnBackInvokedCallback="true") because the legacy onBackPressed override is deprecated under predictive back.

---
id: d81674ff-1b20-47b6-b167-edce728c65b6
createdAt: 2026-12-01T00:06:56.000Z
importance: 4
tags: []
taskId: null
---
On-device debug logging without permissions: the game cannot write to /storage/emulated/0, but the Android shell can through MediaStore.Downloads (API 29+, no permission, no runtime prompt). Add a @JavascriptInterface bridge with startLog()/log(lines)/stopLog(); openLog() inserts ContentValues(DISPLAY_NAME, MIME_TYPE "text/plain", RELATIVE_PATH "Download/ClawdLogs") and keeps the ContentResolver output stream bufferedWriter, falling back to getExternalFilesDir("logs") if the insert fails. WebView's WebChromeClient.onConsoleMessage already mirrors console.* so the JS layer only needs an error/unhandledrejection/resize/visibilitychange/webglcontextlost listener plus event hooks; keep all writes on one single-thread executor so startLog is guaranteed to run before the first append. MediaStore inserts on the io thread are the only safe place (a main-thread insert can ANR).

---
id: 1dc6cc31-f75b-436a-b0b3-112580bdd123
createdAt: 2026-12-01T00:35:48.000Z
importance: 4
tags: []
taskId: null
---
Coplanar face z-fighting on the Clawd character: the body is a RoundedBoxGeometry whose top face sits at y = BODY_HEIGHT (1.5) in body-local space. Face/hat accessories placed with a top face at exactly 1.5 (the Vader mask's helmet band and faceplate did) fight the orange body top in the depth buffer, which reads as flickering black/orange patches at the top from the game's overhead-ish camera. Fix: keep accessory top faces off 1.5 — the helmet band now tops out at 1.55 (fully enclosing the body top so it cannot be seen) and the faceplate at 1.46 with the band filling the strip above it. Also prefer closed solids (full sphere) over open hemispheres for domes: a hemisphere's lower rim can expose backface-culled geometry from shallow camera angles.

---
id: 25b6edae-a3bb-4ba6-bbd6-fa95b2e204d3
createdAt: 2026-12-01T12:00:00.000Z
importance: 4
tags: []
taskId: null
---
Android home-screen widget around a WebView game: implement an AppWidgetProvider (receiver in the manifest with android:exported="true", an APPWIDGET_UPDATE intent-filter and android.appwidget.provider meta-data pointing at res/xml/widget_info.xml). The launcher inflates a RemoteViews from res/layout, so stick to RemoteViews-safe views (LinearLayout, TextView, ProgressBar) and shape drawables; set progress with setProgressBar, text with setTextViewText and the tap target with PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java), FLAG_UPDATE_CURRENT or FLAG_IMMUTABLE). The game pushes state through @JavascriptInterface updateWidget(mood, happy, level, days): store all four in SharedPreferences (apply) and call AppWidgetManager.updateAppWidget for getAppWidgetIds(ComponentName(context, ClawdWidget::class.java)) on a background executor, wrapped in try/catch because the executor shuts down with the activity. onUpdate re-reads the prefs so widget add, reboot and launcher restart all restore the last mood. updatePeriodMillis=0 avoids wake-ups; the game's mood-change push (plus a 30 s heartbeat, plus a forced flush on visibilitychange) keeps it current.

---
id: fc943cb8-07ab-4c1e-b13c-3d8d33a821a4
createdAt: 2026-12-01T12:00:00.000Z
importance: 4
tags: []
taskId: null
---
Idle battery pacing in a Three.js rAF loop: make frameGate(time, idleInterval) skip display frames while `accum < Math.max(target, idleInterval)` and pass 1/30 (or 1/24 after 45 s quiet, 1/20 asleep) only when nothing can be seen moving — mode idle/sleep AND no walking, walkTarget, grab, carried, cookie, butterfly, photoMode and hopHeight. The simulation still receives the full accumulated delta, so clocks, sleep and bond timing stay real; the skipped frames only drop drawing rate. Reset to full rate on every interaction (pointer down anywhere, camera drag, wheel, opening a sheet) or the first centimetres of a drag happen at 24 fps. Do not gate only on `mode === 'idle'`: idle mode still hosts hops, walks and carried states that need smooth frames.

---
id: 6e12d4b1-6af1-493c-994b-9bcc56079b4a
createdAt: 2026-12-01T12:30:00.000Z
importance: 4
tags: []
taskId: null
---
Beach-ball toy in the Clawd scene: put the ball in world space (`SphereGeometry` on the floor plane) and raycast it with the same `Raycaster` used for Clawd's body. Give the ball pointer priority only when its hit distance is nearer the camera than the body hit (`camera.position.distanceTo(hit.point)`), call `event.stopPropagation()` after grabbing it so OrbitControls never starts a rotation behind the drag, and set `canvas.setPointerCapture` so the drag survives leaving the canvas. Reuse the carry flick formula (0.55/0.45 smoothing, `Math.max(8, dt)` guard) for throw velocity, and measure a tap in world units (0.08) rather than pixels because the whole play area is only a few units across. Keep the ball inside a radial limit (1.9) smaller than the walk limit (2.2) so a nudged ball always stays somewhere Clawd can reach; gate idle frame pacing on `state.ballGrab` and `state.time < state.playUntil` or the ball visibly stutters at 24 fps. On visibilitychange, release the ball's pointer capture as well as the clawd grab, because a cancelled drag never delivers pointerup.
