// Frame pacing and adaptive resolution.
//
// The art does not change here: on phones we start below the capped device
// pixel ratio and step the render scale up or down until frames fit the budget.
// A 120 Hz panel is paced to ~60 fps; 144 Hz to ~72.
export const coarse = matchMedia('(pointer: coarse)').matches;

const BASE = Math.min(devicePixelRatio, 2);
const MIN = 0.55;
const MAX = 1;
let scale = coarse ? 0.8 : 1;

export const perf = { fps: 60, ms: 16.7, scale, calls: 0, tris: 0 };

export const pixelRatio = () => BASE * scale;

// Returns the seconds to advance the simulation by, or 0 to skip this display
// frame. Deltas come from the display's own clock, so the first frames also
// teach it the refresh rate.
let prev = 0;
let accum = 0;
let intervals = [];
let target = 0;

export function frameGate(time) {
  const t = time / 1000;
  if (!prev) {
    prev = t;
    return 0;
  }
  const delta = Math.min(t - prev, 0.1);
  prev = t;
  if (intervals) {
    intervals.push(delta);
    if (intervals.length === 30) {
      intervals.sort((a, b) => a - b);
      // Only throttle panels faster than ~105 Hz; 90 Hz would otherwise be
      // forced into a 45 fps cadence, which is worse than running it full.
      target = intervals[15] < 0.0095 ? 1 / 72 : 0;
      intervals = null;
    }
  }
  accum += delta;
  if (accum < target) return 0;
  const dt = accum;
  accum = 0;
  return dt;
}

let frames = 0;
let spent = 0;
let cooldown = 0;

export function updatePerf(dt, renderer) {
  frames++;
  spent += dt;
  perf.fps = Math.round(1 / Math.max(dt, 0.001));
  perf.ms = dt * 1000;
  perf.calls = renderer.info.render.calls;
  perf.tris = renderer.info.render.triangles;
  cooldown -= dt;
  if (spent < 1.5 || cooldown > 0) return;

  const average = spent / frames;
  spent = 0;
  frames = 0;
  const before = scale;
  if (average > 0.021 && scale > MIN) scale = Math.max(MIN, scale - 0.1);
  else if (average < 0.0175 && scale < MAX) scale = Math.min(MAX, scale + 0.05);
  if (scale === before) return;

  // A resize clears the buffer for one frame; only pay it when it matters and
  // then wait long enough for the new scale to show up in the average.
  cooldown = 2.5;
  renderer.setPixelRatio(pixelRatio());
  perf.scale = scale;
}
