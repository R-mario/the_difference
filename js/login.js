// ---------------------------------------------------------------------------
// Login screen and intro transition
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  HOLD_MS,
  LOCALES,
  STORIES,
} from './config.js';
import {
  createEm,
  dom,
} from './dom.js';
import {
  appendMessage,
  showTyping,
} from './messages.js';
import { stopRun } from './chats.js';
import {
  editionProgress,
  loadStory,
  saveState,
  selectEdition,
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

function changeVersion(code, focusSelector) {
  if (!selectEdition(code)) return;
  const input = document.getElementById('login-input');
  const draft = input ? input.value : '';
  onApplyVersion();
  renderLogin({ draft, instant: true });
  document.dispatchEvent(new CustomEvent('login-version-change'));
  const target = focusSelector && document.querySelector(focusSelector);
  if (target) target.focus();
}

function optionButton(label, active) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'login-option';
  button.textContent = label;
  button.setAttribute('aria-pressed', String(active));
  return button;
}

// Used at login and on the first-visit notice before a language is saved.
export function renderLanguageOptions(group, onSelect) {
  const { story, htmlLang } = version();
  group.replaceChildren();
  group.setAttribute('aria-label', ui().language);
  for (const [locale, code] of Object.entries(STORIES[story])) {
    const button = optionButton(LOCALES[locale].name, locale === htmlLang);
    button.dataset.locale = locale;
    button.lang = locale;
    if (code) {
      button.addEventListener('click', event => {
        const focus = event.detail === 0 ? `#${group.id} [data-locale="${locale}"]` : null;
        onSelect(code, focus);
      });
    } else {
      button.disabled = true;
      button.title = ui().pending;
      button.setAttribute('aria-label', `${button.textContent} (${ui().pending})`);
    }
    group.appendChild(button);
  }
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
  if (t.author) {
    const author = document.createElement('span');
    author.className = 'login-author';
    author.textContent = t.author;
    credit.append(author);
  }
  fragment.querySelector('.login-title').textContent = t.loginTitle;

  const storyGroup = fragment.querySelector('#story-select');
  const { story, htmlLang } = version();
  const storyNames = Object.keys(STORIES);
  storyGroup.hidden = storyNames.length <= 1;
  storyGroup.setAttribute('aria-label', t.story);
  for (const name of storyNames) {
    const editions = STORIES[name];
    const button = optionButton(t.stories[name], name === story);
    button.dataset.story = name;
    const next = editions[htmlLang] || Object.values(editions).find(Boolean);
    button.disabled = !next;
    button.addEventListener('click', event => {
      changeVersion(next, event.detail === 0 ? `#story-select [data-story="${name}"]` : null);
    });
    storyGroup.appendChild(button);
  }

  renderLanguageOptions(fragment.querySelector('#language-select'), changeVersion);

  const isBackdoor = Boolean(version().agent);
  const winbar = fragment.querySelector('.login-winbar');
  const spec = fragment.querySelector('.login-spec');
  if (isBackdoor) {
    winbar.hidden = false;
    winbar.querySelector('.login-winbar-title').textContent = t.loginWindowTitle;
    winbar.querySelector('.login-winbar-sub').textContent = t.loginWindowSub;
    spec.hidden = false;
    for (const [label, value] of t.loginSpec) {
      const row = document.createElement('div');
      row.className = 'login-spec-row';
      if (!instant) row.classList.add('pending');
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      row.append(dt, dd);
      spec.appendChild(row);
    }
  }

  const action = isBackdoor ? setupHold(fragment) : setupReply(fragment, draft);
  action.hidden = false;
  dom.log.replaceChildren(fragment);

  if (isBackdoor) {
    if (instant) {
      card.classList.remove('awaiting');
      return;
    }
    const rows = Array.from(dom.log.querySelectorAll('.login-spec-row'));
    rows.forEach((row, index) => {
      schedule(() => row.classList.remove('pending'), 220 + index * 260);
    });
    schedule(() => card.classList.remove('awaiting'), 220 + rows.length * 260 + 120);
    return;
  }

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
  const captcha = fragment.querySelector('#login-captcha');
  // Only screen readers get a hint; on screen it is just noise to figure out
  button.setAttribute('aria-label', t.hold);
  const target = ` ${t.granted.toLocaleUpperCase(version().htmlLang)} `;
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
    if (done || !button.isConnected) return;
    const p = Math.max(0, Math.min(1, (now - start) / HOLD_MS));
    button.style.setProperty('--hold', p);
    shown = Math.floor(p * size);
    paint();
    if (p < 1) {
      frame = requestAnimationFrame(tick);
      return;
    }
    done = true;
    const hadFocus = document.activeElement === button;
    button.classList.remove('holding');
    button.classList.add('granted');
    button.disabled = true;
    shown = size;
    paint();
    if (navigator.vibrate) navigator.vibrate(25);
    window.Sound.sent();
    schedule(() => showCaptcha(captcha, t, { still, focus: hadFocus }), still ? 250 : 450);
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

  let activePointerId = null;

  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || activePointerId !== null) return;
    activePointerId = event.pointerId;
    try { button.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    begin();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type =>
    button.addEventListener(type, event => {
      if (activePointerId !== null && event.pointerId !== activePointerId) return;
      activePointerId = null;
      release();
    }));
  button.addEventListener('blur', () => {
    activePointerId = null;
    release();
  });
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

function showCaptcha(captcha, t, { still = false, focus = false } = {}) {
  if (!captcha || !captcha.isConnected || state.loggedIn) return;
  const check = captcha.querySelector('#captcha-check');
  captcha.querySelector('.captcha-label').textContent = t.captchaLabel;
  captcha.querySelector('.captcha-brand').textContent = t.captchaBrand;
  captcha.hidden = false;
  requestAnimationFrame(() => captcha.classList.add('show'));
  if (focus) check.focus({ preventScroll: true });

  let verifying = false;
  check.addEventListener('click', () => {
    if (verifying || state.loggedIn) return;
    verifying = true;
    check.disabled = true;
    check.setAttribute('aria-busy', 'true');
    captcha.classList.add('checking');
    if (navigator.vibrate) navigator.vibrate(10);

    schedule(() => {
      if (!captcha.isConnected || state.loggedIn) return;
      captcha.classList.remove('checking');
      captcha.classList.add('verified');
      check.setAttribute('aria-checked', 'true');
      check.removeAttribute('aria-busy');
      if (navigator.vibrate) navigator.vibrate(20);
      window.Sound.sent();
      schedule(() => startIntro({ sender: 'admin', message: t.signedOn }), still ? 250 : 500);
    }, still ? 300 : 950);
  });
}

function startIntro(entrance) {
  if (state.loggedIn) return;
  stopRun();
  state.loggedIn = true;
  state.introPending = true;
  editionProgress();
  saveState();
  loadStory();

  const screen = dom.log.querySelector('.login-screen');
  const card = dom.log.querySelector('.login-container');
  const thread = card.querySelector('.login-thread');
  card.classList.add('entering');
  if (screen) {
    screen.querySelectorAll('.login-option').forEach(btn => { btn.disabled = true; });
  }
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
  schedule(() => {
    card.classList.add('leaving');
    if (screen) screen.classList.add('leaving');
  }, 2300);
  schedule(finishIntro, 2800);
}

export function finishIntro() {
  state.introPending = false;
  if (dom.log.querySelector('.login-container')) dom.log.replaceChildren();
  document.body.classList.add('logged-in');
  onStartSession();
}
