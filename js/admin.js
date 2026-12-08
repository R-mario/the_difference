// ---------------------------------------------------------------------------
// Admin panel, for debugging only: never shown in normal use (?admin)
// ---------------------------------------------------------------------------

import {
  LANGS,
  STORAGE_KEY,
  WINDOW_KEY,
} from './config.js';
import {
  archiveOpened,
  openChat,
  skipRun,
} from './chats.js';
import {
  hideToast,
  setDrawer,
  updateSidebar,
} from './sidebar.js';
import {
  emptyProgress,
  isAgent,
  langProgress,
  lastChatIndex,
  loadStory,
  saveState,
  state,
} from './state.js';
import { flushTeam } from './team.js';
import { setAdminSpeed } from './timers.js';

const KEY = 'the-difference-admin';
const JUMP_KEY = 'the-difference-admin-jump';
const SPEEDS = [1, 2, 5, 10, 30];

export function initAdmin() {
  let prefs = { on: false, speed: 1, folded: false };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') Object.assign(prefs, saved);
  } catch (e) { /* storage unavailable or corrupt */ }

  const param = new URLSearchParams(location.search).get('admin');
  if (param !== null) {
    prefs.on = param !== '0';
    const url = new URL(location.href);
    url.searchParams.delete('admin');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  if (!prefs.on || !SPEEDS.includes(prefs.speed)) prefs.speed = 1;
  save();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { /* storage unavailable */ }
  }

  setAdminSpeed(prefs.on ? prefs.speed : 1);
  if (!prefs.on) {
    return { afterStart() {} };
  }

  document.body.classList.add('admin-on');

  const panel = document.createElement('aside');
  panel.className = 'admin-panel';
  panel.setAttribute('aria-label', 'Admin');
  panel.innerHTML = `
    <button type="button" class="admin-fold" aria-expanded="true">admin</button>
    <div class="admin-body">
      <div class="admin-row">
        <span class="admin-label">Velocidad</span>
        <span class="admin-speeds" role="group" aria-label="Velocidad"></span>
      </div>
      <div class="admin-row">
        <label class="admin-label" for="admin-chat">Chat</label>
        <select id="admin-chat"></select>
      </div>
      <div class="admin-row admin-actions">
        <button type="button" data-act="jump" title="Borra el progreso y lee de golpe todos los chats anteriores">Ir (desde cero)</button>
        <button type="button" data-act="open" title="Desbloquea hasta ese chat y lo abre, sin tocar el resto">Abrir</button>
        <button type="button" data-act="final" title="Borra el progreso y salta a la CLI donde i habla con la agente, el final de verdad">Escena final</button>
        <button type="button" data-act="skip" title="Muestra el resto del chat que se está reproduciendo">Saltar</button>
      </div>
      <div class="admin-row">
        <label class="admin-label" for="admin-version">Versión</label>
        <select id="admin-version"></select>
      </div>
      <div class="admin-row admin-actions">
        <button type="button" data-act="reset" title="Borra el progreso de esta versión y sigue con la sesión iniciada">Reiniciar versión</button>
        <button type="button" data-act="wipe" class="danger" title="Borra todo lo guardado y vuelve al login">Reset total</button>
      </div>
      <div class="admin-row admin-foot">
        <span class="admin-state"></span>
        <button type="button" data-act="off" class="admin-off">Salir de admin</button>
      </div>
    </div>`;
  document.body.appendChild(panel);

  const fold = panel.querySelector('.admin-fold');
  const speeds = panel.querySelector('.admin-speeds');
  const chatSelect = panel.querySelector('#admin-chat');
  const versionSelect = panel.querySelector('#admin-version');
  const stateLine = panel.querySelector('.admin-state');

  SPEEDS.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `${s}×`;
    b.dataset.speed = String(s);
    speeds.appendChild(b);
  });

  speeds.addEventListener('click', event => {
    const b = event.target.closest('[data-speed]');
    if (b) setSpeed(Number(b.dataset.speed));
  });

  fold.addEventListener('click', () => setFolded(!prefs.folded));
  document.addEventListener('keydown', event => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      setFolded(!prefs.folded);
    }
  });

  panel.addEventListener('click', event => {
    const b = event.target.closest('[data-act]');
    if (!b) return;
    ({ jump, open: openOnly, final: finalScene, skip, reset, wipe, off })[b.dataset.act]();
  });

  versionSelect.addEventListener('change', () => switchVersion(versionSelect.value));
  document.addEventListener('change', event => {
    if (event.target.id === 'language-select') refresh();
  });

  function setSpeed(s) {
    prefs.speed = s;
    save();
    setAdminSpeed(s);
    refresh();
  }

  function setFolded(folded) {
    prefs.folded = folded;
    save();
    refresh();
  }

  async function refresh() {
    panel.classList.toggle('folded', prefs.folded);
    fold.setAttribute('aria-expanded', String(!prefs.folded));
    fold.textContent = prefs.folded ? `admin · ${prefs.speed}×` : 'admin';
    speeds.querySelectorAll('[data-speed]').forEach(b => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === prefs.speed));
    });

    if (versionSelect.options.length !== Object.keys(LANGS).length) {
      versionSelect.replaceChildren(...Object.keys(LANGS).map(code => new Option(code, code)));
    }
    versionSelect.value = state.lang;

    const data = await loadStory();
    const chats = data ? data.chats : [];
    const keep = chatSelect.value;
    chatSelect.replaceChildren(...chats.slice(1).map((chat, i) => {
      const index = i + 1;
      const last = index === chats.length - 1;
      return new Option(`${index} · ${chat.user}${last ? ' (final)' : ''}`, String(index));
    }));
    if (keep && chatSelect.querySelector(`option[value="${keep}"]`)) chatSelect.value = keep;
    else if (state.activeChat) chatSelect.value = String(state.activeChat);

    refreshState();
  }

  function target() {
    return Number(chatSelect.value) || 1;
  }

  function reloadClean() {
    location.replace(location.pathname + location.hash);
  }

  function jump() {
    if (!chatSelect.value) return;
    state.progress[state.lang] = emptyProgress();
    state.loggedIn = true;
    saveState();
    try { sessionStorage.setItem(JUMP_KEY, JSON.stringify({ lang: state.lang, chat: target() })); } catch (e) { /* storage unavailable */ }
    reloadClean();
  }

  function finalScene() {
    state.progress[state.lang] = emptyProgress();
    state.loggedIn = true;
    saveState();
    try { sessionStorage.setItem(JUMP_KEY, JSON.stringify({ lang: state.lang, chat: lastChatIndex(), scene: 'cli' })); } catch (e) { /* storage unavailable */ }
    reloadClean();
  }

  function openOnly() {
    if (!state.loggedIn || !state.story || state.introPending) return;
    const index = target();
    const p = langProgress();
    p.unlocked = Math.max(p.unlocked, index);
    saveState();
    updateSidebar();
    setDrawer(false);
    openChat(index);
    refresh();
  }

  function skip() {
    skipRun();
    refresh();
  }

  function reset() {
    state.progress[state.lang] = emptyProgress();
    saveState();
    reloadClean();
  }

  function wipe() {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(WINDOW_KEY);
    } catch (e) { /* storage unavailable */ }
    reloadClean();
  }

  function off() {
    prefs = { on: false, speed: 1, folded: false };
    save();
    reloadClean();
  }

  function switchVersion(code) {
    if (!Object.hasOwn(LANGS, code) || code === state.lang) return;
    state.lang = code;
    if (!state.loggedIn) {
      const select = document.getElementById('language-select');
      if (select) {
        select.value = code;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    saveState();
    reloadClean();
  }

  function afterStart() {
    refresh();
    let pending = null;
    try {
      pending = JSON.parse(sessionStorage.getItem(JUMP_KEY));
      sessionStorage.removeItem(JUMP_KEY);
    } catch (e) { /* storage unavailable */ }
    if (!pending || pending.lang !== state.lang || !state.story || !state.loggedIn) return;
    const index = Math.min(Math.max(1, pending.chat | 0), lastChatIndex());
    if (pending.scene) {
      langProgress().intervened = true;
      state.finaleFrom = pending.scene;
    }
    withoutSound(() => fastForward(index));
    if (pending.scene) skipRun();
    refresh();
  }

  function fastForward(index) {
    const p = langProgress();
    if (isAgent()) {
      state.story.archived.forEach((_, i) => archiveOpened(i));
      flushTeam();
    }
    for (let i = 1; i < index; i++) {
      p.unlocked = Math.max(p.unlocked, i);
      openChat(i);
      skipRun();
    }
    if (isAgent()) flushTeam();
    p.unlocked = Math.max(p.unlocked, index);
    saveState();
    updateSidebar();
    hideToast();
    setDrawer(false);
    openChat(index);
  }

  function withoutSound(fn) {
    const saved = {};
    Object.keys(window.Sound).forEach(k => {
      if (typeof window.Sound[k] === 'function') {
        saved[k] = window.Sound[k];
        window.Sound[k] = () => {};
      }
    });
    try {
      fn();
    } finally {
      setTimeout(() => Object.assign(window.Sound, saved), 50);
    }
  }

  setInterval(() => { if (!prefs.folded) refreshState(); }, 1000);
  function refreshState() {
    const p = state.progress[state.lang];
    stateLine.textContent = state.loggedIn
      ? `desbloq. ${p ? p.unlocked : 0} · leídos ${p ? p.read.length : 0}`
      : 'login';
  }

  setTimeout(refresh, 0);

  return { afterStart };
}
