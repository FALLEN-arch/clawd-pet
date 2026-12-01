// The beach ball. It lives on the rug; grab it and it floats up to your hand,
// release to throw, or tap it for a nudge. Clawd chases it for a while, batting
// it around until he loses interest. It has most of the rug to roll on, but the
// soft wall stays within his reach so a resting ball never becomes unreachable.
import { Mesh, MeshBasicMaterial, Plane, SphereGeometry, Vector3 } from 'three';
import { sfx, unlockAudio } from './audio.js';
import { addBond, hop, noteActivity, wake, walkTo } from './behavior.js';
import { say } from './ui.js';
import { root } from './clawd.js';
import { spawnSprite, starTexture } from './particles.js';
import { damp, pick, rand, state } from './state.js';
import { camera, canvas, canvasTexture, controls, FLOOR_Y, raycaster, scene, standard } from './world.js';

const BALL_RADIUS = 0.26;
const REST_Y = FLOOR_Y + BALL_RADIUS;
// The finger target is bigger than the ball: on a phone a 0.26-radius sphere is
// only a few millimetres across, and "grab the ball" should never miss.
const PICK_RADIUS = 0.5;
// The ball roams most of the rug, not a small circle at his feet. He can walk to
// 2.2 from the middle and stretch another 0.85, so a wall at 3.0 keeps a resting
// ball reachable while leaving throws room to travel and bounce first.
const PLAY_RADIUS = 3.0;
const PLAY_SECONDS = 15;
const EXTEND_SECONDS = 6;
const MAX_THROW = 5.5;
const REACH = 0.85; // how close he has to be to bat it
const BOUNCE_RADIUS = 0.62; // his body is solid; a ball thrown at him bounces back
const HOLD_Y = REST_Y + 0.62; // picked up, the ball floats level with his chest
const dragPlane = new Plane(new Vector3(0, 1, 0), -REST_Y);
const dropPoint = new Vector3();

const texture = canvasTexture((g, size) => {
  g.fillStyle = '#F7EBDC';
  g.fillRect(0, 0, size, size);
  // Six meridian stripes; on a sphere they meet as the wedges of a beach ball.
  g.fillStyle = '#D97757';
  const band = size / 6;
  for (let i = 0; i < 6; i += 2) g.fillRect(i * band, 0, band, size);
  g.fillStyle = '#2B2118';
  g.fillRect(0, 0, size, size * 0.055);
  g.fillRect(0, size * 0.945, size, size * 0.055);
});

export const ball = new Mesh(
  new SphereGeometry(BALL_RADIUS, 28, 18),
  standard(0xffffff, { map: texture, roughness: 0.45 }),
);
ball.castShadow = true;
ball.receiveShadow = true;
ball.position.set(-2.2, REST_Y, 1.15);

// Invisible sibling used only for hit-testing, so taps near the ball land.
const hitSphere = new Mesh(new SphereGeometry(PICK_RADIUS, 14, 10), new MeshBasicMaterial({ visible: false }));
ball.add(hitSphere);
scene.add(ball);

const velocity = new Vector3();
let nudgeCooldown = 0;
let chasing = false;

function hitAt(ndc) {
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObject(ball, true)[0] || null;
}

/** The ball's hit under an NDC point, for deciding what a pointer pressed. */
export function ballAt(ndc) {
  return hitAt(ndc);
}

function planePointAt(ndc, y) {
  dragPlane.constant = -y;
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.intersectPlane(dragPlane, dropPoint) ? dropPoint : null;
}

function clampToPlayArea() {
  const limit = PLAY_RADIUS - BALL_RADIUS;
  const distance = Math.hypot(ball.position.x, ball.position.z);
  if (distance > limit) {
    ball.position.x *= limit / distance;
    ball.position.z *= limit / distance;
  }
}

export function grabBall(event, ndc) {
  if (!hitAt(ndc) || state.ballGrab || state.grab || state.floorPress) return false;
  unlockAudio();
  wake();
  noteActivity();
  // Lifting happens on the grab itself: the ball floats up to chest height and
  // follows the finger there, so releasing it is a real throw. Moving by the
  // finger's delta (rather than absolute position) avoids a jump when the drag
  // plane rises.
  const height = Math.max(HOLD_Y, ball.position.y);
  const start = planePointAt(ndc, height);
  state.ballGrab = {
    id: event.pointerId,
    velX: 0,
    velZ: 0,
    lastT: performance.now(),
    t: performance.now(),
    moved: 0,
    planeY: height,
    lastWorld: start ? start.clone() : new Vector3(ball.position.x, 0, ball.position.z),
  };
  state.playUntil = state.time + PLAY_SECONDS;
  velocity.set(0, 0, 0);
  controls.enabled = false;
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {}
  canvas.style.cursor = 'grabbing';
  return true;
}

export function moveBall(ndc) {
  const grab = state.ballGrab;
  if (!grab || !grab.lastWorld) return;
  const point = planePointAt(ndc, grab.planeY);
  if (!point) return;
  const dx = point.x - grab.lastWorld.x;
  const dz = point.z - grab.lastWorld.z;
  grab.lastWorld.copy(point);
  if (Math.abs(dx) + Math.abs(dz) < 1e-6) return;
  ball.position.x += dx;
  ball.position.z += dz;
  clampToPlayArea();
  grab.moved += Math.hypot(dx, dz);
  // Same smoothed world velocity as carrying Clawd, so a flick feels the same.
  const now = performance.now();
  const seconds = Math.max(8, now - grab.lastT) / 1000;
  grab.velX = grab.velX * 0.55 + (dx / seconds) * 0.45;
  grab.velZ = grab.velZ * 0.55 + (dz / seconds) * 0.45;
  grab.lastT = now;
  state.playUntil = Math.max(state.playUntil, state.time + PLAY_SECONDS);
  noteActivity();
}

export function releaseBall(event) {
  const grab = state.ballGrab;
  if (!grab) return;
  state.ballGrab = null;
  controls.enabled = true;
  canvas.style.cursor = '';
  try {
    canvas.releasePointerCapture(grab.id);
  } catch {}
  if (event.type === 'pointercancel') return;

  const now = performance.now();
  let vx = now - grab.lastT < 150 ? grab.velX : 0;
  let vz = now - grab.lastT < 150 ? grab.velZ : 0;
  // World units, not pixels: the whole play area is only ~3.3 units across.
  const tapped = now - grab.t < 450 && grab.moved < 0.08;
  if (tapped) {
    const angle = rand(0, Math.PI * 2);
    vx = Math.cos(angle) * 1.9;
    vz = Math.sin(angle) * 1.9;
  }
  const speed = Math.hypot(vx, vz);
  if (speed > MAX_THROW) {
    vx *= MAX_THROW / speed;
    vz *= MAX_THROW / speed;
  }
  velocity.set(vx, tapped ? 1.4 : Math.min(2.6, speed * 0.35), vz);
  if (speed > 0.4) {
    state.playUntil = state.time + PLAY_SECONDS;
    sfx.kick();
  }
  ball.rotation.z -= vx * 0.05;
  ball.rotation.x += vz * 0.05;
}

/** Touching Clawd or the rug ends the fetch: he pays attention to you instead. */
export function stopPlaying() {
  if (state.time >= state.playUntil) return;
  state.playUntil = 0;
  if (chasing && state.mode === 'idle') state.walkTarget = null;
  chasing = false;
}

/** Dropping the app mid-touch: let go of the ball without throwing it. */
export function cancelBall() {
  const grab = state.ballGrab;
  if (!grab) return;
  state.ballGrab = null;
  velocity.set(0, 0, 0);
  controls.enabled = true;
  canvas.style.cursor = '';
  try {
    canvas.releasePointerCapture(grab.id);
  } catch {}
}

export function updateToy(dt) {
  nudgeCooldown = Math.max(0, nudgeCooldown - dt);
  if (state.ballGrab) {
    // Picked up: rise to the hold height, so it reads as being in your hand.
    ball.position.y = damp(ball.position.y, state.ballGrab.planeY, 14, dt);
  } else {
    velocity.y -= 9.8 * dt;
    ball.position.x += velocity.x * dt;
    ball.position.z += velocity.z * dt;
    ball.position.y += velocity.y * dt;

    let onGround = false;
    if (ball.position.y <= REST_Y) {
      const impact = -velocity.y;
      ball.position.y = REST_Y;
      if (impact > 1.2) sfx.boing();
      velocity.y = impact > 2.2 ? impact * 0.45 : 0;
      onGround = true;
    }

    const damping = Math.exp((onGround ? -1.7 : -0.12) * dt);
    velocity.x *= damping;
    velocity.z *= damping;
    if (onGround && Math.hypot(velocity.x, velocity.z) < 0.06) {
      velocity.x = 0;
      velocity.z = 0;
    }

    // The play area is a soft wall: the ball bounces back instead of rolling
    // somewhere he cannot reach.
    const limit = PLAY_RADIUS - BALL_RADIUS;
    const distance = Math.hypot(ball.position.x, ball.position.z);
    if (distance > limit) {
      const nx = ball.position.x / distance;
      const nz = ball.position.z / distance;
      ball.position.x = nx * limit;
      ball.position.z = nz * limit;
      const outward = velocity.x * nx + velocity.z * nz;
      if (outward > 0) {
        velocity.x -= 1.55 * outward * nx;
        velocity.z -= 1.55 * outward * nz;
      }
    }

    // He is solid: a ball thrown at him bounces off, and he reacts.
    const toX = ball.position.x - root.position.x;
    const toZ = ball.position.z - root.position.z;
    const gap = Math.hypot(toX, toZ);
    const speed = Math.hypot(velocity.x, velocity.z);
    if (
      gap > 0.001 &&
      gap < BOUNCE_RADIUS &&
      speed > 0.7 &&
      ball.position.y < 1.2 &&
      !state.carried &&
      !state.photoMode &&
      state.mode !== 'sleep' &&
      velocity.x * toX + velocity.z * toZ < 0 // only if it is coming at him
    ) {
      const nx = toX / gap;
      const nz = toZ / gap;
      const vn = velocity.x * nx + velocity.z * nz;
      ball.position.x = root.position.x + nx * BOUNCE_RADIUS;
      ball.position.z = root.position.z + nz * BOUNCE_RADIUS;
      clampToPlayArea();
      velocity.x -= 1.8 * vn * nx;
      velocity.z -= 1.8 * vn * nz;
      sfx.boing();
      hop(4);
      if (speed > 1.6) state.wince = Math.max(state.wince, 0.4);
      if (state.time - state.saidAt > 1.4) say(pick(['hey!', 'ow!', 'watch it!', 'ball!!']));
    }

    if (speed > 0.02) {
      ball.rotation.z -= (velocity.x / BALL_RADIUS) * dt;
      ball.rotation.x += (velocity.z / BALL_RADIUS) * dt;
    }
  }

  updateFetch();
}

function updateFetch() {
  const playing = state.time < state.playUntil;
  const busy =
    state.grab ||
    state.carried ||
    state.photoMode ||
    state.cookie ||
    state.butterfly ||
    state.sulking ||
    state.mode !== 'idle';
  if (!playing || busy || state.ballGrab) {
    if (chasing) {
      chasing = false;
      if (!state.grab && !state.carried) state.walkTarget = null;
    }
    return;
  }

  const dx = ball.position.x - root.position.x;
  const dz = ball.position.z - root.position.z;
  const distance = Math.hypot(dx, dz);
  const speed = Math.hypot(velocity.x, velocity.z);
  if (distance > REACH) {
    walkTo(ball.position.x, ball.position.z, 2.5, REACH);
    chasing = true;
    return;
  }
  chasing = false;
  if (nudgeCooldown > 0 || speed >= 1.5) return;

  const angle = distance > 0.01 ? Math.atan2(dx, dz) : rand(0, Math.PI * 2);
  velocity.set(Math.sin(angle) * 2.6, 1.7, Math.cos(angle) * 2.6);
  nudgeCooldown = 1.4;
  // A bat keeps the rally going, but only while you are still playing with
  // him; left alone he loses interest and the session ends on its own.
  if (state.time - state.lastActivity < 8) {
    state.playUntil = Math.max(state.playUntil, state.time + EXTEND_SECONDS);
  }
  hop(5);
  sfx.boop();
  say(pick(['got it!', 'ball!!', 'again!', 'mine now']));
  addBond(0.25);
  spawnSprite(starTexture, ball.position.clone().add(new Vector3(0, 0.25, 0)), { size: 0.26 });
}
