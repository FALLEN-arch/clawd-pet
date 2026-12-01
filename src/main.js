// Boot and the frame loop.
import { updatePurr, updateRain } from './audio.js';
import { carryClawd, dropClawd, greet, setMode, shake, startQuest, updateBehavior, walkTo, welcomeBack } from './behavior.js';
import { body, root, updatePose, yawGroup } from './clawd.js';
import { startDebugLog, updateDebugLog } from './debuglog.js';
import { cancelGrab, initInput } from './input.js';
import { drawGlyph, GLYPH_FONT, updateParticles, zzzTexture } from './particles.js';
import { initPhoto } from './photo.js';
import { frameGate, updatePerf } from './perf.js';
import { updateToy } from './toy.js';
import { currentHour, damp, save, state } from './state.js';
import { flushWidget, initUI, persist, say, syncTimeControls, updateHud, updateViewShift } from './ui.js';
import { initWeather, updateWeather } from './weather.js';
import { camera, centerSkyOnCamera, controls, renderer, scene, sunLight, updateDayCycle, updateFireflies } from './world.js';

initUI();
initPhoto();
initInput();
initWeather();
if (save.debugLog) startDebugLog();

function setHour(hour) {
  state.autoTime = false;
  state.manualHour = hour;
  syncTimeControls();
}

// Test hooks. esbuild removes this block from the shipped build.
if (DEV) window.__clawd = { carryClawd, dropClawd, setHour, body, camera, controls, drawGlyph, GLYPH_FONT, renderer, root, save, say, scene, setMode, shake, startQuest, state, sunLight, walkTo, yawGroup, zzzTexture };

// Backgrounding the app is not quitting it: save, let go of any half-finished
// touch, and say hello again once he has actually been away a while.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    cancelGrab();
    persist();
    flushWidget();
  } else if (hiddenAt) {
    const away = (Date.now() - hiddenAt) / 1000;
    hiddenAt = 0;
    welcomeBack(away);
  }
});

// The camera trails Clawd, keeping its offset from the orbit target.
// While he is being dragged around, the camera only creeps after him so the drag
// reads as him moving — but it still keeps up enough to stop him hiding behind the HUD.
function followClawd(dt) {
  if (state.grab && !state.carried) return;
  const rate = state.carried ? 1.2 : 2;
  const x = damp(controls.target.x, root.position.x * 0.8, rate, dt);
  const z = damp(controls.target.z, root.position.z * 0.8, rate, dt);
  camera.position.x += x - controls.target.x;
  camera.position.z += z - controls.target.z;
  controls.target.x = x;
  controls.target.z = z;
}

// Nothing moving, nobody touching, nothing in flight: draw at 30 fps (24 for a
// long quiet spell, 20 asleep) instead of every vsync. The simulation still
// receives the full real delta, so clocks, moods and sleeping stay in sync — the
// skipped frames simply weren't going to look different.
function idlePace() {
  const quiet =
    (state.mode === 'idle' || state.mode === 'sleep') &&
    !state.walking &&
    !state.walkTarget &&
    !state.grab &&
    !state.carried &&
    !state.cookie &&
    !state.butterfly &&
    !state.photoMode &&
    !state.ballGrab &&
    state.time >= state.playUntil &&
    state.hopHeight <= 0.001;
  if (!quiet) return 0;
  const away = state.time - state.lastActivity;
  if (state.mode === 'sleep') return away > 45 ? 1 / 20 : 1 / 30;
  return away > 45 ? 1 / 24 : 1 / 30;
}

function tick(dt) {
  state.time += dt;
  state.modeTime += dt;
  state.bubbleAge += dt;
  const hour = updateDayCycle(currentHour());
  const pose = updateBehavior(dt);
  updateToy(dt);
  updatePose(dt, pose);
  updateFireflies();
  updateWeather(dt);
  updateParticles(dt);
  updatePurr();
  updateRain();

  // Everything drawn relative to the camera comes after this, so nothing lags it by a frame.
  followClawd(dt);
  controls.update();
  camera.updateMatrixWorld();
  body.updateWorldMatrix(true, false);
  updateViewShift(dt);
  centerSkyOnCamera();
  updateHud(dt, hour);
  updateDebugLog(dt);
}

document.getElementById('loading').remove();
renderer.setAnimationLoop((time) => {
  // frameGate returns 0 on display frames we skip (high-refresh screens, or a
  // quiet stretch) and otherwise the seconds since the last simulated frame.
  const dt = frameGate(time, idlePace());
  if (!dt) return;
  tick(Math.min(dt, 0.05));
  renderer.render(scene, camera);
  updatePerf(dt, renderer);
});

setTimeout(greet, 600);
