// ---------------------------------------------------------------------------
// Entry point: wires ES modules, reading pace controls, and session bootstrap
// ---------------------------------------------------------------------------

import { initAdmin } from './admin.js';
import {
  finishRun,
  initChats,
  jumpToEvidence,
  openArchived,
  openChat,
} from './chats.js';
import {
  NOTICE_KEY,
  STORAGE_KEY,
  STORIES,
  USER_SPEEDS,
} from './config.js';
import {
  dom,
  reducedMotion,
} from './dom.js';
import { initDossier } from './dossier.js';
import {
  initFinale,
  maybeStartFinale,
  setComposer,
} from './finale.js';
import {
  finishIntro,
  initLogin,
  renderLogin,
  renderLanguageOptions,
} from './login.js';
import {
  initMessages,
  showLoadError,
} from './messages.js';
import {
  buildSidebar,
  hideToast,
  initSidebar,
  setDrawer,
  updateHeader,
} from './sidebar.js';
import {
  clampProgress,
  isAgent,
  editionProgress,
  loadState,
  loadStory,
  selectEdition,
  state,
  ui,
  updateDocumentTitle,
  version,
} from './state.js';
import {
  fireTrigger,
  initTeamWindow,
  notifyWindow,
  renderTeamFromState,
  teamClock,
  updateWindow,
} from './team.js';
import { showEnding } from './terminal.js';
import {
  getUserSpeed,
  isUserPaused,
  setUserPaused,
  setUserSpeed,
} from './timers.js';

// Made-up session id shown under the sidebar title in admin mode
let sid = null;
function sessionId() {
  if (!sid) sid = Array.from({ length: 6 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return sid;
}

function renderPaceControls() {
  const t = ui();
  if (dom.paceControls) dom.paceControls.setAttribute('aria-label', t.paceGroup);
  if (dom.speedToggle) {
    const s = getUserSpeed();
    dom.speedToggle.textContent = `${s}×`;
    dom.speedToggle.setAttribute('aria-pressed', String(s !== 1));
    dom.speedToggle.setAttribute('aria-label', `${t.speedLabel}: ${s}×`);
    dom.speedToggle.title = `${t.speedLabel} (${s}×)`;
    dom.speedToggle.dataset.tooltip = `${t.speedLabel} (${s}×)`;
  }
  if (dom.pauseToggle) {
    const paused = isUserPaused();
    dom.pauseToggle.setAttribute('aria-pressed', String(paused));
    const label = paused ? t.resumeLabel : t.pauseLabel;
    dom.pauseToggle.setAttribute('aria-label', label);
    dom.pauseToggle.title = label;
    dom.pauseToggle.dataset.tooltip = label;
    document.body.classList.toggle('playback-paused', paused);
  }
}

function initPaceControls() {
  document.addEventListener('pace-change', renderPaceControls);
  if (dom.speedToggle) {
    dom.speedToggle.addEventListener('click', () => {
      const idx = USER_SPEEDS.indexOf(getUserSpeed());
      const next = USER_SPEEDS[(idx + 1) % USER_SPEEDS.length];
      setUserSpeed(next);
      renderPaceControls();
    });
  }
  if (dom.pauseToggle) {
    dom.pauseToggle.addEventListener('click', () => {
      setUserPaused(!isUserPaused());
      renderPaceControls();
    });
  }
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function canFullscreen() {
  const root = document.documentElement;
  return Boolean(
    (document.fullscreenEnabled && root.requestFullscreen) ||
    (document.webkitFullscreenEnabled && root.webkitRequestFullscreen)
  );
}

function renderFullscreenControl() {
  const btn = dom.fullscreenToggle;
  if (!btn) return;
  if (!canFullscreen()) {
    btn.hidden = true;
    return;
  }
  btn.hidden = false;
  const active = isFullscreen();
  const t = ui();
  const label = active ? t.fullscreenExit : t.fullscreenEnter;
  btn.setAttribute('aria-pressed', String(active));
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.dataset.tooltip = label;
}

function initFullscreenControl() {
  const btn = dom.fullscreenToggle;
  if (!btn || !canFullscreen()) return;
  btn.addEventListener('click', () => {
    const root = document.documentElement;
    if (!isFullscreen()) {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (req) Promise.resolve(req.call(root)).catch(() => {});
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) Promise.resolve(exit.call(document)).catch(() => {});
    }
  });
  document.addEventListener('fullscreenchange', renderFullscreenControl);
  document.addEventListener('webkitfullscreenchange', renderFullscreenControl);
}

function applyVersion() {
  hideToast();
  const edition = version();
  document.documentElement.lang = edition.htmlLang;
  document.querySelector('link[rel="manifest"]').setAttribute('href', edition.manifest);
  if (edition.map) window.Mapa.setLocale(edition.map);
  const t = edition.ui;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t[el.dataset.i18n]; });
  document.querySelectorAll('[data-i18n-label]').forEach(el => {
    el.setAttribute('aria-label', t[el.dataset.i18nLabel]);
  });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t[el.dataset.i18nTitle]; });
  if (edition.agent) dom.windowMin.setAttribute('aria-label', t.minimize);
  document.querySelectorAll('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]')
    .forEach(meta => { meta.content = t.description; });
  document.querySelector('meta[property="og:locale"]').content = t.ogLocale;
  dom.log.dataset.empty = t.pick || '';
  dom.sidebarSid.textContent = `sid ${sessionId()}`;
  state.story = state.storyCache[state.editionId] || null;
  document.body.classList.toggle('mode-agent', edition.agent);
  buildSidebar();
  renderPaceControls();
  renderFullscreenControl();
  updateDocumentTitle();
}

async function startSession() {
  const loaded = await loadStory();
  if (!loaded || !state.loggedIn || state.introPending) {
    if (!loaded) showLoadError();
    return;
  }
  state.story = loaded;
  clampProgress();
  buildSidebar();
  updateWindow();
  if (state.activeChat === null && state.activeArchived === null && !editionProgress().ended) {
    setDrawer(true);
  }
  if (!isAgent()) return;
  setComposer('observer');
  renderTeamFromState();
  if (editionProgress().ended) {
    showEnding();
    return;
  }
  fireTrigger('start', teamClock(), false);
}

// Wire module dependencies
initMessages({ updateHeader });
initSidebar({ openChat, openArchived });
initDossier({ notifyWindow, fireTrigger, jumpToEvidence });
initTeamWindow({ openChat, maybeStartFinale });
initFinale({ finishRun });
initChats({ finishIntro });
initLogin({ applyVersion, startSession });
initPaceControls();
initFullscreenControl();

// Shortcut: open the page with ?reset to wipe saved progress and start over
if (new URLSearchParams(location.search).has('reset')) {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(NOTICE_KEY);
  } catch (e) { /* storage unavailable */ }
  history.replaceState(null, '', location.pathname + location.hash);
}

const NOTICE_ICONS = {
  screen: [
    ['rect', { x: '2', y: '3', width: '20', height: '14', rx: '2' }],
    ['path', { d: 'M8 21h8M12 17v4' }],
  ],
  story: [
    ['path', { d: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20' }],
    ['path', { d: 'M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z' }],
  ],
  sound: [
    ['path', { d: 'M3 18v-6a9 9 0 0 1 18 0v6' }],
    ['path', { d: 'M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z' }],
  ],
};

function createNoticeIcon(kind) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [tag, attrs] of NOTICE_ICONS[kind] || []) {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    svg.appendChild(el);
  }
  return svg;
}

function isNoticeSeen() {
  try {
    return localStorage.getItem(NOTICE_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function markNoticeSeen() {
  try {
    localStorage.setItem(NOTICE_KEY, '1');
  } catch (e) { /* storage unavailable */ }
}

function renderNoticeContent() {
  const spec = ui().notice;
  dom.noticeEyebrow.textContent = spec.eyebrow;
  dom.noticeTitle.textContent = spec.title;
  dom.noticeContinue.textContent = spec.continue;

  dom.noticeList.replaceChildren();
  for (const item of spec.items) {
    const li = document.createElement('li');
    li.className = 'notice-item';

    const badge = document.createElement('span');
    badge.className = 'notice-icon';
    badge.setAttribute('aria-hidden', 'true');
    badge.appendChild(createNoticeIcon(item.icon));

    const body = document.createElement('div');
    body.className = 'notice-item-body';

    const heading = document.createElement('h3');
    heading.className = 'notice-item-title';
    heading.textContent = item.title;

    const text = document.createElement('p');
    text.className = 'notice-item-text';
    if (item.linkHref) {
      const link = document.createElement('a');
      link.className = 'notice-link';
      link.href = item.linkHref;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const em = document.createElement('em');
      em.textContent = item.linkText;
      link.appendChild(em);
      text.append(item.before || '', link, item.after || '');
    } else {
      text.textContent = item.text;
    }

    body.append(heading, text);
    li.append(badge, body);
    dom.noticeList.appendChild(li);
  }
}

function showEntryNotice(onDismiss) {
  const overlay = dom.entryNotice;
  if (!overlay || !ui().notice) {
    onDismiss();
    return;
  }
  renderNoticeContent();
  if (!state.loggedIn && Object.values(STORIES[version().story]).filter(Boolean).length > 1) {
    const group = document.getElementById('notice-languages');
    group.hidden = false;
    const choose = (code, focus) => {
      if (!selectEdition(code)) return;
      applyVersion();
      renderNoticeContent();
      renderLanguageOptions(group, choose);
      document.dispatchEvent(new CustomEvent('login-version-change'));
      if (focus) document.querySelector(focus)?.focus();
    };
    renderLanguageOptions(group, choose);
  }

  overlay.hidden = false;
  overlay.classList.remove('leaving');

  let dismissed = false;
  const finish = () => {
    if (dismissed) return;
    dismissed = true;
    markNoticeSeen();
    document.removeEventListener('keydown', onKeyDown, true);
    if (reducedMotion()) {
      overlay.hidden = true;
      onDismiss();
      return;
    }
    overlay.classList.add('leaving');
    window.setTimeout(() => {
      overlay.hidden = true;
      overlay.classList.remove('leaving');
      onDismiss();
    }, 220);
  };

  const onKeyDown = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = Array.from(overlay.querySelectorAll('a[href], button:not([disabled])'));
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  dom.noticeContinue.addEventListener('click', finish, { once: true });
  document.addEventListener('keydown', onKeyDown, true);
  requestAnimationFrame(() => dom.noticeContinue.focus());
}

const admin = initAdmin();
loadState();
applyVersion();

function bootApp() {
  if (!state.loggedIn) {
    renderLogin();
  } else {
    document.body.classList.add('logged-in');
    dom.log.replaceChildren();
    startSession().then(() => admin.afterStart());
  }
}

if (isNoticeSeen()) {
  bootApp();
} else {
  showEntryNotice(bootApp);
}
