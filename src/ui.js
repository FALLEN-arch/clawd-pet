// The HUD, speech bubble, bottom sheets and photo-mode controls.
import { ACESFilmicToneMapping, Vector3, WebGLRenderer } from 'three';
import { sfx, unlockAudio } from './audio.js';
import { dismissButterfly, enterPhotoMode, giveTreat, hop, noteActivity, startDance, wake } from './behavior.js';
import { debugLog, debugLoggingAvailable, startDebugLog, stopDebugLog } from './debuglog.js';
import { haptic } from './haptics.js';
import { BODY_HEIGHT, body, LEG_LENGTH, wearFace, wearHand, wearHat, worldPoint } from './clawd.js';
import { buildFace, buildHat, buildHandItem, drawOutfitThumbnail, FACE_LINES, FACES, HAND_LINES, HANDS, HAT_LINES, HATS } from './outfits.js';
import { spawnHearts, spawnSprite, starTexture } from './particles.js';
import { perf } from './perf.js';
import { closePhoto, photoIsOpen } from './photo.js';
import {
  bondToNext, clamp, currentHour, damp, daysTogether, friendshipLevel, friendshipTitle, levelProgress,
  pick, rand, save, state, writeSave,
} from './state.js';
import { onWeatherChange, setWeather, WEATHERS } from './weather.js';
import { applyQuality, camera } from './world.js';

const $ = (id) => document.getElementById(id);
const bubble = $('bubble');
const moodText = $('mood');
const moodFill = $('fill');
const scrim = $('scrim');
const autoTimeButton = $('autoTime');
const timeSlider = $('timeSlider');
const timeLabel = $('timeLabel');
const autoWeatherButton = $('autoWeather');
const soundButton = $('soundBtn');
const hapticsButton = $('hapticsBtn');
const perfButton = $('perfBtn');
const qualityButton = $('qualityBtn');
const logButton = $('logBtn');
const motionButton = $('motionBtn');
const perfBox = $('perf');
const bubbleAnchor = new Vector3();
const viewCenter = new Vector3();
const hud = document.querySelector('.hud');

let hintDismissed = false;
let clockText = '';
let bubbleWidth = 0;
let bubbleHeight = 0;
let cardRect = null;
let cardRectAt = -9;
let moodWidth = '';
let perfTextAt = 0;
let widgetAt = -1e9;
let widgetMood = '';

// The status card is fixed; re-measuring it every frame forces a layout flush
// in the middle of the render loop. Cache it and refresh only occasionally.
function cardBounds() {
  if (!cardRect || state.time - cardRectAt > 0.75) {
    const rect = hud.getBoundingClientRect();
    cardRect = { right: rect.right, bottom: rect.bottom };
    cardRectAt = state.time;
  }
  return cardRect;
}

addEventListener('resize', () => (cardRect = null));

export function say(text, seconds = 1.4) {
  debugLog('SAY', text);
  bubble.textContent = text;
  bubble.classList.add('show');
  bubbleWidth = bubble.offsetWidth;
  bubbleHeight = bubble.offsetHeight;
  state.bubbleLeft = seconds;
  state.bubbleAge = 0;
  state.saidAt = state.time;
}

function refreshStats() {
  $('statTxt').textContent = `♥ ${save.pets} · boops ${save.boops} · 🍪 ${save.treats}`;
  $('lvl').textContent = 'lvl ' + friendshipLevel();
  const level = friendshipLevel();
  $('bondTitle').textContent = friendshipTitle();
  $('bondLine').textContent = `lvl ${level} · ${bondToNext()} bond to lvl ${level + 1}`;
  $('bondLvl').textContent = 'lvl ' + level;
  $('bondDays').textContent = String(daysTogether());
  $('bondFill').style.width = (levelProgress() * 100).toFixed(1) + '%';
}

// The home-screen widget lives in the shell's SharedPreferences. Push only when
// the mood actually changes or on a slow heartbeat; this loop runs at 60 fps.
function pushWidget(force = false) {
  const bridge = globalThis.ClawdAndroid;
  if (!bridge || typeof bridge.updateWidget !== 'function') return;
  const mood = currentMood();
  if (!force && mood === widgetMood && state.time - widgetAt < 30) return;
  if (!force && state.time - widgetAt < 4) return;
  widgetMood = mood;
  widgetAt = state.time;
  try {
    bridge.updateWidget(mood, Math.round(state.happiness), friendshipLevel(), daysTogether());
  } catch {}
}

// Called when the app goes to the background, so the home screen is already
// current if it is killed instead of resumed.
export function flushWidget() {
  pushWidget(true);
}

export function persist() {
  writeSave();
  refreshStats();
}

export function dismissHint() {
  if (hintDismissed) return;
  hintDismissed = true;
  setTimeout(() => $('hint').classList.add('gone'), 3000);
}

export const formatHour = (hour) => {
  hour = ((hour % 24) + 24) % 24;
  const hours = Math.floor(hour);
  const minutes = Math.floor((hour - hours) * 60);
  return String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0');
};

let focusBeforeSheet = null;
let openedSheet = null;

function openSheet(id) {
  noteActivity();
  closeSheets();
  focusBeforeSheet = document.activeElement;
  const sheet = (openedSheet = $(id));
  sheet.classList.add('open');
  sheet.inert = false;
  scrim.classList.add('show');
  sheet.querySelector('[data-close]').focus({ preventScroll: true });
}

function closeSheets() {
  const wasOpen = scrim.classList.contains('show');
  openedSheet = null;
  document.querySelectorAll('.sheet').forEach((sheet) => {
    sheet.classList.remove('open');
    sheet.inert = true;
  });
  scrim.classList.remove('show');
  if (wasOpen && focusBeforeSheet) focusBeforeSheet.focus({ preventScroll: true });
  return wasOpen;
}

function selectChip(container, id) {
  container.querySelectorAll('.chip').forEach((chip) => chip.classList.toggle('sel', chip.dataset.id === id));
}

function makeChips(container, items, selected, onPick) {
  container.innerHTML = '';
  items.forEach(([id, label, icon]) => {
    const chip = document.createElement('button');
    chip.className = 'chip' + (id === selected ? ' sel' : '');
    chip.dataset.id = id;
    chip.innerHTML = `<b>${icon}</b>${label}`;
    chip.addEventListener('click', () => {
      selectChip(container, id);
      onPick(id);
    });
    container.appendChild(chip);
  });
}

let thumbnailsDrawn = false;

// Swaps the wardrobe's emoji for renders of the real items, the first time it opens.
// A short-lived second renderer leaves the game's canvas untouched. If it fails, the emoji stay.
function drawWardrobeThumbnails() {
  if (thumbnailsDrawn) return;
  thumbnailsDrawn = true;
  let thumbRenderer;
  try {
    thumbRenderer = new WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return;
  }
  thumbRenderer.setSize(132, 132, false);
  thumbRenderer.toneMapping = ACESFilmicToneMapping;
  const draw = (containerId, build) => {
    $(containerId).querySelectorAll('.chip').forEach((chip) => {
      if (chip.dataset.id === 'none') return;
      const target = document.createElement('canvas');
      target.width = target.height = 132;
      drawOutfitThumbnail(thumbRenderer, build(chip.dataset.id), target);
      chip.querySelector('b').replaceChildren(target);
    });
  };
  draw('hatChips', buildHat);
  draw('faceChips', buildFace);
  draw('handChips', buildHandItem);
  thumbRenderer.dispose();
  thumbRenderer.forceContextLoss();
}

function reactToOutfit(line) {
  noteActivity();
  wake();
  hop(4.5);
  sfx.wear();
  say(line, 1.8);
  spawnSprite(starTexture, worldPoint(rand(-0.6, 0.6), BODY_HEIGHT + 0.5, 0.3), { size: 0.3, life: 0.8 });
  spawnSprite(starTexture, worldPoint(rand(-0.6, 0.6), BODY_HEIGHT + 0.4, 0.3), { size: 0.24, life: 0.8 });
}

function chooseHat(id, quiet) {
  if (state.butterfly && state.butterfly.mode === 'landed') dismissButterfly();
  save.hat = id;
  wearHat(id);
  persist();
  if (!quiet) reactToOutfit(HAT_LINES[id]);
}

function chooseFace(id, quiet) {
  save.face = id;
  wearFace(id);
  persist();
  if (!quiet) reactToOutfit(FACE_LINES[id]);
}

function chooseHand(id, quiet) {
  save.hand = id;
  wearHand(id);
  persist();
  if (!quiet) {
    reactToOutfit(HAND_LINES[id]);
    if (id === 'saber') {
      // A little ignition flourish after the outfit sparkle settles.
      setTimeout(() => {
        sfx.saber();
        spawnSprite(starTexture, worldPoint(0.75, 0.6, 0.3), { size: 0.22, life: 0.5 });
        spawnSprite(starTexture, worldPoint(0.75, 0.45, 0.3), { size: 0.16, life: 0.4 });
      }, 350);
    } else if (id === 'balloon') {
      setTimeout(() => sfx.boop(), 350);
    } else if (id === 'mug') {
      setTimeout(() => sfx.munch(), 400);
    }
  }
}

function setToggle(button, on, labels) {
  button.textContent = on ? labels[0] : labels[1];
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', String(on));
}

function syncSoundButton() {
  setToggle(soundButton, save.sound, ['On', 'Off']);
}

function syncHapticsButton() {
  setToggle(hapticsButton, save.haptics, ['On', 'Off']);
}

function syncPerfButton() {
  setToggle(perfButton, save.showPerf, ['On', 'Off']);
  perfBox.classList.toggle('show', save.showPerf);
}

// High → Smooth → Potato → High. The stored 'balanced' key predates the
// display name and is kept so existing saves keep their choice.
const QUALITY_ORDER = ['high', 'balanced', 'potato'];
const QUALITY_LABELS = { high: 'High', balanced: 'Smooth', potato: 'Potato' };

function syncQualityButton() {
  const label = QUALITY_LABELS[save.quality] || QUALITY_LABELS.high;
  qualityButton.textContent = label;
  qualityButton.setAttribute('aria-label', `Quality: ${label}. Tap to switch.`);
}

function syncLogButton() {
  setToggle(logButton, save.debugLog, ['Stop', 'Start']);
}

export function syncTimeControls() {
  setToggle(autoTimeButton, state.autoTime, ['Auto', 'Manual']);
  timeSlider.value = currentHour();
  timeLabel.textContent = formatHour(currentHour());
}

export function syncWeatherControls() {
  setToggle(autoWeatherButton, save.autoWeather, ['Auto', 'Manual']);
  if (save.autoWeather) selectChip($('weatherChips'), null);
  else selectChip($('weatherChips'), save.weather);
}

export function setMotionStatus(text) {
  $('motionStatus').textContent = text || (state.motionSeen ? 'Listening. Shake your phone!' : '');
  motionButton.textContent = state.motionSeen ? 'Listening' : 'Enable';
  motionButton.classList.toggle('on', state.motionSeen);
}

async function requestMotion() {
  setMotionStatus('Listening…');
  try {
    // iOS asks for permission first. Other browsers just start sending motion events.
    const ask = window.DeviceMotionEvent && DeviceMotionEvent.requestPermission;
    if (ask && (await DeviceMotionEvent.requestPermission()) !== 'granted') {
      setMotionStatus('Permission denied');
      return;
    }
  } catch {
    setMotionStatus('Motion sensors are blocked here');
    return;
  }
  setTimeout(() => setMotionStatus(state.motionSeen ? null : 'No motion sensor found on this device'), 1500);
}

const POSES = [
  ['none', 'Natural', '🙂'],
  ['smile', 'Smile', '😊'],
  ['wave', 'Wave', '👋'],
  ['love', 'Love', '😍'],
  ['sleepy', 'Sleepy', '😴'],
  ['dizzy', 'Dizzy', '😵‍💫'],
  ['jump', 'Jump!', '🦘'],
];

const FRAMES = [
  ['polaroid', 'Polaroid', '🖼️'],
  ['retro', 'Retro', '💾'],
  ['clean', 'Clean', '⬜'],
];

function setPhotoLayer(on) {
  document.body.classList.toggle('photo', on);
  $('photoUI').inert = !on;
  document.querySelector('.controls').inert = on;
}

function exitPhotoMode() {
  setPhotoLayer(false);
  state.photoMode = false;
  state.jumpPhotoArmed = false;
  state.pose = 'none';
  selectChip($('poseChips'), 'none');
}

function onEscape() {
  if (photoIsOpen()) closePhoto();
  else if (closeSheets()) return;
  else if (state.photoMode) exitPhotoMode();
}

export function initUI() {
  refreshStats();
  scrim.addEventListener('click', closeSheets);
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', closeSheets));
  $('treatBtn').addEventListener('click', giveTreat);
  $('danceBtn').addEventListener('click', startDance);
  $('wearBtn').addEventListener('click', () => {
    unlockAudio();
    drawWardrobeThumbnails();
    openSheet('wearSheet');
  });
  $('moreBtn').addEventListener('click', () => {
    unlockAudio();
    openSheet('moreSheet');
  });

  makeChips($('hatChips'), HATS, save.hat, (id) => chooseHat(id));
  makeChips($('faceChips'), FACES, save.face, (id) => chooseFace(id));
  makeChips($('handChips'), HANDS, save.hand, (id) => chooseHand(id));
  $('randomFit').addEventListener('click', () => {
    const hat = pick(HATS.slice(1))[0];
    const face = pick(FACES)[0];
    const hand = pick(HANDS)[0];
    chooseHat(hat, true);
    chooseFace(face, true);
    chooseHand(hand, true);
    selectChip($('hatChips'), hat);
    selectChip($('faceChips'), face);
    selectChip($('handChips'), hand);
    reactToOutfit(pick(['is this me?', 'i picked none of this', 'how do i look?', 'very rug-appropriate ✨']));
  });

  syncSoundButton();
  soundButton.addEventListener('click', () => {
    save.sound = !save.sound;
    syncSoundButton();
    persist();
    if (save.sound) {
      unlockAudio();
      sfx.hi();
    }
  });
  syncHapticsButton();
  hapticsButton.addEventListener('click', () => {
    save.haptics = !save.haptics;
    syncHapticsButton();
    persist();
    haptic(25);
  });
  syncQualityButton();
  qualityButton.addEventListener('click', () => {
    const next = QUALITY_ORDER.indexOf(save.quality) + 1;
    save.quality = QUALITY_ORDER[next] || QUALITY_ORDER[0];
    syncQualityButton();
    applyQuality();
    persist();
    haptic(15);
  });
  syncPerfButton();
  perfButton.addEventListener('click', () => {
    save.showPerf = !save.showPerf;
    syncPerfButton();
    persist();
  });
  // The log writes into the Android shell's Downloads folder, so the option only
  // makes sense there; a browser hides the section.
  $('debugLogSection').hidden = !debugLoggingAvailable();
  syncLogButton();
  logButton.addEventListener('click', () => {
    save.debugLog = !save.debugLog;
    if (save.debugLog) startDebugLog();
    else stopDebugLog();
    syncLogButton();
    persist();
    haptic(15);
  });

  makeChips($('weatherChips'), WEATHERS, save.autoWeather ? null : save.weather, (id) => {
    if (save.autoWeather) {
      save.autoWeather = false;
      syncWeatherControls();
    }
    setWeather(id);
    selectChip($('weatherChips'), id);
  });
  syncWeatherControls();
  autoWeatherButton.addEventListener('click', () => {
    save.autoWeather = !save.autoWeather;
    syncWeatherControls();
    persist();
    if (!save.autoWeather) setWeather(save.weather);
  });
  onWeatherChange(({ line }) => {
    if (state.photoMode) return;
    noteActivity();
    wake();
    say(line, 1.8);
    sfx.chime();
  });

  autoTimeButton.addEventListener('click', () => {
    state.autoTime = !state.autoTime;
    if (!state.autoTime) state.manualHour = parseFloat(timeSlider.value);
    syncTimeControls();
  });
  timeSlider.addEventListener('input', () => {
    state.autoTime = false;
    state.manualHour = parseFloat(timeSlider.value);
    syncTimeControls();
  });
  syncTimeControls();

  setMotionStatus();
  $('motionBtn').addEventListener('click', requestMotion);

  makeChips($('poseChips'), POSES, 'none', (id) => {
    noteActivity();
    if (id === 'jump') {
      selectChip($('poseChips'), state.pose);
      if (hop(8.5)) {
        state.jumpPhotoArmed = true;
        sfx.hop();
      }
      return;
    }
    state.pose = id;
    if (id === 'love') spawnHearts(3, worldPoint(0, BODY_HEIGHT + 0.2, 0.2));
    if (id === 'wave') sfx.hi();
  });
  makeChips($('frameChips'), FRAMES, state.frame, (id) => {
    state.frame = id;
    $('guide').classList.toggle('show', id === 'polaroid');
  });
  $('guide').classList.toggle('show', state.frame === 'polaroid');
  $('photoBtn').addEventListener('click', () => {
    closeSheets();
    setPhotoLayer(true);
    enterPhotoMode();
  });
  $('exitPhoto').addEventListener('click', exitPhotoMode);
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') onEscape();
  });
}

function currentMood() {
  const { butterfly, clingy, flake, gloom, happiness, isNight, mode } = state;
  if (mode === 'sleep') return isNight ? 'sound asleep 🌙' : 'snoozing 💤';
  if (state.sulking) return 'sulking 😤 (pet him?)';
  if (mode === 'dance') return 'vibing 🎶';
  if (mode === 'eat' || state.cookie) return 'cookie time 🍪';
  if (mode === 'spin') return 'grumpy 😤';
  if (mode === 'dizzy') return 'dizzy 😵‍💫';
  if (mode === 'chase') return butterfly && butterfly.mode === 'landed' ? 'made a friend 🦋' : 'chasing a butterfly 🦋';
  if (mode === 'trip') return state.tripFell ? 'embarrassed 🫣' : 'on a little walk 🐾';
  if (mode === 'sneeze') return 'sniffly 🤧';
  if (mode === 'stargaze') return 'stargazing ✨';
  if (mode === 'yawn') return 'sleepy 🥱';
  if (state.carried) return 'up in the air ☁️';
  if (state.time < state.playUntil) return 'playing ball ⚽';
  if (state.tickle > 0.3) return 'giggly 🤭';
  if (state.purr > 0.3) return 'loving the pets ✨';
  if (state.walking) return 'on a stroll 🐾';
  if (clingy) return state.pointerType === 'mouse' ? 'clingy 🧡 follows you' : 'clingy 🧡';
  const umbrellaUp = save.hand === 'umbrella' && gloom > 0.5;
  if (gloom > 0.5 && flake < 0.5) return umbrellaUp ? 'comfy under the umbrella ☂️' : 'dodging the rain 🌧';
  if (flake > 0.5) return 'snow day!! ⛄';
  if (happiness > 55) return isNight ? 'cozy 🌙' : 'content ☺';
  if (happiness > 25) return isNight ? 'a bit sleepy' : 'just chillin';
  return 'kinda lonely… pet me?';
}

const hatHeight = () => (save.hat === 'wizard' ? 1.1 : save.hat === 'party' ? 0.6 : save.hat === 'none' ? 0 : 0.4);

// While a sheet is open, slide the view up so Clawd sits in the strip between the status card and
// the sheet. Otherwise, on a phone, the wardrobe covers the very outfit being tried on.
const screenY = (y) => (-body.localToWorld(viewCenter.set(0, y, 0)).project(camera).y * 0.5 + 0.5) * innerHeight;

export function updateViewShift(dt) {
  const prevZoom = camera.zoom;
  let shift = 0;
  let zoom = 1;
  if (openedSheet) {
    const top = hud.getBoundingClientRect().bottom;
    const bottom = innerHeight - openedSheet.offsetHeight;
    const feet = screenY(-LEG_LENGTH);
    const head = screenY(BODY_HEIGHT + 0.25 + hatHeight());
    // If he is taller than the gap, zoom out until he fits. His screen height scales with zoom.
    zoom = clamp((camera.zoom * (bottom - top) * 0.9) / Math.max(1, feet - head), 0.5, 1);
    shift = Math.max(0, (feet + head) / 2 + state.viewShift - (top + bottom) / 2);
  }
  state.viewShift = state.calm ? shift : damp(state.viewShift, shift, 8, dt);
  camera.zoom = state.calm ? zoom : damp(camera.zoom, zoom, 8, dt);
  if (state.viewShift > 0.5) camera.setViewOffset(innerWidth, innerHeight, 0, state.viewShift, innerWidth, innerHeight);
  else if (camera.view) camera.clearViewOffset();
  // Only rebuild the projection when the zoom actually moved; setViewOffset and
  // its clear already rebuild it themselves.
  if (camera.zoom !== prevZoom) camera.updateProjectionMatrix();
}

export function updateHud(dt, hour) {
  state.bubbleLeft -= dt;
  if (state.bubbleLeft <= 0) bubble.classList.remove('show');
  // Nothing to position while the bubble is hidden; skip the projection and
  // the style write entirely.
  if (state.bubbleLeft > 0) {
    bubbleAnchor.set(0, BODY_HEIGHT + 0.55 + hatHeight(), 0);
    body.localToWorld(bubbleAnchor);
    bubbleAnchor.project(camera);
    const pop = 1 + Math.max(0, 0.15 - state.bubbleAge) * 2;
    const margin = 8;
    const x = clamp((bubbleAnchor.x * 0.5 + 0.5) * innerWidth, bubbleWidth / 2 + margin, innerWidth - bubbleWidth / 2 - margin);
    let y = Math.max((-bubbleAnchor.y * 0.5 + 0.5) * innerHeight, bubbleHeight + margin);
    // Keep clear of the status card when the bubble would sit across it.
    const card = cardBounds();
    if (!state.photoMode && x - bubbleWidth / 2 < card.right + margin) y = Math.max(y, card.bottom + margin + bubbleHeight);
    bubble.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%) scale(${pop})`;
  }

  const mood = currentMood();
  if (moodText.textContent !== mood) {
    moodText.textContent = mood;
    pushWidget();
  } else if (state.time - widgetAt > 30) {
    pushWidget();
  }
  const width = state.happiness.toFixed(1) + '%';
  if (width !== moodWidth) {
    moodWidth = width;
    moodFill.style.width = width;
  }

  const icon = state.day > 0.75 ? '☀️ ' : state.night > 0.75 ? '🌙 ' : hour < 12 ? '🌅 ' : '🌇 ';
  const clock = icon + formatHour(hour);
  if (clock !== clockText) {
    clockText = clock;
    $('clock').textContent = clock;
    if (state.autoTime) {
      timeLabel.textContent = formatHour(hour);
      timeSlider.value = hour;
    }
  }

  if (save.showPerf && state.time - perfTextAt > 0.4) {
    perfTextAt = state.time;
    perfBox.textContent = `${perf.fps} fps · ${perf.ms.toFixed(1)} ms · ${perf.ratio.toFixed(2)}x · ${perf.calls} calls`;
  }
}
