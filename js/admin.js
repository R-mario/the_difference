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
  editionProgress,
  lastChatIndex,
  loadStory,
  saveState,
  state,
  ui,
} from './state.js';
import { flushTeam } from './team.js';
import { setAdminSpeed } from './timers.js';

const KEY = 'the-difference-admin';
const JUMP_KEY = 'the-difference-admin-jump';
const SPEEDS = [1, 2, 5, 10, 30];

const FINALE_SCENES = {
  terminal: 'adminTerminal', relay: 'adminRelay', cli: 'adminCli',
  map: 'adminMap', restart: 'adminRestart',
};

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
        <span class="admin-label" data-label="adminSpeed"></span>
        <span class="admin-speeds" role="group"></span>
      </div>
      <div class="admin-row">
        <label class="admin-label" for="admin-scene" data-label="adminScene"></label>
        <select id="admin-scene"></select>
      </div>
      <div class="admin-row admin-actions">
        <button type="button" data-act="jump" data-label="adminJump" data-hint="adminJumpHint"></button>
        <button type="button" data-act="open" data-label="adminOpen" data-hint="adminOpenHint"></button>
        <button type="button" data-act="skip" data-label="skip" data-hint="adminSkipHint"></button>
      </div>
      <div class="admin-row admin-actions">
        <button type="button" data-act="reset" data-label="adminReset" data-hint="adminResetHint"></button>
        <button type="button" data-act="wipe" class="danger" data-label="adminWipe" data-hint="adminWipeHint"></button>
      </div>
      <div class="admin-row admin-foot">
        <span class="admin-state"></span>
        <button type="button" data-act="off" class="admin-off" data-label="adminExit"></button>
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
        chatOptions.push(new Option(`${index} · ${chat.user}${last ? ' (' + ui().adminFinal + ')' : ''}`, String(index)));
        return;
      }
      finaleOptions.push(new Option(`${index}a · ${chat.user} ${ui().adminObserve}`, String(index)));
      finaleOptions.push(new Option(`${index}b · ${chat.user} ${ui().adminIntervene}`, `${index}:0`));
      Object.entries(FINALE_SCENES).forEach(([action, key]) => {
        const stepIdx = chat.finale.findIndex(step => step.do === action);
        if (stepIdx === -1) return;
        const label = action === 'cli' ? `${ui()[key]} ${chat.user}` : ui()[key];
        finaleOptions.push(new Option(label, `${index}:${stepIdx}`));
      });
    });

    if (!hasFinale) return chatOptions;

    const nodes = [];
    if (chatOptions.length) {
      const group = document.createElement('optgroup');
      group.label = ui().adminChatGroup;
      group.append(...chatOptions);
      nodes.push(group);
    }
    if (finaleOptions.length) {
      const group = document.createElement('optgroup');
      group.label = ui().adminEnding;
      group.append(...finaleOptions);
      nodes.push(group);
    }
    return nodes;
  }

  async function refresh() {
    const t = ui();
    panel.querySelectorAll('[data-label]').forEach(el => { el.textContent = t[el.dataset.label]; });
    panel.querySelectorAll('[data-hint]').forEach(el => { el.title = t[el.dataset.hint]; });
    speeds.setAttribute('aria-label', t.adminSpeed);
    panel.classList.toggle('folded', prefs.folded);
    fold.setAttribute('aria-expanded', String(!prefs.folded));
    fold.textContent = prefs.folded ? `admin · ${prefs.speed}×` : 'admin';
    speeds.querySelectorAll('[data-speed]').forEach(b => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === prefs.speed));
    });

    const edition = state.editionId;
    const data = await loadStory();
    if (edition !== state.editionId) return;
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
    state.progress[state.editionId] = emptyProgress();
    state.loggedIn = true;
    saveState();
    try {
      sessionStorage.setItem(JUMP_KEY, JSON.stringify({
        lang: state.editionId,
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
    const p = editionProgress();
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
    state.progress[state.editionId] = emptyProgress();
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
    if (!pending || pending.lang !== state.editionId || !state.story || !state.loggedIn) return;
    if (pending.value) selectedValue = pending.value;
    const index = Math.min(Math.max(1, pending.chat | 0), lastChatIndex());
    const hasFinaleStep = Number.isInteger(pending.finaleStep);
    if (hasFinaleStep) {
      editionProgress().intervened = true;
      state.finaleFrom = pending.finaleStep;
    }
    withoutSound(() => fastForward(index));
    if (hasFinaleStep) skipRun();
    refresh();
  }

  function fastForward(index) {
    const p = editionProgress();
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
    const p = state.progress[state.editionId];
    stateLine.textContent = state.loggedIn
      ? `${ui().adminUnlocked} ${p ? p.unlocked : 0} · ${ui().adminRead} ${p ? p.read.length : 0}`
      : ui().adminLogin;
  }

  setTimeout(refresh, 0);

  return { afterStart };
}
