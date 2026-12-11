// ---------------------------------------------------------------------------
// Sidebar, mobile drawer (with background inert), header, and new-chat toast
// ---------------------------------------------------------------------------

import { TOAST_MS } from './config.js';
import {
  avatarFor,
  createSpan,
  dom,
  formatTime,
  phoneQuery,
  plainText,
} from './dom.js';
import {
  archivedEntry,
  chatLines,
  isVanished,
  chatTimes,
  displayName,
  isAgent,
  isRead,
  editionProgress,
  lastChatIndex,
  saveState,
  state,
  ui,
  updateDocumentTitle,
  version,
} from './state.js';
import { cancelLater, later } from './timers.js';

let toastTimer = null;
let onOpenChat = () => {};
let onOpenArchived = () => {};

export function initSidebar({ openChat, openArchived }) {
  onOpenChat = openChat;
  onOpenArchived = openArchived;

  dom.chatToast.addEventListener('click', () => {
    const index = state.toastIndex;
    hideToast();
    if (index === null || index > editionProgress().unlocked) return;
    setDrawer(false);
    onOpenChat(index);
  });

  dom.chatList.addEventListener('click', event => {
    if (event.target.closest('.archive-folder')) {
      setArchiveView(true, true);
      return;
    }
    if (event.target.closest('.archive-back')) {
      setArchiveView(false, true);
      return;
    }
    const button = event.target.closest('.chat-link');
    if (!button) return;
    setDrawer(false);
    if (button.dataset.closed !== undefined) onOpenArchived(`chat:${button.dataset.closed}`);
    else if (button.dataset.archived !== undefined) onOpenArchived(Number(button.dataset.archived));
    else onOpenChat(Number(button.dataset.chat));
  });

  dom.menuButton.addEventListener('click', () => setDrawer(true));
  dom.drawerClose.addEventListener('click', () => setDrawer(false));
  dom.drawerBackdrop.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) setDrawer(false);
  });
  phoneQuery.addEventListener('change', () => setDrawer(false));
  setDrawer(false);
}

export function unlock(index) {
  const p = editionProgress();
  const before = p.unlocked;
  p.unlocked = Math.min(Math.max(p.unlocked, index), lastChatIndex());
  saveState();
  updateSidebar();
  if (p.unlocked > before) {
    window.Sound.unlock();
    // after this tick, so a team message that also opens the chat wins
    later(() => showToast(p.unlocked), 0);
  }
}

export function markRead(index) {
  const p = editionProgress();
  if (!p.read.includes(index)) p.read.push(index);
  saveState();
  updateSidebar();
}

export function showToast(index, { kind = 'chat' } = {}) {
  const chat = state.story && state.story.chats[index];
  const session = state.loggedIn && !state.introPending && !document.body.classList.contains('finale');
  if (!chat || !session || state.activeChat === index) return;
  if (kind === 'chat' && isRead(index)) return;
  const label = kind === 'message' ? ui().newMessage : ui().newChat;
  state.toastIndex = index;
  avatarFor(dom.chatToast.querySelector('.avatar'), chat.user);
  dom.chatToast.querySelector('.chat-toast-label').textContent = label;
  dom.chatToast.querySelector('.chat-toast-name').textContent = chat.user;
  dom.chatToast.setAttribute('aria-label', `${label}: ${chat.user}`);
  dom.chatToast.hidden = false;
  dom.chatToast.classList.remove('in');
  void dom.chatToast.offsetWidth; // restart the entry animation
  dom.chatToast.classList.add('in');
  cancelLater(toastTimer);
  toastTimer = later(hideToast, TOAST_MS);
}

export function hideToast() {
  cancelLater(toastTimer);
  state.toastIndex = null;
  dom.chatToast.hidden = true;
}

export function buildSidebar() {
  dom.sidebarTitle.textContent = version().title;
  dom.chatList.replaceChildren();
  state.archiveView = false;
  if (!state.story) {
    updateSidebar();
    return;
  }

  const main = document.createElement('div');
  main.className = 'chat-view chat-view-main';
  dom.chatList.appendChild(main);

  if (state.story.archived.length) {
    main.appendChild(archiveFolder());
    if (ui().rooms) {
      const label = document.createElement('p');
      label.className = 'sidebar-section';
      label.textContent = ui().rooms;
      main.appendChild(label);
      if (ui().roomsEmpty) {
        const empty = document.createElement('p');
        empty.className = 'sidebar-empty';
        empty.textContent = ui().roomsEmpty;
        main.appendChild(empty);
      }
    }
  }

  // Newest conversation first: chats unlock in order, so the latest is on top
  for (let i = state.story.chats.length - 1; i >= 1; i--) { // 0 is z's first "???", shown during the login
    main.appendChild(sidebarButton(state.story.chats[i].user, { chat: i }));
  }

  if (state.story.archived.length) {
    const view = document.createElement('div');
    view.className = 'chat-view chat-view-archive';
    view.hidden = true;
    const head = document.createElement('div');
    head.className = 'archive-head';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'icon-button archive-back';
    back.setAttribute('aria-label', ui().back);
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 6l-6 6 6 6"/></svg><span class="archive-back-badge" hidden></span>';
    const title = document.createElement('div');
    title.className = 'archive-head-text';
    title.append(createSpan('archive-head-title', ui().archived), createSpan('archive-head-count', ''));
    head.append(back, title);
    view.appendChild(head);
    if (ui().archivedNote) {
      const note = document.createElement('p');
      note.className = 'archive-note';
      note.textContent = ui().archivedNote;
      view.appendChild(note);
    }
    // A chat that vanished ([desaparece]) is archived, emptied, once it ends; newest first
    for (let i = state.story.chats.length - 1; i >= 1; i--) {
      if (!state.story.chats[i].vanishes) continue;
      const button = sidebarButton(state.story.chats[i].user, { closed: i });
      button.classList.add('archived', 'locked');
      view.appendChild(button);
    }
    state.story.archived.forEach((entry, i) => {
      const button = sidebarButton(entry.user, { archived: i });
      button.classList.add('archived');
      if (entry.corrupt) button.classList.add('corrupt');
      else if (!Array.isArray(entry.messages)) button.classList.add('locked');
      view.appendChild(button);
    });
    dom.chatList.appendChild(view);
  }
  updateSidebar();
}

function archiveFolder() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'archive-folder hidden';
  const icon = createSpan('archive-icon', '');
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/></svg>';
  const top = createSpan('chat-row', '');
  top.append(createSpan('chat-name', ui().archived), createSpan('archive-count', ''));
  const bottom = createSpan('chat-row', '');
  bottom.append(createSpan('chat-preview', ''));
  const body = createSpan('chat-body', '');
  body.append(top, bottom);
  button.append(icon, body);
  return button;
}

export function setArchiveView(open, focus = false) {
  state.archiveView = open;
  updateSidebar();
  if (!focus) return;
  const target = open ? dom.chatList.querySelector('.archive-back')
                      : dom.chatList.querySelector('.archive-folder');
  if (target) target.focus({ preventScroll: true });
  dom.chatList.scrollTop = 0;
}

function sidebarButton(label, data) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chat-link hidden';
  Object.assign(button.dataset, data);
  const top = createSpan('chat-row', '');
  top.append(createSpan('chat-name', label), createSpan('chat-time', ''));
  const bottom = createSpan('chat-row', '');
  bottom.append(createSpan('chat-preview', ''), createSpan('chat-mark', ''));
  const body = createSpan('chat-body', '');
  body.append(top, bottom);
  button.append(avatarFor(createSpan('avatar', ''), label), body);
  button.firstChild.setAttribute('aria-hidden', 'true');
  return button;
}

export function updateSidebar() {
  const finale = document.body.classList.contains('finale');
  const session = state.loggedIn && !state.introPending && !finale && state.story !== null;
  const { unlocked, read } = editionProgress();
  dom.chatList.querySelectorAll('.chat-link').forEach(button => {
    const closed = button.dataset.closed !== undefined;
    const archived = closed || button.dataset.archived !== undefined;
    const index = Number(closed ? button.dataset.closed : archived ? button.dataset.archived : button.dataset.chat);
    const gone = !archived && state.story.chats[index].vanishes && read.includes(index);
    const visible = session && !gone && (closed ? read.includes(index) : archived || index <= unlocked);
    const active = closed ? state.activeArchived === `chat:${index}`
      : archived ? index === state.activeArchived : index === state.activeChat;
    const run = !archived ? state.runs.get(index) : null;
    const unread = run ? run.unread : 0;
    const hasUnread = unread > 0;
    const done = !archived && read.includes(index) && !hasUnread;
    const unopened = !archived && !run && !read.includes(index);
    const isNew = !archived && visible && !active && (hasUnread || unopened);
    setVisible(button, visible);
    button.classList.toggle('active', active);
    button.classList.toggle('read', done);
    button.classList.toggle('new', isNew);
    const mark = button.querySelector('.chat-mark');
    if (mark) mark.textContent = isNew && hasUnread ? String(unread) : '';
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    if (visible) updatePreview(button);
  });
  dom.chatList.querySelectorAll('.sidebar-section').forEach(el => el.classList.toggle('hidden', !session));
  dom.chatList.querySelectorAll('.sidebar-empty').forEach(el => el.classList.toggle('hidden', !session || unlocked >= 1));
  const anyNew = Boolean(dom.chatList.querySelector('.chat-link.new'));
  updateArchive(session, anyNew);
  dom.menuBadge.hidden = !anyNew;
  dom.sidebarSid.hidden = !(isAgent() && session);
  updateHeader();
  updateDocumentTitle();
}

function updateArchive(session, anyNew) {
  const main = dom.chatList.querySelector('.chat-view-main');
  const view = dom.chatList.querySelector('.chat-view-archive');
  if (!view) {
    if (main) main.hidden = false;
    return;
  }
  // Chats archived on ending count as rooms she has already seen
  const { archives, read } = editionProgress();
  const closed = read.filter(i => state.story.chats[i] && state.story.chats[i].vanishes).length;
  const total = state.story.archived.length + closed;
  const seen = archives.length + closed;
  const folder = main.querySelector('.archive-folder');
  setVisible(folder, session);
  folder.querySelector('.archive-count').textContent = String(total);
  folder.querySelector('.chat-preview').textContent = ui().archivedSeen
    ? ui().archivedSeen(seen, total) : '';
  folder.classList.toggle('active', state.activeArchived !== null);
  view.querySelector('.archive-head-count').textContent = ui().archivedCount ? ui().archivedCount(total) : '';
  view.querySelector('.archive-back-badge').hidden = !anyNew;
  view.querySelectorAll('.chat-link').forEach(button => {
    button.classList.toggle('seen', button.dataset.closed !== undefined
      || archives.includes(Number(button.dataset.archived)));
  });
  const showArchive = state.archiveView && session;
  const wasArchive = !view.hidden;
  view.hidden = !showArchive;
  main.hidden = showArchive;
  if (showArchive !== wasArchive) {
    const shown = showArchive ? view : main;
    shown.classList.add('entering');
    shown.addEventListener('animationend', () => shown.classList.remove('entering'), { once: true });
  }
}

function setVisible(button, visible) {
  if (visible && button.classList.contains('hidden')) {
    button.classList.add('show');
    setTimeout(() => button.classList.remove('show'), 2600);
  }
  if (!visible) button.classList.remove('show');
  button.classList.toggle('hidden', !visible);
  button.tabIndex = visible ? 0 : -1;
  if (visible) button.removeAttribute('aria-hidden');
  else button.setAttribute('aria-hidden', 'true');
}

function updatePreview(button) {
  const preview = button.querySelector('.chat-preview');
  const time = button.querySelector('.chat-time');
  let line = null;
  let at = null;
  if (button.dataset.closed !== undefined) {
    line = { sender: 'admin', message: ui().locked };
    const { at } = archivedEntry(`chat:${button.dataset.closed}`);
    time.textContent = Number.isFinite(at) ? formatTime(at) : '';
  } else if (button.dataset.archived !== undefined) {
    const entry = state.story.archived[Number(button.dataset.archived)];
    if (entry.corrupt) {
      line = { sender: 'admin', message: ui().archivedChat || ui().archived };
    } else if (Array.isArray(entry.messages) && entry.messages.length) {
      line = entry.messages[entry.messages.length - 1];
    } else {
      line = { sender: 'admin', message: ui().locked };
    }
    time.textContent = entry.date || '';
  } else {
    const index = Number(button.dataset.chat);
    const run = state.runs.get(index);
    if (run && run.unread > 0) {
      line = { sender: 'admin', message: ui().newMessage };
      at = run.shown > 0 ? run.times[run.shown - 1] : null;
    } else if (isRead(index)) {
      const lines = chatLines(state.story.chats[index]);
      const times = chatTimes(index);
      const last = lastIndexWhere(lines, lines.length, m => !isVanished(index, m));
      line = lines[last];
      at = last >= 0 ? times[last] : null;
    } else if (run && run.shown > 0) {
      const last = lastIndexWhere(run.messages, run.shown, m => !run.gone.has(m));
      line = run.messages[last];
      at = last >= 0 ? run.times[last] : null;
    } else if (button.classList.contains('new')) {
      line = { sender: 'admin', message: ui().newChat };
    }
    time.textContent = at === null ? '' : formatTime(at);
  }

  preview.replaceChildren();
  preview.classList.toggle('system', Boolean(line) && line.sender === 'admin');
  if (!line) return;
  if (line.sender !== 'admin') preview.appendChild(createSpan('chat-who', `${displayName(line.sender)}: `));
  preview.append(plainText(line.message));
}

// Index of the last of the first `count` lines that passes ok, or -1
function lastIndexWhere(lines, count, ok) {
  for (let i = count - 1; i >= 0; i--) if (ok(lines[i])) return i;
  return -1;
}

export function previewChat(index) {
  const button = dom.chatList.querySelector(`.chat-link[data-chat="${index}"]`);
  if (button && !button.classList.contains('hidden')) updatePreview(button);
}

export function updateHeader(typing = dom.log.querySelectorAll('.typing-indicator')) {
  let name = null;
  if (state.activeArchived !== null && state.story) name = archivedEntry(state.activeArchived).user;
  else if (state.activeChat !== null && state.story) name = state.story.chats[state.activeChat].user;

  dom.chatHeader.classList.toggle('idle', name === null);
  dom.chatTitle.textContent = name === null
    ? version().title
    : (isAgent() && state.activeChat !== null ? `z ↔ ${name}` : name);
  avatarFor(dom.chatAvatar, name);
  dom.chatAvatar.hidden = name === null;

  const typingList = !typing ? []
    : (typing instanceof Element ? [typing] : [...typing]);
  const typers = [...new Set(typingList.map(el => displayName(el.dataset.sender)))];

  let status = '';
  if (typers.length === 1) {
    status = `${typers[0]} ${ui().typing}…`;
  } else if (typers.length > 1) {
    status = `${typers.join(', ')} ${ui().typingPlural || ui().typing}…`;
  } else if (name !== null) {
    const people = new Set();
    dom.log.querySelectorAll('.message-container').forEach(m => {
      if (m.dataset.sender !== 'admin') people.add(displayName(m.dataset.sender));
    });
    status = [...people].join(', ');
  }
  dom.chatStatus.textContent = status;
  dom.chatStatus.classList.toggle('typing', typers.length > 0);
}

export function setDrawer(open) {
  const phone = phoneQuery.matches;
  const shown = open && phone;
  const wasShown = document.body.classList.contains('drawer-open');
  document.body.classList.toggle('drawer-open', shown);
  dom.drawerBackdrop.hidden = !shown;
  dom.menuButton.setAttribute('aria-expanded', String(shown));
  dom.sidebar.inert = phone && !shown;
  // Isolate background panes while the mobile drawer is open so keyboard focus stays inside
  dom.scroller.inert = shown;
  dom.teamWindow.inert = shown;
  if (shown && !wasShown) {
    const view = '.chat-view:not([hidden])';
    const target = dom.chatList.querySelector(`${view} .chat-link.active:not(.hidden), ${view} .chat-link.new, ${view} .archive-back, ${view} .chat-link:not(.hidden)`);
    (target || dom.drawerClose).focus({ preventScroll: true });
  } else if (!shown && wasShown &&
             (dom.sidebar.contains(document.activeElement) || document.activeElement === document.body)) {
    dom.menuButton.focus({ preventScroll: true });
  }
}
