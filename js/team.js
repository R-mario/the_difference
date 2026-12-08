// ---------------------------------------------------------------------------
// Team channel & floating window (investigation version)
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  DRAFT_CHAR,
  DRAFT_SEND,
  OVERLAP_RESUME,
  SCROLL_SLACK,
  TEAM_LEAD,
  TYPING_MIN,
  TYPING_START,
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
import {
  setDrawer,
  unlock,
} from './sidebar.js';
import {
  isAgent,
  langProgress,
  saveState,
  senderName,
  state,
  ui,
} from './state.js';
import {
  cancelLater,
  keystrokeDelay,
  later,
  messageWait,
} from './timers.js';

const team = { queue: [], timers: [], current: null, draft: null, draftTimer: null };
const fw = {
  tab: 'team',
  minimized: false,
  pos: { x: null, y: null },
  bubble: { x: null, y: null },
  size: { w: null, h: null },
  unread: { team: 0, dossier: 0 },
};

let onOpenChat = () => {};
let onMaybeStartFinale = () => {};

export function initTeamWindow({ openChat, maybeStartFinale }) {
  onOpenChat = openChat;
  onMaybeStartFinale = maybeStartFinale;

  const DRAG_SLOP = 6;
  let drag = null;
  let dragged = false;

  dom.teamBar.addEventListener('pointerdown', event => {
    if (event.button !== 0 || (event.target.closest('button') && !isBubble())) return;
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
    later(() => { dragged = false; }, 0);
  }

  dom.teamBar.addEventListener('pointerup', endDrag);
  dom.teamBar.addEventListener('pointercancel', endDrag);

  initResize();

  dom.teamBar.addEventListener('dblclick', event => {
    if (!event.target.closest('button') && !isBubble()) setMinimized(!fw.minimized);
  });

  dom.teamBar.addEventListener('click', event => {
    if (dragged) return;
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
      setMinimized(true);
      dom.windowMin.focus();
    }
  });

  dom.teamWindow.addEventListener('animationend', event => event.target.classList.remove('ping'));
  dom.teamActions.addEventListener('click', event => {
    const button = event.target.closest('.fw-cmd');
    if (button) runTeamCommand(button.dataset.cmd);
  });
  window.addEventListener('resize', () => {
    if (!dom.teamWindow.hidden) placeWindow();
  });
}

// ---- team triggers & playback ---------------------------------------------

export function fireTrigger(on, time, instant, lead = TEAM_LEAD) {
  if (!isAgent()) return;
  const p = langProgress();
  if (!p.events.includes(on)) p.events.push(on);
  state.story.team.forEach((sequence, id) => {
    const needs = [].concat(sequence.on);
    if (!needs.includes(on) || p.fired.some(f => f.id === id)) return;
    if (!needs.every(event => p.events.includes(event))) return;
    p.fired.push({ id, time });
    team.queue.push({ id, time, lead });
  });
  saveState();
  if (instant) flushTeam();
  else if (!team.current) playNextTeam();
}

function teamTimes({ id, time }) {
  let t = time;
  return state.story.team[id].messages.map(m => (t += messageWait(m, true) / 1000));
}

export function teamClock() {
  const start = state.story.case.introStart ? parseClock(state.story.case.introStart) : CLOCK_START;
  return langProgress().fired.reduce((t, item) => {
    const times = teamTimes(item);
    return Math.max(t, times[times.length - 1] || item.time);
  }, start);
}

function playNextTeam() {
  const item = team.queue.shift();
  if (!item) {
    team.current = null;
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
    const delay = index === 0 && lead === 0 ? 120 : lead + Math.min(wait * TYPING_START, 1200);
    teamSchedule(() => startDraft(index), delay);
    return;
  }
  const typingAt = lead + (wait >= TYPING_MIN ? wait * TYPING_START : wait);
  teamSchedule(() => {
    if (wait >= TYPING_MIN) showTeamTyping(m.sender);
    if (Number.isInteger(m.unlock)) unlock(m.unlock);
  }, typingAt);
  const next = current.messages[index + 1];
  if (next && next.sender === 'agent' && next.overlap) {
    const typing = plainText(next.message).length * DRAFT_CHAR;
    const at = Math.max(typingAt + 400, lead + wait - typing - 1200);
    teamSchedule(() => startDraft(index + 1), Math.min(at, lead + wait - 300));
  }
  teamSchedule(showNextTeamMessage, lead + wait);
}

function startDraft(index) {
  const text = plainText(team.current.messages[index].message);
  team.draft = { index, text, count: 0, held: false };
  dom.teamWindow.classList.add('drafting');
  showTeamChannel();
  typeDraft();
}

function typeDraft() {
  const draft = team.draft;
  if (!draft) return;
  const ahead = !team.current || team.current.shown !== draft.index;
  if (ahead && draft.count >= draft.text.length - 1) {
    draft.held = true;
    return;
  }
  draft.count++;
  dom.teamDraft.textContent = draft.text.slice(0, draft.count);
  if (draft.count >= draft.text.length) {
    team.draftTimer = later(showNextTeamMessage, DRAFT_SEND);
    return;
  }
  team.draftTimer = later(typeDraft, keystrokeDelay(draft.text, draft.count));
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
  appendTeamMessage(current.messages[current.shown], current.times[current.shown], 'live');
  current.shown++;
  playTeamMessage();
}

export function flushTeam() {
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
}

export function appendTeamMessage(m, time, mode) {
  removeTeamTyping();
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
  if (mode !== 'restore') notifyWindow('team');
  applyTeamEffects(m, mode === 'live');
}

function applyTeamEffects(m, live) {
  if (Number.isInteger(m.unlock)) unlock(m.unlock);
  if (m.action === 'open' && live && Number.isInteger(m.chat)) openFromTeam(m.chat);
  if (m.verify && m.verify.key) {
    state.verified[m.verify.key] = { status: m.verify.status || '', tone: m.verify.tone || 'pending' };
    renderDossier();
    renderTeamActions();
    if (live) {
      const entry = dom.dossierList.querySelector(`[data-evidence="${m.verify.key}"]`);
      if (entry) entry.classList.add('updated');
    }
  }
  if (m.action === 'intervene') {
    state.canIntervene = true;
    renderTeamActions();
    if (live && state.run && state.run.awaitingFinale && !langProgress().intervened) {
      showTeamChannel();
    }
  }
}

function canContactFamily() {
  if (!isAgent()) return false;
  const p = langProgress();
  if (p.ended || p.intervened || document.body.classList.contains('intervening')) return false;
  if (p.events.includes('action:contactar_familia')) return false;
  return Boolean(state.verified.esposa && state.verified.padres);
}

function canTriggerIntervene() {
  if (!isAgent()) return false;
  const p = langProgress();
  if (!state.canIntervene || p.intervened || p.ended || document.body.classList.contains('intervening')) return false;
  return true;
}

export function renderTeamActions() {
  if (!dom.teamActions) return;
  const cmds = [];
  if (canContactFamily()) {
    cmds.push({
      cmd: 'contactar_familia',
      text: ui().cmdContactFamily,
      label: ui().cmdContactFamilyLabel,
      cls: 'fw-cmd',
    });
  }
  if (canTriggerIntervene()) {
    cmds.push({
      cmd: 'intervenir',
      text: ui().cmdIntervene,
      label: ui().cmdInterveneLabel,
      cls: 'fw-cmd fw-cmd-intervene',
    });
  }
  if (!cmds.length) {
    dom.teamActions.hidden = true;
    dom.teamActions.replaceChildren();
    return;
  }
  const stick = dom.teamLog.scrollHeight - dom.teamLog.scrollTop - dom.teamLog.clientHeight <= SCROLL_SLACK;
  dom.teamActions.setAttribute('aria-label', ui().channelActions || 'Comandos del canal');
  dom.teamActions.replaceChildren(...cmds.map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = item.cls;
    button.dataset.cmd = item.cmd;
    button.setAttribute('aria-label', item.label || item.text);
    const prefix = createSpan('fw-cmd-prefix', '/');
    prefix.setAttribute('aria-hidden', 'true');
    button.append(prefix, item.text);
    return button;
  }));
  dom.teamActions.hidden = false;
  if (stick) dom.teamLog.scrollTop = dom.teamLog.scrollHeight;
}

function runTeamCommand(cmd) {
  if (cmd === 'contactar_familia') {
    if (!canContactFamily()) return;
    fireTrigger('action:contactar_familia', teamClock(), false, 0);
    renderTeamActions();
    return;
  }
  if (cmd === 'intervenir') {
    if (!canTriggerIntervene()) return;
    const p = langProgress();
    p.intervened = true;
    saveState();
    renderTeamActions();
    fireTrigger('action:intervenir', teamClock(), false, 0);
    onMaybeStartFinale();
  }
}

function openFromTeam(index) {
  if (index > langProgress().unlocked || state.activeChat === index) return;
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
  state.canIntervene = false;
  withoutLive(dom.teamLog, () => {
    dom.teamLog.replaceChildren();
    langProgress().fired.forEach(item => {
      const times = teamTimes(item);
      state.story.team[item.id].messages.forEach((m, i) => appendTeamMessage(m, times[i], 'restore'));
    });
  });
  renderDossier();
  renderTeamActions();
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

export function setMinimized(minimized) {
  fw.minimized = minimized;
  dom.teamWindow.classList.toggle('minimized', minimized);
  dom.windowMin.setAttribute('aria-expanded', String(!minimized));
  dom.windowMin.setAttribute('aria-label', minimized ? ui().restore : ui().minimize);
  clearUnread();
  placeWindow();
  saveWindow();
}

export function showTeamChannel() {
  if (dom.teamWindow.hidden) return;
  if (fw.tab !== 'team') setTab('team');
  if (fw.minimized) setMinimized(false);
}

function isBubble() {
  return fw.minimized && phoneQuery.matches;
}

export function notifyWindow(tab) {
  if (!fw.minimized && fw.tab === tab) return;
  fw.unread[tab]++;
  updateBadges();
  const button = dom.teamWindow.querySelector(`.fw-tab[data-tab="${tab}"]`);
  button.classList.remove('ping');
  void button.offsetWidth;
  button.classList.add('ping');
  dom.teamWindow.classList.remove('ping');
  void dom.teamWindow.offsetWidth;
  dom.teamWindow.classList.add('ping');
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
  const pos = windowPos();
  if (x === undefined) ({ x, y } = pos);
  const width = dom.teamWindow.offsetWidth;
  const height = dom.teamWindow.offsetHeight;
  if (x === null || y === null) {
    x = window.innerWidth - width - (isBubble() ? 16 : 24);
    y = phoneQuery.matches ? window.innerHeight - height - 150 : dom.chatHeader.offsetHeight + 16;
  }
  pos.x = Math.round(Math.min(Math.max(x, WINDOW_MARGIN), window.innerWidth - width - WINDOW_MARGIN));
  pos.y = Math.round(Math.min(Math.max(y, WINDOW_MARGIN), window.innerHeight - height - WINDOW_MARGIN));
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
    if (!grip || event.button !== 0 || fw.minimized) return;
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
    ? saved.minimized : window.innerWidth <= 700);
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
