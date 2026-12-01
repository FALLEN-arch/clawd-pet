// The one network request the game makes: on launch it asks GitHub for the
// latest release, at most once a day, and offers a download if it is newer than
// this build. Everything stays local; a failed check is silent, so offline play
// is exactly the same. The browser build never checks — it is always current.
import { debugLog } from './debuglog.js';

const REPO = 'FALLEN-arch/clawd-pet';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const APK_PREFIX = `https://github.com/${REPO}/releases/download/`;
const PAGE_PREFIX = `https://github.com/${REPO}/releases/`;
const CHECK_EVERY = 24 * 60 * 60 * 1000;
const START_DELAY = 2500;
const AGAIN_DELAY = 1200;
const KEY_CHECKED = 'clawd.updateCheckedAt';
const KEY_SKIP = 'clawd.updateSkip';
const VERSION = __APP_VERSION__;

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {}
  return null;
}

function parts(tag) {
  return String(tag || '')
    .replace(/^v/i, '')
    .split('.')
    .map((part) => parseInt(part, 10) || 0);
}

function isNewer(candidate, current) {
  const a = parts(candidate);
  const b = parts(current);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

// Only links this project actually publishes are opened: a tampered API reply
// cannot send anyone somewhere else.
function downloadUrl(release) {
  const apk = (release.assets || []).find(
    (asset) => /\.apk$/i.test(asset.name || '') && String(asset.browser_download_url).startsWith(APK_PREFIX),
  );
  if (apk) return apk.browser_download_url;
  const page = String(release.html_url || '');
  return page.startsWith(PAGE_PREFIX) ? page : null;
}

let lastCheck = Number(store(KEY_CHECKED)) || 0;
let checking = false;
let scheduled = false;
let banner;
let link;
let tagText;

function show(release, url) {
  tagText.textContent = release.tag_name;
  link.href = url;
  link.setAttribute('aria-label', `Update available: ${release.tag_name} — open the download`);
  banner.hidden = false;
  debugLog('UPDATE', `offering ${release.tag_name} to app ${VERSION}`);
}

async function check() {
  if (checking || Date.now() - lastCheck < CHECK_EVERY) return;
  checking = true;
  debugLog('UPDATE', `checking GitHub releases (app ${VERSION})`);
  const controller = new AbortController();
  const abort = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    // Any answer at all — even "rate limited" — means the check happened; don't
    // ask again before tomorrow, so a shared IP can't be hammered from here.
    lastCheck = Date.now();
    store(KEY_CHECKED, String(lastCheck));
    if (!response.ok) return; // offline, or GitHub's hourly limit: try tomorrow
    const release = await response.json();
    if (!release || release.draft || release.prerelease) return;
    if (!isNewer(release.tag_name, VERSION) || store(KEY_SKIP) === release.tag_name) return;
    const url = downloadUrl(release);
    if (url) show(release, url);
  } catch {
    // No network, blocked request or bad reply: nothing about the game needs it.
  } finally {
    clearTimeout(abort);
    checking = false;
  }
}

function schedule(delay = START_DELAY) {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    check();
  }, delay);
}

export function initUpdatePrompt() {
  const versionText = document.getElementById('appVersion');
  if (versionText) versionText.textContent = VERSION;

  // Without the Android shell there is no APK to install, so no check at all.
  if (!globalThis.ClawdAndroid) return;

  banner = document.getElementById('updateBanner');
  link = document.getElementById('updateLink');
  tagText = document.getElementById('updateTag');
  if (!banner || !link || !tagText) return;

  // Sit under the HUD card rather than guessing a top offset: the card grows
  // with the stats line and would swallow a fixed pill on small phones.
  const place = () => {
    const card = document.querySelector('.hud .card');
    if (card) banner.style.top = `${Math.round(card.getBoundingClientRect().bottom + 10)}px`;
  };
  place();
  window.addEventListener('resize', place);
  window.addEventListener('orientationchange', place);

  document.getElementById('updateDismiss').addEventListener('click', () => {
    store(KEY_SKIP, tagText.textContent);
    banner.hidden = true;
  });

  // `target=_blank` and window.open are unreliable in a bare WebView, so hand the
  // link to the shell, which opens it in the browser. If the shell predates
  // openUrl, leave the click alone and let the WebView's own handling try.
  link.addEventListener('click', (event) => {
    const bridge = globalThis.ClawdAndroid;
    if (!bridge || typeof bridge.openUrl !== 'function') return;
    event.preventDefault();
    try {
      bridge.openUrl(link.href);
    } catch {
      window.location.href = link.href;
    }
  });

  schedule();
  // Coming back after a day (or after being asleep overnight) is the best time
  // to look; the 24 h guard keeps this to one request.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule(AGAIN_DELAY);
  });
}
