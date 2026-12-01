// Frame pacing and stats.
//
// Resolution is a deliberate choice (High/Smooth in Settings), never an
// automatic one: resizing the WebGL drawing buffer mid-session clears it for a
// frame — which flashes the sky-blue page behind the canvas — and the automatic
// version also visibly softened the picture while you were playing.
export const coarse = matchMedia('(pointer: coarse)').matches;

export const perf = { fps: 60, ms: 16.7, ratio: 1, calls: 0, tris: 0 };

// Returns the seconds to advance the simulation by, or 0 to skip this display
// frame. Deltas come from the display's own clock, so the first frames also
// teach it the refresh rate.
//
// `idleInterval` is the minimum seconds between drawn frames while nothing is
// happening (0 = keep drawing at the display's pace). Simulating on skipped
// frames is unnecessary when he is only breathing; drawing at 30 or 20 fps for
// those stretches is most of the battery win.
let prev = 0;
let accum = 0;
let intervals = [];
let target = 0;

export function frameGate(time, idleInterval = 0) {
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
  if (accum < Math.max(target, idleInterval)) return 0;
  const dt = accum;
  accum = 0;
  return dt;
}

export function updatePerf(dt, renderer) {
  perf.fps = Math.round(1 / Math.max(dt, 0.001));
  perf.ms = dt * 1000;
  perf.ratio = renderer.getPixelRatio();
  perf.calls = renderer.info.render.calls;
  perf.tris = renderer.info.render.triangles;
}
