// ---------------------------------------------------------------------------
// Pausable timers, reading pace, and typing/reading timing helpers
// ---------------------------------------------------------------------------

import {
  DRAFT_CHAR,
  ERASE_CHAR,
  ERASE_PAUSE,
  PACE_KEY,
  TYPING_MIN,
  TYPING_START,
  USER_SPEEDS,
} from './config.js';
import { plainText } from './dom.js';

const pausable = new Map(); // id -> { fn, due, left, native }
let nextLaterId = 1;
let timers = [];
let runId = 0;

let userSpeed = 1;
let adminSpeed = 1;
let userPaused = false;
let paused = document.hidden;

// Load saved user speed (0.8x, 1x or 1.5x)
try {
  const saved = JSON.parse(localStorage.getItem(PACE_KEY));
  if (saved && USER_SPEEDS.includes(saved.speed)) userSpeed = saved.speed;
} catch (e) { /* storage unavailable or corrupt */ }

function savePace() {
  try {
    localStorage.setItem(PACE_KEY, JSON.stringify({ speed: userSpeed }));
  } catch (e) { /* storage unavailable */ }
}

export function getEffectiveSpeed() {
  return adminSpeed > 1 ? adminSpeed : userSpeed;
}

export function getUserSpeed() {
  return userSpeed;
}

export function setUserSpeed(speed) {
  if (!USER_SPEEDS.includes(speed)) return;
  const before = getEffectiveSpeed();
  userSpeed = speed;
  savePace();
  speedChanged(before);
}

export function setAdminSpeed(speed) {
  const before = getEffectiveSpeed();
  adminSpeed = speed;
  speedChanged(before);
}

// Pending timers stretch or shrink to the new pace, and whatever runs on its
// own clock (the map of the finale) hears about it
function speedChanged(before) {
  const after = getEffectiveSpeed();
  if (before === after) return;
  rescaleLater(before / after);
  document.dispatchEvent(new Event('pace-change'));
}

export function isUserPaused() {
  return userPaused;
}

// The last scene (the CLI) cannot be paused
export function setUserPaused(next) {
  if (next && document.body.classList.contains('cli-session')) return;
  userPaused = Boolean(next);
  syncPause();
  document.dispatchEvent(new Event('pace-change'));
}

function syncPause() {
  const shouldPause = document.hidden || userPaused;
  if (shouldPause === paused) return;
  paused = shouldPause;
  pausable.forEach((entry, id) => {
    if (paused) {
      clearTimeout(entry.native);
      entry.left = Math.max(0, entry.due - performance.now());
    } else {
      armLater(id, entry);
    }
  });
}

function armLater(id, entry) {
  entry.due = performance.now() + entry.left;
  entry.native = setTimeout(() => {
    pausable.delete(id);
    entry.fn();
  }, entry.left);
}

export function later(fn, ms = 0) {
  const id = nextLaterId++;
  const entry = { fn, due: 0, left: Math.max(0, ms) / getEffectiveSpeed(), native: null };
  pausable.set(id, entry);
  if (!paused) armLater(id, entry);
  return id;
}

export function cancelLater(id) {
  const entry = pausable.get(id);
  if (!entry) return;
  clearTimeout(entry.native);
  pausable.delete(id);
}

export function rescaleLater(factor) {
  pausable.forEach((entry, id) => {
    if (paused) {
      entry.left *= factor;
      return;
    }
    clearTimeout(entry.native);
    entry.left = Math.max(0, entry.due - performance.now()) * factor;
    armLater(id, entry);
  });
}

document.addEventListener('visibilitychange', syncPause);

// ---- run-scoped timers ----------------------------------------------------

export function getRunId() {
  return runId;
}

export function bumpRunId() {
  runId++;
  return runId;
}

export function schedule(fn, ms) {
  const myRun = runId;
  timers.push(later(() => {
    if (myRun === runId) fn();
  }, ms));
}

export function cancelTimers() {
  timers.forEach(cancelLater);
  timers = [];
}

// ---- typing & reading timing ----------------------------------------------

export function messageWait(message, mean = false) {
  if (message.typing) return message.typing.reduce((sum, [quiet, typing]) => sum + quiet + typing, 0);
  if (message.delay !== undefined) return message.delay;
  const text = plainText(message.message);
  return mean ? meanTypingDelay(text) : typingDelay(text);
}

// When "is typing" shows before a line: [[from, to], ...] in ms from the start
// of its wait. The script's [escribiendo] gives the cycles (silence, typing);
// otherwise it appears at TYPING_START of the wait and lasts until the line.
export function typingSpans(message, wait = messageWait(message)) {
  if (message.typing) {
    let t = 0;
    return message.typing.map(([quiet, typing]) => [t += quiet, t += typing]);
  }
  return wait >= TYPING_MIN ? [[wait * TYPING_START, wait]] : [];
}

// Show the indicator through each span; hide it in the silences between them.
// The last span runs into the line, whose arrival clears it.
export function scheduleTyping(spans, at, show, hide, plan = schedule) {
  spans.forEach(([from, to], i) => {
    plan(show, at + from);
    if (i < spans.length - 1) plan(hide, at + to);
  });
}

// Pause before the agent starts typing a line: the script's [espera] in full,
// or a fraction of the estimated typing time (capped) when there is none
export function leadTime(message) {
  if (message.delay !== undefined) return message.delay;
  return Math.min(messageWait(message) * TYPING_START, 1200);
}

// Time to read a line already on screen (about 250 words a minute)
export function readingTime(text) {
  const words = text.trim().split(/\s+/).length;
  return Math.max(1200, Math.min(9000, words * 240));
}

export function meanTypingDelay(text) {
  const wordsPerSecond = 1.5;
  const inter = 1.5;
  const words = text.split(' ').length;
  return (inter + words) * (1 / wordsPerSecond) * 1000;
}

export function typingDelay(text) {
  const mean = meanTypingDelay(text);
  return randomNormal(mean, mean / 10);
}

// Normally distributed random number (Box-Muller)
export function randomNormal(mean, sd) {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return Math.round(mean + z * sd);
}

// Pause before typing the next character: a little irregular, with a breath
// after punctuation
export function keystrokeDelay(text, count) {
  const pause = /[.,;:?!]/.test(text[count - 1]) ? 180 : 0;
  return Math.max(15, randomNormal(DRAFT_CHAR, DRAFT_CHAR / 3)) + pause;
}

// Write text letter by letter through set(value), then call done
export function typeText(set, text, done, count = 1) {
  set(text.slice(0, count));
  if (count >= text.length) {
    done();
    return;
  }
  schedule(() => typeText(set, text, done, count + 1), keystrokeDelay(text, count));
}

// After a hesitation, delete it letter by letter, down to its first `to` characters
export function eraseText(set, text, done, to = 0) {
  const step = count => {
    set(text.slice(0, count));
    if (count <= to) {
      done();
      return;
    }
    schedule(() => step(count - 1), Math.max(12, randomNormal(ERASE_CHAR, ERASE_CHAR / 4)));
  };
  schedule(() => step(Math.max(to, text.length - 1)), ERASE_PAUSE);
}

// What a [borrar] line leaves in the box: the text before its $ in the script
export function keptText(step) {
  return typeof step.keep === 'string' ? plainText(step.keep) : '';
}

// Type a line into a box that may still hold what a [borrar] left: carry on
// from it when the line starts the same way, otherwise delete it first
export function typeOver(set, current, text, done) {
  if (!current || text.startsWith(current)) typeText(set, text, done, current.length + 1);
  else eraseText(set, current, () => typeText(set, text, done));
}
