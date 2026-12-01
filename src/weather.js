// Weather: rain, snow and clear skies, with soft transitions.
// The sky and lights are tinted from world.js via state.gloom; this module
// owns the particles, the clouds, the auto-weather schedule and persistence.
import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Points, PointsMaterial,
  RingGeometry, Sprite, SpriteMaterial, Vector3,
} from 'three';
import { setHandWeather } from './clawd.js';
import { shakeOff } from './behavior.js';
import { debugLog } from './debuglog.js';
import { clamp, damp, pick, rand, save, state, writeSave } from './state.js';
import { canvasTexture, FLOOR_Y, scene } from './world.js';

export const WEATHERS = [
  ['clear', 'Clear', '☀️'],
  ['rain', 'Rain', '🌧'],
  ['snow', 'Snow', '❄️'],
];

export const WEATHER_LINES = {
  rain: 'drizzle incoming 🌧',
  snow: 'snow flurries!! ❄️',
  clear: "sun's back out ☀️",
};

const listeners = [];
export function onWeatherChange(callback) {
  listeners.push(callback);
}

function rollWeather() {
  return pick(['clear', 'clear', 'clear', 'rain', 'rain', 'snow']);
}

function scheduleNext() {
  state.weatherLeft = rand(100, 260);
}

export function setWeather(id, quiet = false) {
  if (!WEATHER_LINES[id]) id = 'clear';
  if (id === state.weather) {
    scheduleNext();
    return;
  }
  const wasRaining = state.weather === 'rain';
  state.weather = id;
  save.weather = id;
  writeSave();
  debugLog('WEATHER', id);
  setHandWeather(id);
  scheduleNext();
  let line = WEATHER_LINES[id];
  if (id === 'rain' && save.hand === 'umbrella') line = 'good thing i have this ☂️';
  // Rain stopping means a soggy creature: he shakes himself dry (unless asleep etc).
  if (wasRaining && id !== 'rain') setTimeout(shakeOff, 1400);
  if (!quiet && state.mode !== 'sleep') {
    for (const callback of listeners) callback({ id, line });
  }
}

export function initWeather() {
  // Auto weather rolls something fresh each visit; a manual pick stays put.
  setWeather(save.autoWeather ? rollWeather() : save.weather || 'clear', true);
}

// --- Rain -------------------------------------------------------------------

const RAIN_COUNT = state.calm ? 140 : 320;
const rainPositions = new Float32Array(RAIN_COUNT * 3);
const rainDrops = [];
for (let i = 0; i < RAIN_COUNT; i++) {
  rainDrops.push({ speed: rand(9, 13), phase: rand(0, 6) });
  rainPositions[i * 3] = rand(-7, 7);
  rainPositions[i * 3 + 1] = rand(0, 12);
  rainPositions[i * 3 + 2] = rand(-7, 7);
}
const rainGeometry = new BufferGeometry();
rainGeometry.setAttribute('position', new Float32BufferAttribute(rainPositions, 3));
const rainTexture = canvasTexture((g) => {
  const gradient = g.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, 'rgba(174,198,224,0)');
  gradient.addColorStop(0.5, 'rgba(174,198,224,.85)');
  gradient.addColorStop(1, 'rgba(174,198,224,0)');
  g.fillStyle = gradient;
  g.fillRect(60, 0, 5, 128);
}, 128);
const rainMaterial = new PointsMaterial({
  map: rainTexture, color: 0xaec6e0, size: 0.55, transparent: true, opacity: 0, depthWrite: false,
});
const rain = new Points(rainGeometry, rainMaterial);
rain.frustumCulled = false;
scene.add(rain);

// --- Snow -------------------------------------------------------------------

const SNOW_COUNT = state.calm ? 120 : 260;
const snowPositions = new Float32Array(SNOW_COUNT * 3);
const snowFlakes = [];
for (let i = 0; i < SNOW_COUNT; i++) {
  snowFlakes.push({ speed: rand(0.7, 1.3), phase: rand(0, 6) });
  snowPositions[i * 3] = rand(-7, 7);
  snowPositions[i * 3 + 1] = rand(0, 12);
  snowPositions[i * 3 + 2] = rand(-7, 7);
}
const snowGeometry = new BufferGeometry();
snowGeometry.setAttribute('position', new Float32BufferAttribute(snowPositions, 3));
const flakeTexture = canvasTexture((g) => {
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
});
const snowMaterial = new PointsMaterial({
  map: flakeTexture, color: 0xffffff, size: 0.22, transparent: true, opacity: 0, depthWrite: false,
});
const snow = new Points(snowGeometry, snowMaterial);
snow.frustumCulled = false;
scene.add(snow);

// --- Splashes ---------------------------------------------------------------

const splashGeometry = new RingGeometry(0.05, 0.1, 12);
const SPLASH_COUNT = 22;
const splashes = [];
for (let i = 0; i < SPLASH_COUNT; i++) {
  const mesh = new Mesh(splashGeometry, new MeshBasicMaterial({ color: 0x9db6d8, transparent: true, opacity: 0, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  scene.add(mesh);
  splashes.push({ mesh, life: 0, max: 0.45 });
}

function spawnSplash(x, z) {
  const splash = splashes.find((s) => s.life <= 0);
  if (!splash) return;
  splash.life = splash.max;
  splash.mesh.position.set(x, FLOOR_Y + 0.015, z);
  splash.mesh.visible = true;
}

// --- Puddles ----------------------------------------------------------------

// Soft shiny ellipses that bloom on the rug while it rains and dry out after.
// Drawn as one canvas texture per puddle so each can fade independently.
const puddleTexture = canvasTexture((g) => {
  const gradient = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(120,150,185,.55)');
  gradient.addColorStop(0.75, 'rgba(120,150,185,.35)');
  gradient.addColorStop(1, 'rgba(120,150,185,0)');
  g.fillStyle = gradient;
  g.beginPath();
  g.ellipse(64, 64, 60, 40, 0, 0, 7);
  g.fill();
  // A pale streak where the sky reflects.
  g.fillStyle = 'rgba(230,240,250,.35)';
  g.beginPath();
  g.ellipse(52, 56, 26, 12, -0.4, 0, 7);
  g.fill();
}, 128);
const PUDDLE_COUNT = 5;
const puddles = [];
for (let i = 0; i < PUDDLE_COUNT; i++) {
  const angle = (i / PUDDLE_COUNT) * Math.PI * 2 + rand(-0.4, 0.4);
  const radius = rand(1.4, 3.4);
  const mesh = new Mesh(
    new RingGeometry(0.01, 1, 28),
    new MeshBasicMaterial({ map: puddleTexture, transparent: true, opacity: 0, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = rand(0, Math.PI);
  mesh.position.set(Math.cos(angle) * radius, FLOOR_Y + 0.008, Math.sin(angle) * radius);
  mesh.scale.set(rand(0.5, 1.1), rand(0.35, 0.8), 1);
  mesh.visible = false;
  scene.add(mesh);
  puddles.push({ mesh, wet: 0 });
}

function updatePuddles(dt, gloom) {
  const raining = gloom > 0.35;
  const dry = state.weather !== 'rain' && gloom < 0.2;
  for (const puddle of puddles) {
    puddle.wet = clamp(puddle.wet + (raining ? dt * 0.08 : dry ? -dt * 0.05 : 0), 0, 1);
    puddle.mesh.visible = puddle.wet > 0.02;
    if (puddle.mesh.visible) {
      puddle.mesh.material.opacity = puddle.wet;
      // A slow shiver while the rain taps the surface.
      puddle.mesh.scale.x = Math.max(0.1, puddle.mesh.scale.x + Math.sin(state.time * 0.6 + puddle.wet * 9) * dt * 0.008);
    }
  }
}

// --- Clouds -----------------------------------------------------------------

const cloudTexture = canvasTexture((g) => {
  g.fillStyle = 'rgba(226,230,236,.9)';
  [[70, 84, 34], [46, 92, 26], [96, 90, 24], [64, 72, 22], [110, 76, 18]].forEach(([x, y, r]) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  });
}, 128);
const cloudGroup = new Group();
scene.add(cloudGroup);
const clouds = [];
for (let i = 0; i < 6; i++) {
  const sprite = new Sprite(new SpriteMaterial({
    map: cloudTexture, color: 0x8a8f9a, transparent: true, opacity: 0, depthWrite: false, fog: false,
  }));
  sprite.scale.setScalar(rand(9, 16));
  sprite.renderOrder = -7;
  cloudGroup.add(sprite);
  clouds.push({ sprite, angle: rand(0, Math.PI * 2), radius: rand(17, 28), height: rand(9, 15), speed: rand(0.02, 0.05) });
}

// --- Frame update -----------------------------------------------------------

const GLOOM_TARGETS = { clear: [0, 0], rain: [1, 0], snow: [0.35, 1] };

export function updateWeather(dt) {
  if (save.autoWeather) {
    state.weatherLeft -= dt;
    if (state.weatherLeft <= 0) setWeather(rollWeather());
  }
  const [gloomTarget, flakeTarget] = GLOOM_TARGETS[state.weather] || GLOOM_TARGETS.clear;
  state.gloom = damp(state.gloom, gloomTarget, 0.55, dt);
  state.flake = damp(state.flake, flakeTarget, 0.55, dt);
  const { gloom, flake, time } = state;

  rain.visible = gloom > 0.02;
  if (rain.visible) {
    const active = Math.max(1, Math.floor(RAIN_COUNT * gloom));
    rainGeometry.setDrawRange(0, active);
    rainMaterial.opacity = 0.75 * gloom;
    for (let i = 0; i < active; i++) {
      const drop = rainDrops[i];
      let y = rainPositions[i * 3 + 1] - drop.speed * dt;
      rainPositions[i * 3] += Math.sin(time * 2 + drop.phase) * 0.35 * dt;
      if (y < FLOOR_Y + 0.02) {
        if (gloom > 0.4 && i % 9 === 0) spawnSplash(rainPositions[i * 3], rainPositions[i * 3 + 2]);
        y = rand(9, 12);
        rainPositions[i * 3] = rand(-7, 7);
        rainPositions[i * 3 + 2] = rand(-7, 7);
      }
      rainPositions[i * 3 + 1] = y;
    }
    rainGeometry.attributes.position.needsUpdate = true;
  }

  snow.visible = flake > 0.02;
  if (snow.visible) {
    const active = Math.max(1, Math.floor(SNOW_COUNT * flake));
    snowGeometry.setDrawRange(0, active);
    snowMaterial.opacity = 0.9 * flake;
    for (let i = 0; i < active; i++) {
      const fl = snowFlakes[i];
      let y = snowPositions[i * 3 + 1] - fl.speed * dt;
      snowPositions[i * 3] += Math.sin(time * 1.2 + fl.phase) * 0.4 * dt;
      if (y < FLOOR_Y + 0.02) {
        y = rand(6, 11);
        snowPositions[i * 3] = rand(-7, 7);
        snowPositions[i * 3 + 2] = rand(-7, 7);
      }
      snowPositions[i * 3 + 1] = y;
    }
    snowGeometry.attributes.position.needsUpdate = true;
  }

  for (const splash of splashes) {
    if (splash.life <= 0) continue;
    splash.life -= dt;
    const age = 1 - splash.life / splash.max;
    splash.mesh.scale.setScalar(0.6 + age * 2.6);
    splash.mesh.material.opacity = clamp(splash.life / splash.max, 0, 1) * 0.7 * gloom;
    if (splash.life <= 0) splash.mesh.visible = false;
  }

  cloudGroup.visible = gloom > 0.03;
  if (cloudGroup.visible) {
    for (const cloud of clouds) {
      cloud.angle += cloud.speed * dt;
      cloud.sprite.position.set(Math.cos(cloud.angle) * cloud.radius, cloud.height, Math.sin(cloud.angle) * cloud.radius);
      cloud.sprite.material.opacity = gloom * 0.75;
    }
  }

  updatePuddles(dt, gloom);
}
