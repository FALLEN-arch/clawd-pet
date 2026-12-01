# Clawd

A small 3D virtual pet that lives on your clock. Stroke him, boop him, grab and throw his ball, dress him up and take his photo.

**Now on Android** — [download the APK](https://github.com/FALLEN-arch/clawd-pet/releases/latest) &nbsp;·&nbsp; **[Play it in your browser](https://fallen-arch.github.io/clawd-pet/)**

![Clawd in a crown and bowtie at golden hour, saying "king of the rug"](docs/screenshots/golden-hour.jpg)

| His sky follows your real clock | Eight hats, five face items | Snap a Polaroid |
| :---: | :---: | :---: |
| <img src="docs/screenshots/night.jpg" alt="Clawd in a wizard hat stargazing at night" width="260"> | <img src="docs/screenshots/wardrobe.jpg" alt="The wardrobe open on a phone, with Clawd in a party hat and shades" width="260"> | <img src="docs/screenshots/polaroid.jpg" alt="A Polaroid of Clawd in headphones and nerd glasses with heart eyes" width="260"> |

The game builds into one file, `dist/clawd.html`, with everything inlined. Open it in a browser and it works with no network.

## Android app

A native shell in `android/` wraps the same single-file game and ships it as an APK: plays offline, no ads, no tracking. It asks for only two normal permissions — vibration for haptics, and internet for the once-a-day check whether a newer APK exists.

**[Download the latest APK](https://github.com/FALLEN-arch/clawd-pet/releases/latest)** — Android 10 (API 29) or newer.

The shell handles what a browser tab would normally provide:

- **Immersive fullscreen**, edge to edge, with the display cutout drawn into the scene
- **Back button** closes the wardrobe, the settings sheet or the photo view, and only leaves the app when there is nothing left to close
- **Save a photo** writes Polaroids straight into `Pictures/Clawd` through MediaStore, no storage permission needed
- **Home-screen widget** shows his mood, level, days together and happiness, kept current by the game; tap it to open him
- **Update prompt** asks GitHub Releases once a day; if a newer version is out, a small pill appears under the HUD that opens the APK download in your browser (Android still asks before installing). Settings → About also has a **Check for updates** button to ask right away. Skip a version and the pill stays quiet until the next one; everything is silent when offline
- **The game itself is untouched** — same code, same save file, same day/night cycle

Your progress is stored on the device, so the phone and the browser build do not share a save.

### Build it yourself

```sh
npm install                      # once, from the repo root
cd android
./gradlew assembleDebug          # rebuilds dist/clawd.html and bundles it
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Install it with `adb install` or by tapping the file on a phone.

`android/debug.keystore` is a plain debug key (password `android`) and is committed on purpose, so a locally built APK and a CI-built one are signed the same and can update each other.

Every push to `main` builds the APK in CI, and every `v*` tag cuts a release with the APK attached.

## Build the web version

```sh
npm install
npm run build
```

This writes `dist/clawd.html`, which is not committed. Edit the files in `src/`.

## Play online

Every push to `main` builds the game and publishes it to GitHub Pages at https://fallen-arch.github.io/clawd-pet/.

## Test

```sh
npm test
```

The tests run a dev build in headless Chromium through Playwright, so a browser has to be available:

```sh
npx playwright-core install chromium-headless-shell
```

Set `CHROME_PATH` to use a browser you already have.

## Credits and lineage

The game itself is [ravindu644's clawd-pet](https://github.com/ravindu644/clawd-pet) — this fork adds the native Android shell, the adaptive launcher icon and the release workflow. All original credit for the game, the character design and the world goes to them.

Set in [JetBrains Mono](https://www.jetbrains.com/lp/mono/), under the SIL Open Font License 1.1 (`src/fonts/OFL.txt`). Three.js is MIT licensed.

## Not affiliated with Anthropic

This is an independent, unofficial fan project. It is not affiliated with, sponsored by or endorsed by Anthropic. The Clawd character is the property of Anthropic, and "Claude" and "Clawd" are trademarks of Anthropic.

Because the character belongs to Anthropic, this repository has no open-source licence. Keep that in mind before you fork or reuse it.
