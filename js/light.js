// ---------------------------------------------------------------------------
// Connection light of the floating channel window.
//  - { color, ms }: blinks in that colour for ms, then returns to the steady colour
//  - { color }: stays that colour (steady) until the next light command
// ---------------------------------------------------------------------------

import { dom } from './dom.js';
import { cancelLater, later } from './timers.js';

export const LIGHT_COLORS = ['green', 'yellow', 'red'];

let timer = null;
let steady = 'green';

function paint(color, blink) {
  const el = dom.teamWindow;
  if (!el) return;
  if (color === 'green') delete el.dataset.light;
  else el.dataset.light = color;
  el.classList.remove('light-blink');
  if (blink) {
    void el.offsetWidth; // restart the blink animation
    el.classList.add('light-blink');
  }
}

export function flashLight(light) {
  if (!light) return;
  const color = LIGHT_COLORS.includes(light.color) ? light.color : 'green';
  cancelLater(timer);
  timer = null;
  if (Number.isFinite(light.ms) && light.ms > 0) {
    paint(color, true);
    timer = later(() => { timer = null; paint(steady, false); }, light.ms);
  } else {
    steady = color;
    paint(color, false);
  }
}

export function clearLight() {
  cancelLater(timer);
  timer = null;
  steady = 'green';
  paint('green', false);
}
