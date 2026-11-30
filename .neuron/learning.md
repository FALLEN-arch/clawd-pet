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
