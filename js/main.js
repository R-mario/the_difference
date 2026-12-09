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
  STORAGE_KEY,
  USER_SPEEDS,
} from './config.js';
import { dom } from './dom.js';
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
  langProgress,
  loadState,
  loadStory,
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
    dom.speedToggle.setAttribute('aria-pressed', String(s > 1));
    dom.speedToggle.setAttribute('aria-label', `${t.speedLabel}: ${s}×`);
    dom.speedToggle.dataset.tooltip = `${t.speedLabel} (${s}×)`;
  }
  if (dom.pauseToggle) {
    const paused = isUserPaused();
    dom.pauseToggle.setAttribute('aria-pressed', String(paused));
    const label = paused ? t.resumeLabel : t.pauseLabel;
    dom.pauseToggle.setAttribute('aria-label', label);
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
  document.documentElement.lang = version().htmlLang;
  dom.skipButton.textContent = ui().skip;
  dom.menuButton.setAttribute('aria-label', ui().chats);
  dom.drawerClose.setAttribute('aria-label', ui().close);
  dom.log.dataset.empty = ui().pick || '';
  dom.sidebarSid.textContent = `sid ${sessionId()}`;
  state.story = state.storyCache[state.lang] || null;
  document.body.classList.toggle('mode-agent', Boolean(version().agent));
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
  if (state.activeChat === null && state.activeArchived === null && !langProgress().ended) {
    setDrawer(true);
  }
  if (!isAgent()) return;
  setComposer('observer');
  renderTeamFromState();
  if (langProgress().ended) {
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
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* storage unavailable */ }
  history.replaceState(null, '', location.pathname + location.hash);
}

const admin = initAdmin();
loadState();
applyVersion();

if (!state.loggedIn) {
  renderLogin();
} else {
  document.body.classList.add('logged-in');
  dom.log.replaceChildren();
  startSession().then(() => admin.afterStart());
}
