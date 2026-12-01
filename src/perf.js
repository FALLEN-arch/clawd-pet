// Frame stats.
//
// The loop draws every display frame. There used to be a pacing gate (a 30 fps
// idle floor and a cap for very fast panels), but device feedback was that the
// idle frame rate read as a stuttering, slow game; smoothness wins. Resolution
// is still a deliberate choice (High/Smooth/Potato in Settings), never an
// automatic one: resizing the WebGL drawing buffer mid-session clears it for a
// frame — which flashes the sky-blue page behind the canvas — and the automatic
// version also visibly softened the picture while you were playing.
export const coarse = matchMedia('(pointer: coarse)').matches;

export const perf = { fps: 60, ms: 16.7, ratio: 1, calls: 0, tris: 0 };

export function updatePerf(dt, renderer) {
  perf.fps = Math.round(1 / Math.max(dt, 0.001));
  perf.ms = dt * 1000;
  perf.ratio = renderer.getPixelRatio();
  perf.calls = renderer.info.render.calls;
  perf.tris = renderer.info.render.triangles;
}
