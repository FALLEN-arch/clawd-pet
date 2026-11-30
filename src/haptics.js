// Haptic feedback for touch devices.
// Silently does nothing where the API is missing (desktop) or the player turned it off.
import { save } from './state.js';

export function haptic(pattern) {
  if (!save.haptics || document.hidden) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}
