// ---------------------------------------------------------------------------
// Team channel & floating window (investigation version)
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  DRAFT_CHAR,
  DRAFT_SEND,
  ERASE_CHAR,
  ERASE_PAUSE,
  OVERLAP_RESUME,
  SCROLL_SLACK,
  TEAM_AUTO_MIN_DELAY,
  TEAM_LEAD,
  WINDOW_KEY,
  WINDOW_MARGIN,
} from './config.js';
import {
  createSpan,
  createTime,
  dom,
  parseClock,
  phoneQuery,
  plainText,
  richText,
  withoutLive,
} from './dom.js';
import {
  closeDossierRecord,
  renderDossier,
} from './dossier.js';
import { typingIndicator } from './messages.js';
import { clearLight, flashLight } from './light.js';
import {
  setDrawer,
  unlock,
} from './sidebar.js';
import {
  isAgent,
  editionProgress,
  saveState,
  senderName,
  state,
  ui,
} from './state.js';
import {
  cancelLater,
  keptText,
  keystrokeDelay,
  later,
  leadTime,
  messageWait,
  randomNormal,
  readingTime,
  scheduleTyping,
  typingSpans,
} from './timers.js';

const team = {
  queue: [],
  timers: [],
  current: null,
  draft: null,
  draftTimer: null,
  autoMinTimer: null,
  lastMessage: null,
};
const fw = {
  tab: 'team',
  minimized: false,
  pos: { x: null, y: null },
  bubble: { x: null, y: null },
  size: { w: null, h: null },
  unread: { team: 0, dossier: 0 },
};

const idleWaiters = [];

let onOpenChat = () => {};
let onMaybeStartFinale = () => {};

export function initTeamWindow({ openChat, maybeStartFinale }) {
  onOpenChat = openChat;
  onMaybeStartFinale = maybeStartFinale;

  const DRAG_SLOP = 6;
  let drag = null;
  let dragged = false;

  dom.teamBar.addEventListener('pointerdown', event => {
    if (isDocked() || event.button !== 0 || (event.target.closest('button') && !isBubble())) return;
    const pos = windowPos();
    drag = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      dx: event.clientX - pos.x,
      dy: event.clientY - pos.y,
      moved: false,
    };
    dragged = false;
    dom.teamBar.setPointerCapture(event.pointerId);
    dom.teamWindow.classList.add('dragging');
    event.preventDefault();
  });

  dom.teamBar.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x0, event.clientY - drag.y0) < DRAG_SLOP) return;
    drag.moved = true;
    placeWindow(event.clientX - drag.dx, event.clientY - drag.dy);
  });

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    dragged = drag.moved;
    drag = null;
    dom.teamWindow.classList.remove('dragging');
    saveWindow();
    setTimeout(() => { dragged = false; }, 0);
  }

  dom.teamBar.addEventListener('pointerup', endDrag);
  dom.teamBar.addEventListener('pointercancel', endDrag);

  initResize();

  dom.teamBar.addEventListener('dblclick', event => {
    if (!isDocked() && !event.target.closest('button') && !isBubble()) setMinimized(!fw.minimized);
  });

  dom.teamBar.addEventListener('click', event => {
    if (dragged || isDocked()) return;
    if (event.target.closest('#fw-min') || isBubble()) setMinimized(!fw.minimized);
  });

  dom.teamWindow.querySelector('.fw-tabs').addEventListener('click', event => {
    const button = event.target.closest('.fw-tab');
    if (button) setTab(button.dataset.tab);
  });

  dom.teamWindow.querySelector('.fw-tabs').addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = fw.tab === 'team' ? 'dossier' : 'team';
    setTab(next);
    dom.teamWindow.querySelector(`.fw-tab[data-tab="${next}"]`).focus();
  });

  dom.teamWindow.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !fw.minimized) {
      if (fw.tab === 'dossier' && state.activeDossierKey) {
        closeDossierRecord(true);
        return;
      }
      if (isDocked()) return;
      setMinimized(true);
      dom.windowMin.focus();
    }
  });

  dom.teamWindow.addEventListener('pointerdown', cancelAutoMinimize);
  dom.teamLog.addEventListener('wheel', cancelAutoMinimize, { passive: true });
  dom.teamWindow.addEventListener('animationend', event => event.target.classList.remove('ping'));
  phoneQuery.addEventListener('change', syncDockMode);
  window.addEventListener('resize', () => {
    if (!dom.teamWindow.hidden) placeWindow();
  });
}

// ---- team triggers & playback ---------------------------------------------

function triggerMatches(spec, on, events) {
  const branches = spec && typeof spec === 'object' && !Array.isArray(spec) && Array.isArray(spec.any)
    ? spec.any
    : [spec];
  return branches.some(branch => {
    const needs = [].concat(branch);
    return needs.includes(on) && needs.every(event =>
      event.startsWith('!') ? !events.includes(event.slice(1)) : events.includes(event)
    );
  });
}

export function fireTrigger(on, time, instant, lead = TEAM_LEAD) {
  if (!isAgent()) return;
  const p = editionProgress();
  if (!p.events.includes(on)) p.events.push(on);
  let matched = 0;
  state.story.team.forEach((sequence, id) => {
    if (p.fired.some(f => f.id === id)) return;
    if (!triggerMatches(sequence.on, on, p.events)) return;
    p.fired.push({ id, time });
    team.queue.push({ id, time, lead: matched++ ? 0 : lead });
  });
  saveState();
  if (team.queue.length) cancelAutoMinimize();
  if (instant) flushTeam();
  else if (!team.current) playNextTeam();
}

function teamTimes({ id, time }) {
  let t = time;
  return state.story.team[id].messages.map(m => (t += messageWait(m, true) / 1000));
}

export function teamClock() {
  const start = state.story.case.introStart ? parseClock(state.story.case.introStart) : CLOCK_START;
  return editionProgress().fired.reduce((t, item) => {
    const times = teamTimes(item);
    return Math.max(t, times[times.length - 1] || item.time);
  }, start);
}

function cancelAutoMinimize() {
  cancelLater(team.autoMinTimer);
  team.autoMinTimer = null;
}

function scheduleAutoMinimize() {
  cancelAutoMinimize();
  if (isDocked() || dom.teamWindow.hidden || fw.minimized) return;
  if (fw.tab !== 'team') return;
  if (document.body.classList.contains('relay')) return;
  const text = team.lastMessage ? plainText(team.lastMessage.message) : '';
  const delay = Math.max(TEAM_AUTO_MIN_DELAY, text ? readingTime(text) : 0);
  team.autoMinTimer = later(() => {
    team.autoMinTimer = null;
    if (isDocked() || team.current || team.queue.length || team.draft) return;
    if (dom.teamWindow.hidden || fw.minimized || fw.tab !== 'team') return;
    if (document.body.classList.contains('relay')) return;
    if (dom.teamWindow.classList.contains('dragging') || dom.teamWindow.classList.contains('resizing')) return;
    setMinimized(true);
  }, delay);
}

// Runs fn once the channel has nothing left to play or type
export function whenTeamIdle(fn) {
  if (teamIdle()) fn();
  else idleWaiters.push(fn);
}

function teamIdle() {
  return !team.current && !team.queue.length && !team.draft;
}

function notifyIdle() {
  if (teamIdle()) idleWaiters.splice(0).forEach(fn => fn());
}

function playNextTeam() {
  cancelAutoMinimize();
  const item = team.queue.shift();
  if (!item) {
    team.current = null;
    scheduleAutoMinimize();
    notifyIdle();
    return;
  }
  team.current = { messages: state.story.team[item.id].messages, times: teamTimes(item), shown: 0 };
  playTeamMessage(item.lead ?? TEAM_LEAD);
}

function playTeamMessage(lead = 0) {
  const current = team.current;
  team.timers = [];
  if (current.shown === current.messages.length) {
    playNextTeam();
    return;
  }
  const index = current.shown;
  const m = current.messages[index];
  const wait = messageWait(m);
  if (m.sender === 'agent') {
    const draft = team.draft;
    if (draft && draft.index === index) {
      if (draft.held) {
        draft.held = false;
        team.draftTimer = later(typeDraft, OVERLAP_RESUME);
      }
      return;
    }
    const delay = index === 0 && lead === 0 && m.delay === undefined ? 120 : lead + leadTime(m);
    teamSchedule(() => startDraft(index), delay);
    return;
  }
  const spans = typingSpans(m, wait);
  const typingAt = lead + (spans.length ? spans[0][0] : wait);
  scheduleTyping(spans, lead, () => showTeamTyping(m.sender), removeTeamTyping, teamSchedule);
  const next = current.messages[index + 1];
  if (next && next.sender === 'agent' && next.overlap) {
    const typing = plainText(next.message).length * DRAFT_CHAR;
    const at = Math.max(typingAt + 400, lead + wait - typing - 1200);
    teamSchedule(() => startDraft(index + 1), Math.min(at, lead + wait - 300));
  }
  teamSchedule(showNextTeamMessage, lead + wait);
}

function startDraft(index) {
  const m = team.current.messages[index];
  const text = plainText(m.message);
  // A [borrar] may have left text in the box: carry on from it, or delete it first
  const box = dom.teamDraft.textContent;
  const count = box && text.startsWith(box) ? box.length : 0;
  const wipe = box && !count ? box.length : 0;
  team.draft = { index, text, count, wipe, held: false, erase: Boolean(m.erase), kept: keptText(m).length };
  dom.teamWindow.classList.add('drafting');
  showTeamChannel();
  typeDraft();
}

function eraseDelay() {
  return Math.max(12, randomNormal(ERASE_CHAR, ERASE_CHAR / 4));
}

function typeDraft() {
  const draft = team.draft;
  if (!draft) return;
  if (draft.wipe) {
    draft.wipe--;
    dom.teamDraft.textContent = dom.teamDraft.textContent.slice(0, draft.wipe);
    team.draftTimer = later(typeDraft, eraseDelay());
    return;
  }
  const ahead = !team.current || team.current.shown !== draft.index;
  if (ahead && draft.count >= draft.text.length - 1) {
    draft.held = true;
    return;
  }
  draft.count++;
  dom.teamDraft.textContent = draft.text.slice(0, draft.count);
  if (draft.count >= draft.text.length) {
    team.draftTimer = draft.erase ? later(eraseDraft, ERASE_PAUSE) : later(showNextTeamMessage, DRAFT_SEND);
    return;
  }
  team.draftTimer = later(typeDraft, keystrokeDelay(draft.text, draft.count));
}

// [borrar]: delete the line letter by letter (down to its $, if any) without sending it
function eraseDraft() {
  const draft = team.draft;
  if (!draft) return;
  if (draft.count > draft.kept) {
    draft.count--;
    dom.teamDraft.textContent = draft.text.slice(0, draft.count);
    team.draftTimer = later(eraseDraft, eraseDelay());
    return;
  }
  team.draft = null;
  team.draftTimer = null;
  if (!dom.teamDraft.textContent) dom.teamWindow.classList.remove('drafting');
  const current = team.current;
  appendTeamMessage(current.messages[current.shown], current.times[current.shown], 'live');
  current.shown++;
  playTeamMessage(700);
}

export function clearDraft() {
  cancelLater(team.draftTimer);
  team.draftTimer = null;
  team.draft = null;
  dom.teamDraft.textContent = '';
  dom.teamWindow.classList.remove('drafting');
}

function teamSchedule(fn, ms) {
  team.timers.push(later(fn, ms));
}

function showNextTeamMessage() {
  const current = team.current;
  if (team.draft && team.draft.index === current.shown) clearDraft();
  const message = current.messages[current.shown];
  team.lastMessage = message;
  appendTeamMessage(message, current.times[current.shown], 'live');
  current.shown++;
  playTeamMessage();
}

export function flushTeam() {
  cancelAutoMinimize();
  team.lastMessage = null;
  team.timers.forEach(cancelLater);
  team.timers = [];
  clearDraft();
  withoutLive(dom.teamLog, () => {
    const current = team.current;
    if (current) {
      while (current.shown < current.messages.length) {
        appendTeamMessage(current.messages[current.shown], current.times[current.shown], 'flush');
        current.shown++;
      }
    }
    team.queue.splice(0).forEach(item => {
      const times = teamTimes(item);
      state.story.team[item.id].messages.forEach((m, i) => appendTeamMessage(m, times[i], 'flush'));
    });
  });
  team.current = null;
  notifyIdle();
}

export function appendTeamMessage(m, time, mode) {
  removeTeamTyping();
  // A line the agent deleted ([borrar]) never reaches the channel; its effects still apply
  if (m.erase) {
    applyTeamEffects(m, mode === 'live');
    return;
  }
  const vanishing = Number.isFinite(m.vanishAfter) && m.vanishAfter > 0;
  // A line that vanishes ([borrar_otros]) is never shown again once the moment has passed
  if (vanishing && mode !== 'live') {
    applyTeamEffects(m, false);
    return;
  }
  const line = document.createElement('div');
  line.className = `team-msg ${m.sender}`;
  line.append(createTime('team-time', time), createSpan('team-from', senderName(m.sender)),
              richText('team-text', m.message));
  const stick = dom.teamLog.scrollHeight - dom.teamLog.scrollTop - dom.teamLog.clientHeight <= SCROLL_SLACK;
  dom.teamLog.appendChild(line);
  if (stick) dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
  if (mode === 'live') {
    line.classList.add('live');
    window.Sound.team(m.sender);
  }
  const counted = mode !== 'restore' && notifyWindow('team');
  applyTeamEffects(m, mode === 'live');
  if (vanishing) {
    later(() => {
      const unseen = counted && fw.unread.team > 0 && line.isConnected;
      line.remove();
      if (unseen && !(!fw.minimized && fw.tab === 'team')) forgetUnread('team');
    }, m.vanishAfter);
  }
}

function applyTeamEffects(m, live) {
  if (m.light && live) flashLight(m.light);
  if (Number.isInteger(m.unlock)) unlock(m.unlock);
  if (m.action === 'open' && live && Number.isInteger(m.chat)) openFromTeam(m.chat);
  if (m.action === 'intervene') {
    const p = editionProgress();
    if (!p.intervened) {
      p.intervened = true;
      saveState();
    }
    if (live) onMaybeStartFinale();
  }
  if (m.verify && m.verify.key) {
    state.verified[m.verify.key] = { status: m.verify.status || '', tone: m.verify.tone || 'pending' };
    renderDossier();
    if (live) {
      const entry = dom.dossierList.querySelector(`[data-evidence="${m.verify.key}"]`);
      if (entry) entry.classList.add('updated');
    }
  }
}

function openFromTeam(index) {
  if (index > editionProgress().unlocked || state.activeChat === index) return;
  if (document.body.classList.contains('finale')) return;
  setDrawer(false);
  onOpenChat(index);
}

export function showTeamTyping(sender) {
  removeTeamTyping();
  dom.teamLog.appendChild(typingIndicator('team-typing', sender));
  dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
}

export function removeTeamTyping() {
  const indicator = dom.teamLog.querySelector('.team-typing');
  if (indicator) indicator.remove();
}

export function renderTeamFromState() {
  state.verified = {};
  withoutLive(dom.teamLog, () => {
    dom.teamLog.replaceChildren();
    editionProgress().fired.forEach(item => {
      const times = teamTimes(item);
      state.story.team[item.id].messages.forEach((m, i) => appendTeamMessage(m, times[i], 'restore'));
    });
  });
  renderDossier();
  dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
  // Short codes in the narrow bar, full addresses via accessible tooltip + aria-label
  const sub = document.getElementById('team-sub');
  const ids = [state.story.case.agentId, state.story.case.partnerId].filter(Boolean);
  const names = [state.story.case.agent, state.story.case.partner].filter(Boolean);
  const full = names.join(' ↔ ');
  sub.textContent = (ids.length ? ids : names).join(' ↔ ');
  sub.dataset.tooltip = full;
  sub.setAttribute('aria-label', full);
  document.getElementById('dossier-file').textContent = state.story.case.file || '';
  document.getElementById('fw-prompt').textContent = `${senderName('agent')}>`;
}

// ---- floating window controls ---------------------------------------------

export function updateWindow() {
  const visible = isAgent() && state.loggedIn && !state.introPending;
  const wasHidden = dom.teamWindow.hidden;
  dom.teamWindow.hidden = !visible;
  dom.composerForm.hidden = !visible;
  document.body.classList.toggle('agent-session', visible);
  if (visible && wasHidden) restoreWindow();
}

export function setTab(tab) {
  if (tab !== 'team') cancelAutoMinimize();
  fw.tab = tab;
  dom.teamWindow.querySelectorAll('.fw-tab').forEach(button => {
    const selected = button.dataset.tab === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  document.getElementById('team-pane').hidden = tab !== 'team';
  document.getElementById('dossier-pane').hidden = tab !== 'dossier';
  if (tab === 'team') dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
  clearUnread();
}

export function isDocked() {
  return !phoneQuery.matches;
}

function syncDockMode() {
  if (dom.teamWindow.hidden) return;
  if (isDocked()) {
    setMinimized(false);
    dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
  } else {
    setMinimized(true);
  }
}

export function setMinimized(minimized) {
  cancelAutoMinimize();
  if (isDocked()) minimized = false;
  fw.minimized = minimized;
  dom.teamWindow.classList.toggle('minimized', minimized);
  dom.windowMin.setAttribute('aria-expanded', String(!minimized));
  dom.windowMin.setAttribute('aria-label', minimized ? ui().restore : ui().minimize);
  if (minimized && dom.teamWindow.contains(document.activeElement) && document.activeElement !== dom.windowMin) {
    dom.windowMin.focus({ preventScroll: true });
  }
  clearUnread();
  placeWindow();
  if (!minimized && fw.tab === 'team') dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
  saveWindow();
}

export function showTeamChannel() {
  cancelAutoMinimize();
  if (dom.teamWindow.hidden) return;
  if (fw.minimized) setMinimized(false);
  if (fw.tab !== 'team') setTab('team');
}

function isBubble() {
  return fw.minimized && phoneQuery.matches;
}

// Returns true when it counted an unread line (the window was not showing that tab)
export function notifyWindow(tab) {
  if (!fw.minimized && fw.tab === tab) return false;
  fw.unread[tab]++;
  updateBadges();
  const button = dom.teamWindow.querySelector(`.fw-tab[data-tab="${tab}"]`);
  button.classList.remove('ping');
  void button.offsetWidth;
  button.classList.add('ping');
  dom.teamWindow.classList.remove('ping');
  void dom.teamWindow.offsetWidth;
  dom.teamWindow.classList.add('ping');
  return true;
}

// A line that vanished before it was read takes its unread mark with it
function forgetUnread(tab) {
  if (fw.unread[tab] > 0) fw.unread[tab]--;
  updateBadges();
  if (fw.unread.team + fw.unread.dossier === 0) {
    dom.teamWindow.classList.remove('ping');
    dom.teamWindow.querySelectorAll('.fw-tab').forEach(button => button.classList.remove('ping'));
  }
}

function clearUnread() {
  if (!fw.minimized) fw.unread[fw.tab] = 0;
  updateBadges();
}

function updateBadges() {
  dom.teamWindow.querySelectorAll('.fw-tab').forEach(button => {
    const count = fw.unread[button.dataset.tab];
    button.querySelector('.fw-count').textContent = count ? String(count) : '';
  });
  const total = fw.unread.team + fw.unread.dossier;
  document.getElementById('fw-badge').textContent = fw.minimized && total ? String(total) : '';
}

function windowPos() {
  return isBubble() ? fw.bubble : fw.pos;
}

export function placeWindow(x, y) {
  if (isDocked()) {
    dom.teamWindow.style.left = '';
    dom.teamWindow.style.top = '';
    return;
  }
  const pos = windowPos();
  if (x === undefined) ({ x, y } = pos);
  const width = dom.teamWindow.offsetWidth;
  const height = dom.teamWindow.offsetHeight;
  if (x === null || y === null) {
    const headerH = dom.chatHeader.offsetHeight || 64;
    x = window.innerWidth - width - (isBubble() ? 16 : 24);
    y = phoneQuery.matches ? window.innerHeight - height - 150 : headerH + 12;
  }
  pos.x = Math.round(Math.max(WINDOW_MARGIN, Math.min(x, window.innerWidth - width - WINDOW_MARGIN)));
  pos.y = Math.round(Math.max(WINDOW_MARGIN, Math.min(y, window.innerHeight - height - WINDOW_MARGIN)));
  dom.teamWindow.style.left = `${pos.x}px`;
  dom.teamWindow.style.top = `${pos.y}px`;
}

// ---- resizing: drag an edge or a bottom corner; the CSS keeps the default
// size as the minimum and the viewport as the maximum
function initResize() {
  let resize = null;

  ['l', 'r', 'b', 'bl', 'br'].forEach(edge => {
    const grip = document.createElement('div');
    grip.className = 'fw-grip';
    grip.dataset.edge = edge;
    grip.setAttribute('aria-hidden', 'true');
    dom.teamWindow.append(grip);
  });

  dom.teamWindow.addEventListener('pointerdown', event => {
    const grip = event.target.closest('.fw-grip');
    if (isDocked() || !grip || event.button !== 0 || fw.minimized) return;
    const rect = dom.teamWindow.getBoundingClientRect();
    resize = {
      id: event.pointerId,
      grip,
      edge: grip.dataset.edge,
      x0: event.clientX,
      y0: event.clientY,
      left: rect.left,
      right: rect.right,
      top: rect.top,
      w: rect.width,
      h: rect.height,
    };
    grip.setPointerCapture(event.pointerId);
    dom.teamWindow.classList.add('resizing');
    event.preventDefault();
  });

  dom.teamWindow.addEventListener('pointermove', event => {
    if (!resize || event.pointerId !== resize.id) return;
    const { edge } = resize;
    const dx = event.clientX - resize.x0;
    const dy = event.clientY - resize.y0;
    const left = edge.includes('l');
    if (left || edge.includes('r')) {
      // a left edge can't grow past the screen's left margin
      const room = left ? resize.right - WINDOW_MARGIN : window.innerWidth - WINDOW_MARGIN - resize.left;
      setSize('w', Math.min(resize.w + (left ? -dx : dx), room));
    }
    if (edge.includes('b')) {
      setSize('h', Math.min(resize.h + dy, window.innerHeight - WINDOW_MARGIN - resize.top));
    }
    const width = dom.teamWindow.offsetWidth;
    placeWindow(left ? resize.right - width : resize.left, resize.top);
  });

  function endResize(event) {
    if (!resize || event.pointerId !== resize.id) return;
    resize = null;
    dom.teamWindow.classList.remove('resizing');
    // keep what the CSS actually allowed, not the raw pointer distance
    fw.size.w = Math.round(dom.teamWindow.offsetWidth);
    fw.size.h = Math.round(dom.teamWindow.offsetHeight);
    applySize();
    saveWindow();
  }

  dom.teamWindow.addEventListener('pointerup', endResize);
  dom.teamWindow.addEventListener('pointercancel', endResize);
}

function setSize(axis, value) {
  fw.size[axis] = Math.round(value);
  applySize();
}

function applySize() {
  const set = (prop, value) => value === null
    ? dom.teamWindow.style.removeProperty(prop)
    : dom.teamWindow.style.setProperty(prop, `${value}px`);
  set('--fw-w', fw.size.w);
  set('--fw-h', fw.size.h);
}

function restoreWindow() {
  clearLight();
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(WINDOW_KEY));
  } catch (e) { /* storage unavailable or corrupt */ }
  const point = (x, y) => typeof x === 'number' && typeof y === 'number'
    ? { x, y } : { x: null, y: null };
  fw.pos = point(saved && saved.x, saved && saved.y);
  fw.bubble = point(saved && saved.bx, saved && saved.by);
  const length = v => typeof v === 'number' && v > 0 ? v : null;
  fw.size = { w: length(saved && saved.w), h: length(saved && saved.h) };
  applySize();
  setMinimized(saved && typeof saved.minimized === 'boolean'
    ? saved.minimized : phoneQuery.matches);
  setTab(fw.tab);
}

function saveWindow() {
  try {
    localStorage.setItem(WINDOW_KEY, JSON.stringify({
      x: fw.pos.x, y: fw.pos.y, bx: fw.bubble.x, by: fw.bubble.y,
      w: fw.size.w, h: fw.size.h, minimized: fw.minimized,
    }));
  } catch (e) { /* storage unavailable */ }
}
