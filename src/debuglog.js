// On-device debug log (Settings → Debug log).
//
// The game console-logs and error-logs into a queue, and the native shell writes
// the batches to Download/ClawdLogs/clawd-<time>.log. Everything here is inert
// outside the Android shell (window.ClawdAndroid is absent in a browser).
import { perf } from './perf.js';
import { save, state } from './state.js';

const bridge = window.ClawdAndroid;
let active = false;
let patched = false;
let queue = [];
let flushIn = 0;
let snapshotIn = 5;

const MAX_LINES = 3000;
const pad = (value, width = 2) => String(value).padStart(width, '0');

function stamp() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
}

function stringify(value) {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.stack || value.message;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function debugLog(name, ...parts) {
  if (!active) return;
  if (queue.length >= MAX_LINES) queue.splice(0, queue.length - MAX_LINES + 1);
  queue.push(`${stamp()} JS/${name} ${parts.map(stringify).join(' ')}`);
  if (queue.length >= 40) flush();
}

function flush() {
  if (!active || !queue.length) return;
  const batch = queue.join('\n');
  queue = [];
  try {
    bridge.log(batch);
  } catch {
    // The bridge can vanish if the WebView is torn down mid-write.
  }
}

export function flushDebugLog() {
  flush();
}

export function debugLoggingAvailable() {
  return !!(bridge && typeof bridge.startLog === 'function');
}

function snapshot() {
  return {
    mode: state.mode,
    weather: state.weather,
    mood: Math.round(state.happiness),
    bond: save.bond,
    carried: state.carried,
    grab: !!state.grab,
    photo: state.photoMode,
    happy: Math.round(save.happy),
  };
}

// Console output itself is captured natively (WebChromeClient.onConsoleMessage),
// so this only adds what the WebView console misses: stacks for uncaught errors
// and lifecycle/context events.
function installListeners() {
  if (patched) return;
  patched = true;
  addEventListener('error', (event) => {
    debugLog('ERROR', `${event.message} @ ${event.filename}:${event.lineno}:${event.colno}`);
    if (event.error) debugLog('ERROR', event.error);
  });
  addEventListener('unhandledrejection', (event) => debugLog('REJECT', event.reason));
  addEventListener('resize', () => debugLog('APP', `resize ${innerWidth}x${innerHeight}`));
  document.addEventListener('visibilitychange', () => {
    debugLog('APP', document.hidden ? 'hidden' : 'visible');
    if (document.hidden) flush();
  });
  const canvas = document.querySelector('#stage canvas');
  canvas?.addEventListener('webglcontextlost', () => debugLog('WEBGL', 'context lost'));
  canvas?.addEventListener('webglcontextrestored', () => debugLog('WEBGL', 'context restored'));
}

export function startDebugLog() {
  if (active || !debugLoggingAvailable()) return;
  active = true;
  installListeners();
  try {
    bridge.startLog();
  } catch {
    active = false;
    return;
  }
  debugLog('APP', 'logging started');
  debugLog('APP', navigator.userAgent);
  const heap = performance.memory ? `${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB heap` : 'heap n/a';
  debugLog('APP', `window ${innerWidth}x${innerHeight} dpr ${devicePixelRatio} ${heap}`);
  debugLog('APP', `save ${JSON.stringify(save)}`);
  debugLog('APP', `state ${JSON.stringify(snapshot())}`);
}

export function stopDebugLog() {
  if (!active) return;
  debugLog('APP', 'logging stopped');
  flush();
  active = false;
  try {
    bridge.stopLog();
  } catch {}
}

// Driven from the game loop so the log flushes with time the simulation knows
// about (and keeps working in the frozen-time test harness).
export function updateDebugLog(dt) {
  if (!active) return;
  flushIn -= dt;
  if (flushIn <= 0) {
    flushIn = 0.5;
    flush();
  }
  snapshotIn -= dt;
  if (snapshotIn <= 0) {
    snapshotIn = 5;
    debugLog(
      'SNAP',
      JSON.stringify({
        ...snapshot(),
        fps: perf.fps,
        ms: +perf.ms.toFixed(1),
        ratio: perf.ratio,
        calls: perf.calls,
        tris: perf.tris,
      }),
    );
  }
}
