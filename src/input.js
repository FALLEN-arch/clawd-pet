// Pointer, keyboard and device-motion input.
import { Plane, Vector2, Vector3 } from 'three';
import { unlockAudio } from './audio.js';
import { debugLog } from './debuglog.js';
import {
  boop, carryClawd, clampToWalkArea, dropClawd, floorPointAt, noteActivity, partAt, pet, shake, tapFloor, wake,
} from './behavior.js';
import { root } from './clawd.js';
import { clamp, state } from './state.js';
import { ballAt, cancelBall, grabBall, moveBall, releaseBall, stopPlaying } from './toy.js';
import { setMotionStatus } from './ui.js';
import { camera, canvas, controls, raycaster } from './world.js';

// Every touch threshold in one place, so a feel tweak is a one-line change.
const TAP_TRAVEL = 8; // px the finger may wander and still count as a tap
const TAP_TIME = 450; // ms a tap on him may last
const FLOOR_TAP_TIME = 350; // ms a tap on the floor may last
const LIFT_HOLD = 280; // ms of holding still before he gets picked up
const LIFT_TRAVEL = 12; // px of movement that cancels the hold
const WIGGLE_HIT = 9; // px of a sideways swing before it counts as a wiggle
const WIGGLE_WINDOW = 750; // ms the swings must happen within
const WIGGLE_COUNT = 5; // reversals in that window that shake him
const FLICK_WINDOW = 150; // ms after moving that a release still throws
const ndc = new Vector2();
const carryPlane = new Plane(new Vector3(0, 1, 0), 0);

function toNdc(event, out) {
  const rect = canvas.getBoundingClientRect();
  return out.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
}

// Where the finger points on a horizontal plane at chest height, so dragging
// moves him in the world at the same pace as the finger on screen.
function carryPointAt(ndcPoint, planeY) {
  carryPlane.constant = -planeY;
  raycaster.setFromCamera(ndcPoint, camera);
  const point = new Vector3();
  return raycaster.ray.intersectPlane(carryPlane, point) ? point : null;
}

function startCarry(grab) {
  if (state.grab !== grab || grab.lifted || grab.moved >= LIFT_TRAVEL || state.photoMode) return;
  if (!carryClawd()) return;
  grab.lifted = true;
  grab.planeY = 1.9;
  grab.lastWorld = carryPointAt(state.pointer, grab.planeY);
  grab.lastMoveT = performance.now();
  grab.velX = 0;
  grab.velZ = 0;
  canvas.style.cursor = 'grabbing';
}

function onPointerDown(event) {
  // One finger owns him at a time: a second finger must not steal the grab.
  if (state.grab || state.floorPress || state.ballGrab) return;
  unlockAudio();
  state.pointerType = event.pointerType;
  toNdc(event, state.pointer);
  const ndcPoint = toNdc(event, ndc);
  const ballHit = ballAt(ndcPoint);
  const hit = partAt(ndcPoint);
  // The ball only wins if it is clearly nearer the camera than his body; a
  // ball beside or behind him must not steal a stroke meant for him.
  const clawdDistance = hit ? camera.position.distanceTo(hit.point) : Infinity;
  if (ballHit && ballHit.distance + 0.12 < clawdDistance && grabBall(event, ndcPoint)) {
    debugLog('INPUT', `ball ${event.pointerType} ${Math.round(event.clientX)},${Math.round(event.clientY)}`);
    event.stopPropagation();
    return;
  }
  debugLog('INPUT', `down ${event.pointerType} ${Math.round(event.clientX)},${Math.round(event.clientY)} hit=${hit ? hit.part : 'none'}`);
  if (!hit) {
    // A touch on the rug is still you being here, even if it turns into a camera drag.
    // It also ends a ball chase, so a rug tap still calls him.
    noteActivity();
    stopPlaying();
    state.floorPress = { id: event.pointerId, x: event.clientX, y: event.clientY, t: performance.now(), moved: 0 };
    return;
  }
  stopPlaying();
  controls.enabled = false;
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
  const woke = wake();
  const grab = (state.grab = {
    id: event.pointerId,
    lastX: event.clientX,
    lastY: event.clientY,
    lastT: performance.now(),
    t: performance.now(),
    moved: 0,
    hit,
    woke,
    lastSign: 0,
    reversals: [],
    lifted: false,
  });
  // Holding a finger still on him picks him up; strokes and wiggles still pet.
  grab.liftTimer = setTimeout(() => startCarry(grab), LIFT_HOLD);
  canvas.style.cursor = 'grabbing';
  noteActivity();
}

function onPointerMove(event) {
  toNdc(event, state.pointer);
  state.lastPointerMove = state.time;
  state.pointerType = event.pointerType;
  if (state.ballGrab) {
    if (event.pointerId === state.ballGrab.id) moveBall(state.pointer);
    return;
  }
  const press = state.floorPress;
  if (press && event.pointerId === press.id) {
    press.moved = Math.max(press.moved, Math.hypot(event.clientX - press.x, event.clientY - press.y));
    if (press.moved >= TAP_TRAVEL) noteActivity(); // Dragging the camera means someone is here.
  }
  const grab = state.grab;
  if (!grab) {
    if (event.pointerType === 'mouse' && event.target === canvas) {
      const ndcPoint = toNdc(event, ndc);
      canvas.style.cursor = partAt(ndcPoint) || ballAt(ndcPoint) ? 'grab' : '';
    }
    return;
  }
  if (event.pointerId !== grab.id) return;

  // Once lifted, he rides the finger instead of being petted.
  if (grab.lifted) {
    const point = carryPointAt(toNdc(event, ndc), grab.planeY);
    if (point && grab.lastWorld) {
      const dx = point.x - grab.lastWorld.x;
      const dz = point.z - grab.lastWorld.z;
      root.position.x += dx;
      root.position.z += dz;
      clampToWalkArea(root.position);
      state.carrySway = clamp(-dx * 1.4, -0.4, 0.4);
      // A smoothed world-space velocity, so a flick can throw him on release.
      const now = performance.now();
      const seconds = Math.max(8, now - grab.lastMoveT) / 1000;
      grab.velX = grab.velX * 0.55 + (dx / seconds) * 0.45;
      grab.velZ = grab.velZ * 0.55 + (dz / seconds) * 0.45;
      grab.lastMoveT = now;
    }
    grab.lastWorld = point;
    return;
  }

  const dx = event.clientX - grab.lastX;
  const dy = event.clientY - grab.lastY;
  const distance = Math.hypot(dx, dy);
  const now = performance.now();
  const speed = (distance / Math.max(1, now - grab.lastT)) * 1000;
  grab.lastX = event.clientX;
  grab.lastY = event.clientY;
  grab.lastT = now;
  grab.moved += distance;

  // Wiggling fast from side to side counts as shaking him.
  if (Math.abs(dx) > WIGGLE_HIT) {
    const sign = Math.sign(dx);
    if (grab.lastSign && sign !== grab.lastSign) grab.reversals.push(now);
    grab.lastSign = sign;
    grab.reversals = grab.reversals.filter((t) => now - t < WIGGLE_WINDOW);
    if (grab.reversals.length >= WIGGLE_COUNT) {
      grab.reversals = [];
      shake();
    }
  }
  if (grab.moved < TAP_TRAVEL) return;
  const hit = partAt(toNdc(event, ndc));
  if (hit) pet(hit, distance, speed);
}

// Leaving the app mid-touch means no pointerup ever arrives: clear the press and
// set him down, or the next launch starts with the camera controls still off.
export function cancelGrab() {
  cancelBall();
  const grab = state.grab;
  state.floorPress = null;
  if (!grab) return;
  clearTimeout(grab.liftTimer);
  try {
    canvas.releasePointerCapture(grab.id);
  } catch {}
  if (grab.lifted) dropClawd(0, 0);
  state.grab = null;
  state.carrySway = 0;
  controls.enabled = true;
  canvas.style.cursor = '';
}

function onPointerEnd(event) {
  debugLog('INPUT', `up ${event.type} grabbed=${!!state.grab} lifted=${!!state.grab?.lifted} ball=${!!state.ballGrab}`);
  if (state.ballGrab) {
    if (event.pointerId === state.ballGrab.id) releaseBall(event);
    return;
  }
  const press = state.floorPress;
  if (press && event.pointerId === press.id) {
    state.floorPress = null;
    if (press.moved < TAP_TRAVEL && performance.now() - press.t < FLOOR_TAP_TIME && event.type === 'pointerup') {
      tapFloor(floorPointAt(toNdc(event, ndc)));
    }
  }
  const grab = state.grab;
  if (!grab || event.pointerId !== grab.id) return;
  clearTimeout(grab.liftTimer);
  if (grab.lifted) {
    // Held still before letting go means a straight drop, not a throw.
    const flick = performance.now() - grab.lastMoveT < FLICK_WINDOW;
    dropClawd(flick ? grab.velX : 0, flick ? grab.velZ : 0);
  } else if (grab.moved < TAP_TRAVEL && performance.now() - grab.t < TAP_TIME && !grab.woke) boop(grab.hit);
  state.grab = null;
  controls.enabled = true;
  canvas.style.cursor = '';
}

function onDeviceMotion(event) {
  const accel = event.accelerationIncludingGravity;
  if (!accel || accel.x == null) return;
  if (!state.motionSeen) {
    state.motionSeen = true;
    setMotionStatus();
  }
  if (state.lastAccel) {
    const change = Math.abs(accel.x - state.lastAccel.x) + Math.abs(accel.y - state.lastAccel.y) + Math.abs(accel.z - state.lastAccel.z);
    if (change > 15) state.shakeEnergy += change;
  }
  state.lastAccel = { x: accel.x, y: accel.y, z: accel.z };
  state.tiltX = accel.x;
}

export function initInput() {
  // Capture phase, so OrbitControls is switched off before it sees a press on Clawd.
  canvas.addEventListener('pointerdown', onPointerDown, { capture: true });
  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerup', onPointerEnd);
  addEventListener('pointercancel', onPointerEnd);
  addEventListener('wheel', () => noteActivity(), { passive: true });
  addEventListener('keydown', (event) => {
    if ((event.key === 's' || event.key === 'S') && !event.ctrlKey && !event.metaKey && !event.altKey) {
      unlockAudio();
      shake();
    }
  });
  addEventListener('devicemotion', onDeviceMotion);
}
