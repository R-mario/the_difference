// ---------------------------------------------------------------------------
// Login screen and intro transition
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  HOLD_MS,
  LANGS,
} from './config.js';
import {
  createEm,
  dom,
  formatTime,
} from './dom.js';
import {
  appendMessage,
  showTyping,
} from './messages.js';
import { stopRun } from './chats.js';
import {
  langProgress,
  loadStory,
  saveState,
  state,
  ui,
  version,
} from './state.js';
import {
  bumpRunId,
  cancelTimers,
  schedule,
} from './timers.js';

let onApplyVersion = () => {};
let onStartSession = () => {};

export function initLogin({ applyVersion, startSession }) {
  onApplyVersion = applyVersion;
  onStartSession = startSession;
}

function onVersionChange(event) {
  const code = event.target.value;
  if (!Object.hasOwn(LANGS, code) || state.loggedIn) return;
  const input = document.getElementById('login-input');
  const draft = input ? input.value : '';
  state.lang = code;
  saveState();
  onApplyVersion();
  renderLogin({ draft, instant: true });
  document.getElementById('language-select').focus();
}

export function renderLogin({ draft = '', instant = false } = {}) {
  bumpRunId();
  cancelTimers();
  const fragment = document.getElementById('login-template').content.cloneNode(true);
  const t = ui();
  const card = fragment.querySelector('.login-container');
  const thread = fragment.querySelector('.login-thread');
  fragment.querySelector('.login-brand').textContent = version().title;
  const [creditBefore, creditTitle, creditAfter] = t.credit;
  const credit = fragment.querySelector('.login-credit');
  credit.append(creditBefore, createEm(creditTitle), creditAfter);
  fragment.querySelector('.login-title').textContent = t.loginTitle;
  const clock = fragment.querySelector('.login-clock');
  clock.textContent = formatTime(CLOCK_START);
  clock.dateTime = clock.textContent;

  const select = fragment.querySelector('#language-select');
  select.value = state.lang;
  select.setAttribute('aria-label', t.language);
  select.addEventListener('change', onVersionChange);

  const action = version().agent ? setupHold(fragment) : setupReply(fragment, draft);
  action.hidden = false;
  dom.log.replaceChildren(fragment);

  const arrive = () => {
    appendMessage({ sender: 'z', message: '???' }, CLOCK_START, thread);
    card.classList.remove('awaiting');
  };
  if (instant) {
    arrive();
    return;
  }
  schedule(() => showTyping('z', thread), 700);
  schedule(() => {
    arrive();
    window.Sound.message('z');
  }, 2100);
}

function setupReply(fragment, draft) {
  const t = ui();
  const form = fragment.querySelector('#login-form');
  const input = form.querySelector('#login-input');
  const send = form.querySelector('.login-send');
  input.placeholder = t.reply;
  input.setAttribute('aria-label', t.reply);
  input.value = draft;
  send.setAttribute('aria-label', t.send);
  send.title = t.send;
  const sync = () => { send.disabled = input.value.trim() === ''; };
  sync();
  input.addEventListener('input', sync);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (text) startIntro({ sender: 'i', message: text });
  });
  return form;
}

const GLYPHS = '0123456789ABCDEF#$%&*+<>/=?';
const glyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

function setupHold(fragment) {
  const t = ui();
  const wrap = fragment.querySelector('.login-hold-wrap');
  const button = wrap.querySelector('#login-hold');
  const lockedEl = button.querySelector('.login-hold-locked');
  const noiseEl = button.querySelector('.login-hold-noise');
  // Only screen readers get a hint; on screen it is just noise to figure out
  button.setAttribute('aria-label', t.hold);
  const target = ` ${t.granted.toUpperCase()} `;
  const size = target.length;
  let start = null;
  let frame = 0;
  let done = false;
  let lastPress = 0;
  let shown = 0;   // decrypted characters
  const noise = Array.from({ length: size }, glyph);

  const paint = () => {
    lockedEl.textContent = target.slice(0, shown);
    noiseEl.textContent = noise.slice(shown).join('');
  };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const churn = setInterval(() => {
    if (done || !button.isConnected) {
      clearInterval(churn);
      return;
    }
    const n = start === null ? 2 : 5;
    for (let k = 0; k < n; k++) noise[Math.floor(Math.random() * size)] = glyph();
    paint();
  }, still ? 400 : 70);
  paint();

  const tick = now => {
    const p = Math.min(1, (now - start) / HOLD_MS);
    button.style.setProperty('--hold', p);
    shown = Math.floor(p * size);
    paint();
    if (p < 1) {
      frame = requestAnimationFrame(tick);
      return;
    }
    done = true;
    button.classList.remove('holding');
    button.classList.add('granted');
    shown = size;
    paint();
    if (navigator.vibrate) navigator.vibrate(25);
    startIntro({ sender: 'admin', message: t.signedOn });
  };
  const begin = () => {
    lastPress = Date.now();
    if (done || start !== null) return;
    start = performance.now();
    button.classList.add('holding');
    frame = requestAnimationFrame(tick);
  };
  const release = () => {
    lastPress = Date.now();
    if (done || start === null) return;
    cancelAnimationFrame(frame);
    start = null;
    button.classList.remove('holding');
    button.style.setProperty('--hold', 0);
    shown = 0;
    paint();
  };
  const isHoldKey = event => event.key === ' ' || event.key === 'Enter';

  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    begin();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(type =>
    button.addEventListener(type, release));
  button.addEventListener('keydown', event => {
    if (!isHoldKey(event)) return;
    event.preventDefault();
    if (!event.repeat) begin();
  });
  button.addEventListener('keyup', event => {
    if (!isHoldKey(event)) return;
    event.preventDefault();
    release();
  });
  button.addEventListener('contextmenu', event => event.preventDefault());
  button.addEventListener('click', () => {
    if (done || start !== null || Date.now() - lastPress < 600) return;
    start = performance.now() - HOLD_MS;
    tick(performance.now());
  });
  return wrap;
}

function startIntro(entrance) {
  if (state.loggedIn) return;
  stopRun();
  state.loggedIn = true;
  state.introPending = true;
  langProgress();
  saveState();
  loadStory();

  const card = dom.log.querySelector('.login-container');
  const thread = card.querySelector('.login-thread');
  card.classList.add('entering');
  const field = card.querySelector('#login-input');
  if (field) field.disabled = true;

  if (entrance.sender === 'i') {
    appendMessage(entrance, CLOCK_START, thread);
    window.Sound.message('i');
    schedule(() => {
      appendMessage({ sender: 'admin', message: ui().signedOn }, CLOCK_START, thread);
      window.Sound.unlock();
    }, 900);
  } else {
    appendMessage(entrance, CLOCK_START, thread);
    window.Sound.unlock();
  }
  schedule(() => card.classList.add('leaving'), 2300);
  schedule(finishIntro, 2800);
}

export function finishIntro() {
  state.introPending = false;
  if (dom.log.querySelector('.login-container')) dom.log.replaceChildren();
  document.body.classList.add('logged-in');
  onStartSession();
}
