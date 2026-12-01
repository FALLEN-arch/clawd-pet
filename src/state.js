// Shared mutable game state, the save file, and small maths helpers.
// This module imports no game code, so anything can depend on it.
import { MathUtils, Vector2, Vector3 } from 'three';

const SAVE_KEY = 'clawd-pet-v1';

export const { clamp, damp, randFloat: rand, smoothstep } = MathUtils;
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const wrapAngle = (angle) => {
  angle = (angle + Math.PI) % (Math.PI * 2);
  if (angle < 0) angle += Math.PI * 2;
  return angle - Math.PI;
};
export const dampAngle = (from, to, rate, dt) => from + wrapAngle(to - from) * (1 - Math.exp(-rate * dt));

export const state = {
  time: 0,
  mode: 'idle',
  modeTime: 0,

  // Feelings
  happiness: 55,
  purr: 0,
  tickle: 0,
  wince: 0,
  joy: 0,
  blush: 0,
  sulking: false,
  clingy: false,
  peek: 0,

  // Body physics
  squash: 0,
  squashVel: 0,
  hopHeight: 0,
  hopVel: 0,
  sway: 0,
  swayRate: 0,
  lastSway: 0,
  hatJolt: { x: 0, z: 0, vx: 0, vz: 0 },
  // 1 while a mode is in full swing; modes with an outro ease it to 0 so the
  // arms and legs settle into their idle pose instead of snapping to it.
  poseEnergy: 1,

  // Being picked up: carry is the height above his feet, damped up while held,
  // then falls under gravity after the release. throwX/Z keeps a flick's momentum.
  carried: false,
  carry: 0,
  carryVel: 0,
  carrySway: 0,
  throwX: 0,
  throwZ: 0,
  petLean: 0,
  petYaw: 0,

  // Idle life
  lastActivity: 0,
  nextFidget: 3,
  nextQuest: rand(18, 28),
  footTap: 0,
  idleYaw: 0,
  idleGaze: new Vector2(),
  nextBlink: 2.5,
  blinkLeft: 0,
  zzzTimer: 0,
  snoreTimer: 0,
  danceBeat: -1,
  petTravel: 0,
  petHapticAt: -1,
  loveTimer: 0,
  boopTimes: [],
  gazeX: 0,
  gazeY: 0,

  // Things in the world
  cookie: null,
  butterfly: null,
  ballGrab: null,
  playUntil: 0,

  // Time of day
  isNight: false,
  night: 0,
  day: 1,
  autoTime: true,
  manualHour: 12,

  // Weather (gloom 0..1 pulls the sky gray; flake 0..1 drives snow)
  weather: 'clear',
  gloom: 0,
  flake: 0,
  weatherLeft: 120,
  umbrellaOpen: false,

  // Pointer
  pointer: new Vector2(),
  pointerType: 'mouse',
  lastPointerMove: -9,
  grab: null,
  floorPress: null,

  // Walking
  walkTarget: null,
  walkSpeed: 1.4,
  walkStop: 0.05,
  walking: false,
  stride: 0,
  walkYaw: 0,
  walkBob: 0,
  targetYaw: 0,
  lastStep: 0,
  followCooldown: 0,

  // Quests
  tripFell: false,
  tripFellAt: 0,
  sneezeStep: 0,
  recoil: new Vector3(),

  // Shaking
  dizzyStars: [],
  shakeCooldown: 0,
  shakeEnergy: 0,
  shakeTimes: [],
  tiltX: 0,
  motionSeen: false,
  lastAccel: null,

  // Speech bubble
  saidAt: -9,
  bubbleLeft: 0,
  bubbleAge: 0,

  // Photo mode
  photoMode: false,
  viewShift: 0,
  pose: 'none',
  frame: 'polaroid',
  jumpPhotoArmed: false,
  photoUrl: '',
};

const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
state.calm = calmQuery.matches;
calmQuery.addEventListener('change', (event) => (state.calm = event.matches));

// Bump when the save shape changes, and migrate in the block below instead of
// letting an old save quietly lose a field.
const SAVE_VERSION = 3;

export const save = {
  version: SAVE_VERSION,
  boops: 0,
  pets: 0,
  treats: 0,
  photos: 0,
  sound: true,
  haptics: true,
  showPerf: false,
  quality: 'high',
  debugLog: false,
  bond: 0,
  met: 0,
  hat: 'none',
  face: 'none',
  hand: 'none',
  weather: 'clear',
  autoWeather: true,
  happy: 55,
  lastSeen: 0,
};

let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
} catch {}
Object.assign(save, saved);
// Saves written before versioning have no version; they are v1.
save.version = Number.isFinite(saved.version) ? saved.version : 1;
if (save.version < SAVE_VERSION) {
  // v1 -> v2: haptics and weather defaults arrived with the fields above, so an
  // old save simply inherits them; nothing stored in v1 needs rewriting.
  if (save.version < 3 && !save.met) {
    // v2 -> v3: "met" is the day you first said hi. Older saves use their last
    // seen stamp, the closest thing they kept to a first meeting.
    save.met = save.lastSeen || Date.now();
  }
  save.version = SAVE_VERSION;
}

// What the save said when the page opened, before anything overwrites it.
export const loaded = { lastSeen: save.lastSeen, happy: save.happy };

export const friendshipLevel = () => 1 + Math.floor(Math.sqrt(save.bond / 8));

const LEVEL_TITLES = ['new friend', 'buddy', 'friend', 'close friend', 'best friend', 'family'];
export const friendshipTitle = () => LEVEL_TITLES[Math.min(friendshipLevel(), LEVEL_TITLES.length) - 1];

// The bond span for the current level: level 1 starts at 0, level 2 at 8, level
// 3 at 32, level 4 at 72, and so on. Used for the bar and the "to next" count.
const levelSpan = () => {
  const level = friendshipLevel();
  return { start: 8 * (level - 1) ** 2, next: 8 * level ** 2 };
};

export const levelProgress = () => {
  const { start, next } = levelSpan();
  return clamp((save.bond - start) / (next - start), 0, 1);
};

export const bondToNext = () => Math.max(1, Math.ceil(levelSpan().next - save.bond));

export const daysTogether = () => {
  if (!save.met) return 1;
  return Math.max(1, Math.floor((Date.now() - save.met) / 86400000) + 1);
};

export function writeSave() {
  save.lastSeen = Date.now();
  save.happy = Math.round(state.happiness);
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {}
}

export function currentHour() {
  if (!state.autoTime) return state.manualHour;
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
}
