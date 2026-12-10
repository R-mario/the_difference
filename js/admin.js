// ---------------------------------------------------------------------------
// Admin panel, for debugging only: never shown in normal use (?admin)
// ---------------------------------------------------------------------------

import {
  NOTICE_KEY,
  STORAGE_KEY,
  WINDOW_KEY,
} from './config.js';
import {
  archiveOpened,
  openChat,
  skipRun,
  stopRun,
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

const FINALE_SCENES = [
  { do: 'terminal', label: 'Terminal (AGENTS.md)' },
  { do: 'relay', label: 'Canal con Rea' },
  { do: 'cli', label: user => `CLI con ${user}` },
  { do: 'map', label: 'CLI · Mapa' },
  { do: 'restart', label: 'CLI · Reinicio' },
];

export function initAdmin() {
  let prefs = { on: false, speed: 1, folded: false };
  let selectedValue = null;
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
        <label class="admin-label" for="admin-scene">Escena</label>
        <select id="admin-scene"></select>
      </div>
      <div class="admin-row admin-actions">
        <button type="button" data-act="jump" title="Borra el progreso y salta a esta escena desde cero">Ir</button>
        <button type="button" data-act="open" title="Abre esta escena sin reiniciar el resto">Abrir</button>
        <button type="button" data-act="skip" title="Muestra el resto del chat que se está reproduciendo">Saltar</button>
      </div>
      <div class="admin-row admin-actions">
        <button type="button" data-act="reset" title="Borra el progreso y sigue con la sesión iniciada">Reiniciar</button>
        <button type="button" data-act="wipe" class="danger" title="Borra todo lo guardado y vuelve al login">Reset total</button>
      </div>
      <div class="admin-row admin-foot">
        <span class="admin-state"></span>
        <button type="button" data-act="off" class="admin-off">Salir</button>
      </div>
    </div>`;
  document.body.appendChild(panel);

  const fold = panel.querySelector('.admin-fold');
  const speeds = panel.querySelector('.admin-speeds');
  const sceneSelect = panel.querySelector('#admin-scene');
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

  sceneSelect.addEventListener('change', () => {
    selectedValue = sceneSelect.value;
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
    ({ jump, open: openOnly, skip, reset, wipe, off })[b.dataset.act]();
  });

  document.addEventListener('login-version-change', refresh);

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

  function buildSceneOptions(chats) {
    const hasFinale = chats.some((chat, i) => i > 0 && chat.finale && chat.finale.length);
    const chatOptions = [];
    const finaleOptions = [];

    chats.slice(1).forEach((chat, i) => {
      const index = i + 1;
      const last = index === chats.length - 1;
      if (!chat.finale || !chat.finale.length) {
        chatOptions.push(new Option(`${index} · ${chat.user}${last ? ' (final)' : ''}`, String(index)));
        return;
      }
      finaleOptions.push(new Option(`${index}a · ${chat.user} y z (observación)`, String(index)));
      finaleOptions.push(new Option(`${index}b · ${chat.user} y z (intervención)`, `${index}:0`));
      FINALE_SCENES.forEach(scene => {
        const stepIdx = chat.finale.findIndex(step => step.do === scene.do);
        if (stepIdx === -1) return;
        const label = typeof scene.label === 'function' ? scene.label(chat.user) : scene.label;
        finaleOptions.push(new Option(label, `${index}:${stepIdx}`));
      });
    });

    if (!hasFinale) return chatOptions;

    const nodes = [];
    if (chatOptions.length) {
      const group = document.createElement('optgroup');
      group.label = 'Chats';
      group.append(...chatOptions);
      nodes.push(group);
    }
    if (finaleOptions.length) {
      const group = document.createElement('optgroup');
      group.label = 'Final';
      group.append(...finaleOptions);
      nodes.push(group);
    }
    return nodes;
  }

  async function refresh() {
    panel.classList.toggle('folded', prefs.folded);
    fold.setAttribute('aria-expanded', String(!prefs.folded));
    fold.textContent = prefs.folded ? `admin · ${prefs.speed}×` : 'admin';
    speeds.querySelectorAll('[data-speed]').forEach(b => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === prefs.speed));
    });

    const data = await loadStory();
    const chats = data ? data.chats : [];
    const keep = selectedValue || sceneSelect.value;
    sceneSelect.replaceChildren(...buildSceneOptions(chats));
    if (keep && sceneSelect.querySelector(`option[value="${keep}"]`)) {
      sceneSelect.value = keep;
    } else if (state.activeChat) {
      sceneSelect.value = String(state.activeChat);
    }

    refreshState();
  }

  function parseTarget() {
    const value = sceneSelect.value || '1';
    const [chatPart, stepPart] = value.split(':');
    const chat = Number(chatPart) || 1;
    const finaleStep = stepPart !== undefined ? Number(stepPart) : null;
    return {
      value,
      chat,
      finaleStep: Number.isInteger(finaleStep) ? finaleStep : null,
    };
  }

  function reloadClean() {
    location.replace(location.pathname + location.hash);
  }

  function jump() {
    if (!sceneSelect.value) return;
    const { value, chat, finaleStep } = parseTarget();
    state.progress[state.lang] = emptyProgress();
    state.loggedIn = true;
    saveState();
    try {
      sessionStorage.setItem(JUMP_KEY, JSON.stringify({
        lang: state.lang,
        chat,
        finaleStep,
        value,
      }));
    } catch (e) { /* storage unavailable */ }
    reloadClean();
  }

  function openOnly() {
    if (!state.loggedIn || !state.story || state.introPending) return;
    const { value, chat, finaleStep } = parseTarget();
    selectedValue = value;
    const p = langProgress();
    p.unlocked = Math.max(p.unlocked, chat);
    if (Number.isInteger(finaleStep) || (state.story.chats[chat] && state.story.chats[chat].finale)) {
      p.read = p.read.filter(i => i !== chat);
    }
    if (Number.isInteger(finaleStep)) {
      p.intervened = true;
      state.finaleFrom = finaleStep;
    }
    saveState();
    updateSidebar();
    setDrawer(false);
    stopRun();
    openChat(chat);
    if (Number.isInteger(finaleStep)) skipRun();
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
      localStorage.removeItem(NOTICE_KEY);
    } catch (e) { /* storage unavailable */ }
    reloadClean();
  }

  function off() {
    prefs = { on: false, speed: 1, folded: false };
    save();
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
    if (pending.value) selectedValue = pending.value;
    const index = Math.min(Math.max(1, pending.chat | 0), lastChatIndex());
    const hasFinaleStep = Number.isInteger(pending.finaleStep);
    if (hasFinaleStep) {
      langProgress().intervened = true;
      state.finaleFrom = pending.finaleStep;
    }
    withoutSound(() => fastForward(index));
    if (hasFinaleStep) skipRun();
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
