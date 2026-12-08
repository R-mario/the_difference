// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// One entry per version, picked on the login screen and fixed afterwards:
// its data file, the sidebar title and the UI texts.
//
// Classic versions (es, en) load a plain list of chats and take the sidebar
// labels from `users` (users[i - 1] is the label of chat i; chat 0 is z's
// first "???", shown during the login). The chat order differs between them
// (the Spanish adaptation reorders and replaces some conversations: ES has
// user11344 where EN has surpr, and flickspirals comes later), so the same
// index is not the same conversation in both files.
//
// The investigation version (`agent: true`) loads a whole case file: the
// chats with their sidebar labels, the evidence, the team channel, the
// archived chats and the interactive finale (see README).
//
// Progress is stored per version. The session (logged in or not) and the
// chosen version are global.
const UI_ES = {
  language: 'Versión',
  loginTitle: 'Conexión entrante',
  credit: ['Inspirado en ', 'The Difference', ', de qntm'],
  reply: 'Responde a z…',
  send: 'Enviar',
  signedOn: 'i se ha conectado',
  typing: 'está escribiendo',
  skip: 'Saltar',
  chats: 'Conversaciones',
  close: 'Cerrar',
  newChat: 'Nueva conversación',
  pick: 'Elige una conversación',
  back: 'Volver',
  loadError: 'No se han podido cargar las conversaciones. Recarga la página para intentarlo de nuevo.',
};

const LANGS = {
  es: {
    htmlLang: 'es',
    file: 'chats_es_adaptacion.json',
    title: 'FreeMe',
    users: ['jvicehan', 'bleepening', 'user11344', 'pimpimq', 'flickspirals',
            'yottagod', 'hazygun', 'aredshadow', 'i'],
    ui: UI_ES,
  },
  en: {
    htmlLang: 'en',
    file: 'chats.json',
    title: 'FreeMe',
    users: ['jvicehan', 'bleepening', 'flickspirals', 'pimpimq', 'yottagod',
            'surpr', 'hazygun', 'aredshadow', 'i'],
    ui: {
      language: 'Version',
      loginTitle: 'Incoming connection',
      credit: ['', 'The Difference', ', by qntm'],
      reply: 'Reply to z…',
      send: 'Send',
      signedOn: 'i signed on',
      typing: 'is typing',
      skip: 'Skip',
      chats: 'Chats',
      close: 'Close',
      newChat: 'New conversation',
      pick: 'Pick a conversation',
      back: 'Back',
      loadError: 'The conversations could not be loaded. Reload the page to try again.',
    },
  },
  inv: {
    htmlLang: 'es',
    file: 'investigacion_es.json',
    agent: true,
    title: 'FreeMe',
    ui: {
      ...UI_ES,
      loginTitle: 'Tráfico interceptado',
      hold: 'Mantén pulsado para entrar como admin',
      holdHelp: 'Mantén pulsado el botón (o la barra espaciadora) hasta que se llene.',
      granted: 'Acceso concedido',
      signedOn: 'admin conectado · invisible',
      closed: 'Conexión cerrada',
      retracted: 'mensaje eliminado',
      pagerHint: 'q · salir',
      cliJoined: 'ha abierto una sesión',
      restarting: 'reiniciando servicio…',
      restart: 'Volver a empezar',
      endCredit: {
        before: 'Inspirado en ',
        title: 'The Difference',
        by: ', de qntm (',
        link: { text: 'qntm.org', href: 'https://qntm.org' },
        middle: '), incluido en ',
        book: 'Valuable Humans in Transit and Other Stories',
        after: '. Proyecto no oficial.',
      },
      dossierEmpty: 'Sin datos todavía.',
      unverified: 'sin verificar',
      minimize: 'Minimizar',
      restore: 'Abrir el canal',
      archived: 'Archivados',
      archivedChat: 'Archivado',
      archivedNote: 'Salas cerradas por el host. Solo lectura.',
      archivedCount: n => `${n} salas`,
      archivedSeen: (seen, n) => `${seen} de ${n} revisadas`,
      rooms: 'Salas activas',
      pick: '',
      locked: 'Datos borrados',
      lockedText: 'El contenido de esta sala fue eliminado por el host.',
      corrupt: 'Registro dañado · datos corruptos',
      corruptEnd: 'fin del fragmento legible',
    },
  },
};
const DEFAULT_LANG = 'en';
const STORAGE_KEY = 'the-difference';

// Fictional clock, in seconds since midnight. Each chat starts CHAT_GAP after
// the previous one ends, and messages advance it by their mean delay, so the
// times are the same whether a chat is animated or shown at once.
const CLOCK_START = 2 * 3600 + 17 * 60; // 02:17
const CHAT_GAP = 41 * 60;

const TYPING_MIN = 500;      // waits shorter than this (ms) get no typing indicator
const TYPING_START = 0.3;    // fraction of the wait before the indicator appears
const INTERRUPT_HOLD = 1100;  // ms an interrupted typer keeps typing before stopping
const INTERRUPT_QUIET = 1300; // ms of silence before it starts typing again
const SCROLL_SLACK = 80;     // px from the bottom that still count as "at the bottom"
const TEAM_LEAD = 1500;      // ms before the team reacts to a trigger
const DRAFT_CHAR = 55;       // mean ms per character the agent types (channel and finale)
const DRAFT_SEND = 450;      // ms between the last character and sending it
const OVERLAP_RESUME = 700;  // ms the agent waits to finish a line the partner beat
const WINDOW_KEY = 'the-difference-window';  // position of the floating window
const WINDOW_MARGIN = 8;     // px the floating window keeps from the viewport edges
const CLOSING_PAUSE = 3000;  // ms between the end of the finale and the closing screen
const TV_OFF_MS = 1100;      // old-TV switch-off animation (see .tv-off in style.css)
const TV_ON_MS = 700;        // and its reverse
const ERASE_CHAR = 32;       // ms per character when the agent deletes a line
const ERASE_PAUSE = 900;     // ms of hesitation before deleting it
const OUTPUT_LINE = 22;      // ms between lines of terminal output
const ENDING_STEP = 1800;    // ms between the lines of the ending screen
const HOLD_MS = 1400;        // how long the agent holds to slip in as admin
const TOAST_MS = 7000;       // how long the new-conversation notice stays up

// Evidence markup inside a message: {{key|text}}
const EVIDENCE_RE = /\{\{([\w-]+)\|([^}]*)\}\}/g;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let lang = DEFAULT_LANG;
let loggedIn = false;
let progress = {};          // version -> { unlocked, read, evidence, fired, events, archives, intervened, ended }
let introPending = false;   // logged in, but the login animation is still running
let story = null;           // data of the current version, once loaded (see loadStory)
let activeChat = null;      // index of the chat being shown
let activeArchived = null;  // index of the archived chat being shown
let archiveView = false;    // the sidebar shows the archived chats instead of the active ones
let run = null;             // chat being animated: { chatIndex, messages, times, shown, finished, ... }
let runId = 0;              // identifies the current run, to discard stale ones
let timers = [];            // pending timeouts of the current run
const storyCache = {};      // version -> story

// Investigation version only
const team = { queue: [], timers: [], current: null, draft: null, draftTimer: null };
// pos: the open window (and the minimized bar on desktop); bubble: the
// minimized circle on phones, which keeps its own place
const fw = {
  tab: 'team', minimized: false,
  pos: { x: null, y: null }, bubble: { x: null, y: null },
  unread: { team: 0, dossier: 0 },
};
let verified = {};          // evidence key -> { status, tone }, from the team messages shown

const sidebar = document.getElementById('chat-list');
const sidebarTitle = document.getElementById('sidebar-title');
const chatList = document.getElementById('chat-links');
const sidebarSid = document.getElementById('sidebar-sid');
const drawerClose = document.getElementById('drawer-close');
const drawerBackdrop = document.getElementById('drawer-backdrop');
const chatHeader = document.getElementById('chat-header');
const menuButton = document.getElementById('menu-button');
const menuBadge = document.getElementById('menu-badge');
const chatAvatar = document.getElementById('chat-avatar');
const chatTitle = document.getElementById('chat-title');
const chatStatus = document.getElementById('chat-status');
const phoneQuery = window.matchMedia('(max-width: 700px)');
const chatToast = document.getElementById('chat-toast');
const scroller = document.getElementById('chat-content');
const log = document.getElementById('chat-messages');
const skipButton = document.getElementById('skip-button');
const composerForm = document.getElementById('composer');
const composerInput = document.getElementById('composer-input');
const teamWindow = document.getElementById('team-window');
const teamBar = teamWindow.querySelector('.fw-bar');
const teamLog = document.getElementById('team-log');
const teamDraft = document.getElementById('team-draft');
const windowMin = document.getElementById('fw-min');
const dossierList = document.getElementById('dossier-list');
const screenEl = document.querySelector('.chat-container');
const terminal = document.getElementById('terminal');
const termLog = document.getElementById('term-log');
const termHint = document.getElementById('term-hint');

function version() {
  return LANGS[lang];
}

function ui() {
  return version().ui;
}

function isAgent() {
  return Boolean(story && story.agent);
}

function lastChatIndex() {
  return story.chats.length - 1;
}

// ---------------------------------------------------------------------------
// Progress (localStorage is optional: every access is guarded)
// ---------------------------------------------------------------------------

function langProgress() {
  if (!progress[lang]) progress[lang] = emptyProgress();
  return progress[lang];
}

function emptyProgress() {
  return { unlocked: 0, read: [], evidence: {}, fired: [], events: [], archives: [],
           intervened: false, ended: false };
}

function isRead(index) {
  return langProgress().read.includes(index);
}

function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (e) { /* storage unavailable or corrupt */ }
  if (!saved || typeof saved !== 'object') return;

  if (Object.hasOwn(LANGS, saved.lang)) lang = saved.lang;
  loggedIn = saved.loggedIn === true;
  Object.keys(LANGS).forEach(code => {
    const p = saved.progress && saved.progress[code];
    if (!p || typeof p !== 'object') return;
    const read = Array.isArray(p.read) ? p.read.filter(i => Number.isInteger(i) && i >= 1) : [];
    // A read chat always unlocks the next one, even if the page was closed
    // during the pause before the unlock (clamped once the chats are loaded)
    const unlocked = Math.max(Number.isInteger(p.unlocked) ? p.unlocked : 0,
                              ...read.map(i => i + 1));
    progress[code] = {
      unlocked,
      read,
      evidence: p.evidence && typeof p.evidence === 'object' ? p.evidence : {},
      fired: Array.isArray(p.fired)
        ? p.fired.filter(f => f && Number.isInteger(f.id) && typeof f.time === 'number')
        : [],
      events: Array.isArray(p.events) ? p.events.filter(e => typeof e === 'string') : [],
      archives: Array.isArray(p.archives) ? p.archives.filter(i => Number.isInteger(i) && i >= 0) : [],
      intervened: p.intervened === true,
      ended: p.ended === true,
    };
  });
}

// Drop what does not fit the loaded chats (e.g. after editing the JSON)
function clampProgress() {
  const p = langProgress();
  const last = lastChatIndex();
  p.read = p.read.filter(i => i <= last);
  p.unlocked = Math.min(Math.max(p.unlocked, firstUnlocked()), last);
  p.fired = p.fired.filter(f => f.id < story.team.length);
  p.archives = p.archives.filter(i => i < story.archived.length);
}

// The first chat is open from the start, unless the case keeps it locked
// until the team channel unlocks it ("case": { "startLocked": true })
function firstUnlocked() {
  return story.case.startLocked ? 0 : 1;
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, loggedIn, progress }));
  } catch (e) { /* storage unavailable */ }
}

function unlock(index) {
  const p = langProgress();
  const before = p.unlocked;
  p.unlocked = Math.min(Math.max(p.unlocked, index), lastChatIndex());
  saveState();
  updateSidebar();
  if (p.unlocked > before) {
    Sound.unlock();
    // after this tick, so a team message that also opens the chat wins
    later(() => showToast(p.unlocked), 0);
  }
}

// ---------------------------------------------------------------------------
// New-conversation notice: stays in view even with the list scrolled down
// to the archived chats or the drawer closed
// ---------------------------------------------------------------------------

let toastIndex = null;
let toastTimer = null;

function showToast(index) {
  const chat = story && story.chats[index];
  const session = loggedIn && !introPending && !document.body.classList.contains('finale');
  if (!chat || !session || activeChat === index || isRead(index)) return;
  toastIndex = index;
  avatarFor(chatToast.querySelector('.avatar'), chat.user);
  chatToast.querySelector('.chat-toast-label').textContent = ui().newChat;
  chatToast.querySelector('.chat-toast-name').textContent = chat.user;
  chatToast.setAttribute('aria-label', `${ui().newChat}: ${chat.user}`);
  chatToast.hidden = false;
  chatToast.classList.remove('in');
  void chatToast.offsetWidth; // restart the entry animation
  chatToast.classList.add('in');
  cancelLater(toastTimer);
  toastTimer = later(hideToast, TOAST_MS);
}

function hideToast() {
  cancelLater(toastTimer);
  toastIndex = null;
  chatToast.hidden = true;
}

chatToast.addEventListener('click', () => {
  const index = toastIndex;
  hideToast();
  if (index === null || index > langProgress().unlocked) return;
  setDrawer(false);
  openChat(index);
});

function markRead(index) {
  const p = langProgress();
  if (!p.read.includes(index)) p.read.push(index);
  saveState();
  updateSidebar();
}

// ---------------------------------------------------------------------------
// Story data
// ---------------------------------------------------------------------------

// Story of the current version, or null if it could not be loaded:
// { agent, chats: [{ user, messages, finale }], case, evidence, team, archived }
async function loadStory() {
  const code = lang;
  if (storyCache[code]) return storyCache[code];
  const { file } = LANGS[code];
  try {
    const response = await fetch(file);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    storyCache[code] = normalizeStory(LANGS[code], await response.json());
    return storyCache[code];
  } catch (error) {
    console.error(`Error loading ${file}:`, error);
    return null;
  }
}

function normalizeStory(v, data) {
  if (!v.agent) {
    if (!Array.isArray(data)) throw new Error('unexpected format');
    return {
      agent: false,
      chats: data.map((messages, i) => ({ user: i ? v.users[i - 1] : null, messages, finale: null })),
      case: {}, evidence: {}, team: [], archived: [],
    };
  }
  if (!data || !Array.isArray(data.chats)) throw new Error('unexpected format');
  return {
    agent: true,
    chats: data.chats.map(c => ({
      user: c.user || null,
      messages: Array.isArray(c.messages) ? c.messages : [],
      finale: Array.isArray(c.finale) ? c.finale : null,
    })),
    case: data.case || {},
    evidence: data.evidence || {},
    team: Array.isArray(data.team) ? data.team : [],
    archived: Array.isArray(data.archived) ? data.archived : [],
  };
}

// Display name of a sender: "agent" and "partner" are the case's agents
function senderName(sender) {
  if (sender === 'agent') return (story && story.case.agent) || 'agent';
  if (sender === 'partner') return (story && story.case.partner) || 'partner';
  return sender;
}

// Name of a sender inside the chat: the agent signs as the case's chatName
function displayName(sender) {
  if (sender === 'agent' && story && story.case.chatName) return story.case.chatName;
  return senderName(sender);
}

// Split a text with evidence markup into [{ text, key? }]
function parseText(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(EVIDENCE_RE)) {
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ text: match[2], key: match[1] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

function plainText(text) {
  return text.replace(EVIDENCE_RE, '$2');
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

function buildSidebar() {
  sidebarTitle.textContent = version().title;
  chatList.replaceChildren();
  archiveView = false;
  if (!story) {
    updateSidebar();
    return;
  }

  // Two views: the active chats (with a folder for the archived ones) and,
  // inside the folder, the archived chats
  const main = document.createElement('div');
  main.className = 'chat-view chat-view-main';
  chatList.appendChild(main);

  if (story.archived.length) {
    main.appendChild(archiveFolder());
    if (ui().rooms) {
      const label = document.createElement('p');
      label.className = 'sidebar-section';
      label.textContent = ui().rooms;
      main.appendChild(label);
    }
  }

  story.chats.forEach((chat, i) => {
    if (i === 0) return; // z's first "???", shown during the login
    main.appendChild(sidebarButton(chat.user, { chat: i }));
  });

  if (story.archived.length) {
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
    story.archived.forEach((entry, i) => {
      const button = sidebarButton(entry.user, { archived: i });
      button.classList.add('archived');
      if (entry.corrupt) button.classList.add('corrupt');
      else if (!Array.isArray(entry.messages)) button.classList.add('locked');
      view.appendChild(button);
    });
    chatList.appendChild(view);
  }
  updateSidebar();
}

// The row that opens the archived chats, like a messenger's "Archived"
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

// Show the archived chats (true) or the active ones (false) in the sidebar
function setArchiveView(open, focus = false) {
  archiveView = open;
  updateSidebar();
  if (!focus) return;
  const target = open ? chatList.querySelector('.archive-back')
                      : chatList.querySelector('.archive-folder');
  if (target) target.focus({ preventScroll: true });
  chatList.scrollTop = 0;
}

// A conversation in the list: avatar, name and time, last line and a mark
// (new, read or locked)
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

// Initial on a colour of its own, the same for a name every time. i gets
// its cold square instead.
function avatarFor(el, name) {
  let hue = 0;
  for (const ch of name || '') hue = (hue * 31 + ch.codePointAt(0)) % 360;
  el.style.setProperty('--hue', hue);
  el.textContent = name ? name[0].toUpperCase() : '';
  el.classList.toggle('i', name === 'i');
  return el;
}

function updateSidebar() {
  const finale = document.body.classList.contains('finale');
  const session = loggedIn && !introPending && !finale && story !== null;
  const { unlocked, read } = langProgress();
  chatList.querySelectorAll('.chat-link').forEach(button => {
    const archived = button.dataset.archived !== undefined;
    const index = Number(archived ? button.dataset.archived : button.dataset.chat);
    const visible = session && (archived || index <= unlocked);
    const active = archived ? index === activeArchived : index === activeChat;
    const done = !archived && read.includes(index);
    setVisible(button, visible);
    button.classList.toggle('active', active);
    button.classList.toggle('read', done);
    button.classList.toggle('new', !archived && visible && !active && !done);
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    if (visible) updatePreview(button);
  });
  chatList.querySelectorAll('.sidebar-section').forEach(el => el.classList.toggle('hidden', !session));
  const anyNew = Boolean(chatList.querySelector('.chat-link.new'));
  updateArchive(session, anyNew);
  menuBadge.hidden = !anyNew;
  sidebarSid.hidden = !(isAgent() && session);
  updateHeader();
}

// The archive folder and its view: counts, and which view is shown
function updateArchive(session, anyNew) {
  const main = chatList.querySelector('.chat-view-main');
  const view = chatList.querySelector('.chat-view-archive');
  if (!view) {
    if (main) main.hidden = false;
    return;
  }
  const total = story.archived.length;
  const seen = langProgress().archives;
  const folder = main.querySelector('.archive-folder');
  setVisible(folder, session);
  folder.querySelector('.archive-count').textContent = String(total);
  folder.querySelector('.chat-preview').textContent = ui().archivedSeen
    ? ui().archivedSeen(seen.length, total) : '';
  folder.classList.toggle('active', activeArchived !== null);
  view.querySelector('.archive-head-count').textContent = ui().archivedCount ? ui().archivedCount(total) : '';
  view.querySelector('.archive-back-badge').hidden = !anyNew;
  view.querySelectorAll('.chat-link').forEach(button => {
    button.classList.toggle('seen', seen.includes(Number(button.dataset.archived)));
  });
  const showArchive = archiveView && session;
  const wasArchive = !view.hidden;
  view.hidden = !showArchive;
  main.hidden = showArchive;
  if (showArchive !== wasArchive) {
    const shown = showArchive ? view : main;
    shown.classList.add('entering');
    shown.addEventListener('animationend', () => shown.classList.remove('entering'), { once: true });
  }
}

// A row that just appeared plays its entrance once ("show"), and loses the
// class afterwards so that showing its view again does not replay it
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

// The last line of a conversation and its time, under its name. Only what
// has already been read: a new chat just says so.
function updatePreview(button) {
  const preview = button.querySelector('.chat-preview');
  const time = button.querySelector('.chat-time');
  let line = null;
  let at = null;
  if (button.dataset.archived !== undefined) {
    const entry = story.archived[Number(button.dataset.archived)];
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
    if (isRead(index)) {
      const lines = chatLines(story.chats[index]);
      const times = chatTimes(index);
      line = lines[lines.length - 1];
      at = times[times.length - 1];
    } else if (run && run.chatIndex === index && run.shown > 0) {
      line = run.messages[run.shown - 1];
      at = run.times[run.shown - 1];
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

function previewChat(index) {
  const button = chatList.querySelector(`.chat-link[data-chat="${index}"]`);
  if (button && !button.classList.contains('hidden')) updatePreview(button);
}

chatList.addEventListener('click', event => {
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
  if (button.dataset.archived !== undefined) openArchived(Number(button.dataset.archived));
  else openChat(Number(button.dataset.chat));
});

// ---------------------------------------------------------------------------
// Chat header: who you are reading, who is in, who is typing
// ---------------------------------------------------------------------------

function updateHeader(typing = log.querySelector('.typing-indicator')) {
  let name = null;
  if (activeArchived !== null && story) name = story.archived[activeArchived].user;
  else if (activeChat !== null && story) name = story.chats[activeChat].user;

  chatHeader.classList.toggle('idle', name === null);
  chatTitle.textContent = name === null ? version().title : name;
  avatarFor(chatAvatar, name);
  chatAvatar.hidden = name === null;

  let status = '';
  if (typing) {
    status = `${displayName(typing.dataset.sender)} ${ui().typing}…`;
  } else if (name !== null) {
    const people = new Set();
    log.querySelectorAll('.message-container').forEach(m => {
      if (m.dataset.sender !== 'admin') people.add(displayName(m.dataset.sender));
    });
    status = [...people].join(', ');
  }
  chatStatus.textContent = status;
  chatStatus.classList.toggle('typing', Boolean(typing));
}

// ---------------------------------------------------------------------------
// Drawer (phones): the conversation list slides in from the left
// ---------------------------------------------------------------------------

function setDrawer(open) {
  const phone = phoneQuery.matches;
  const shown = open && phone;
  const wasShown = document.body.classList.contains('drawer-open');
  document.body.classList.toggle('drawer-open', shown);
  drawerBackdrop.hidden = !shown;
  menuButton.setAttribute('aria-expanded', String(shown));
  sidebar.inert = phone && !shown;
  if (shown && !wasShown) {
    const view = '.chat-view:not([hidden])';
    const target = chatList.querySelector(`${view} .chat-link.active:not(.hidden), ${view} .chat-link.new, ${view} .archive-back, ${view} .chat-link:not(.hidden)`);
    (target || drawerClose).focus({ preventScroll: true });
  } else if (!shown && wasShown &&
             (sidebar.contains(document.activeElement) || document.activeElement === document.body)) {
    menuButton.focus({ preventScroll: true });
  }
}

menuButton.addEventListener('click', () => setDrawer(true));
drawerClose.addEventListener('click', () => setDrawer(false));
drawerBackdrop.addEventListener('click', () => setDrawer(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) setDrawer(false);
});
phoneQuery.addEventListener('change', () => setDrawer(false));
setDrawer(false);

// ---------------------------------------------------------------------------
// Version (language)
// ---------------------------------------------------------------------------

// A made-up session id shown under the sidebar title in admin mode, the same for the whole visit
let sid = null;
function sessionId() {
  if (!sid) sid = Array.from({ length: 6 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return sid;
}

function applyVersion() {
  hideToast();
  document.documentElement.lang = version().htmlLang;
  skipButton.textContent = ui().skip;
  menuButton.setAttribute('aria-label', ui().chats);
  drawerClose.setAttribute('aria-label', ui().close);
  log.dataset.empty = ui().pick || '';
  sidebarSid.textContent = `sid ${sessionId()}`;
  story = storyCache[lang] || null;
  document.body.classList.toggle('mode-agent', Boolean(version().agent));
  buildSidebar();
}

// The version is chosen on the login screen and is fixed once logged in:
// the selector only exists there
function onVersionChange(event) {
  const code = event.target.value;
  if (!Object.hasOwn(LANGS, code) || loggedIn) return;
  const input = document.getElementById('login-input');
  const draft = input ? input.value : '';
  lang = code;
  saveState();
  applyVersion();
  renderLogin({ draft, instant: true });
  document.getElementById('language-select').focus();
}

// ---------------------------------------------------------------------------
// Pausable timers: everything that moves on its own (chats, team channel,
// finale) waits while the tab is hidden, as the music does, and resumes
// where it left off
const pausable = new Map();   // id -> { fn, due, left, native }
let nextLaterId = 1;
let paused = document.hidden;

// Admin.speed (admin.js) shortens every wait, for debugging
function later(fn, ms = 0) {
  const id = nextLaterId++;
  const entry = { fn, due: 0, left: Math.max(0, ms) / Admin.speed, native: null };
  pausable.set(id, entry);
  if (!paused) armLater(id, entry);
  return id;
}

function armLater(id, entry) {
  entry.due = performance.now() + entry.left;
  entry.native = setTimeout(() => {
    pausable.delete(id);
    entry.fn();
  }, entry.left);
}

function cancelLater(id) {
  const entry = pausable.get(id);
  if (!entry) return;
  clearTimeout(entry.native);
  pausable.delete(id);
}

// The admin speed changed: pending waits shrink or grow by the same factor
function rescaleLater(factor) {
  pausable.forEach((entry, id) => {
    if (paused) {
      entry.left *= factor;
      return;
    }
    clearTimeout(entry.native);
    entry.left = Math.max(0, entry.due - performance.now()) * factor;
    armLater(id, entry);
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden === paused) return;
  paused = document.hidden;
  pausable.forEach((entry, id) => {
    if (paused) {
      clearTimeout(entry.native);
      entry.left = Math.max(0, entry.due - performance.now());
    } else {
      armLater(id, entry);
    }
  });
});

// ---------------------------------------------------------------------------
// Runs (timers of the chat or login animation being played)
// ---------------------------------------------------------------------------

// Timeouts only fire if their run is still the current one
function schedule(fn, ms) {
  const myRun = runId;
  timers.push(later(() => {
    if (myRun === runId) fn();
  }, ms));
}

function cancelTimers() {
  timers.forEach(cancelLater);
  timers = [];
}

// Stop the current run and leave a coherent state behind
function stopRun() {
  runId++;
  cancelTimers();
  if (introPending) finishIntro();
  if (run && run.finished && run.chatIndex < lastChatIndex()) unlock(run.chatIndex + 1);
  run = null;
  activeChat = null;
  activeArchived = null;
  removeTyping();
  skipButton.hidden = true;
  document.body.classList.remove('finale', 'intervening');
  resetScreen();
  setComposer('observer');
  updateSidebar();
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

function isNearBottom() {
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= SCROLL_SLACK;
}

// Run fn, and follow the new content only if the reader was already at the bottom
function keepAtBottom(fn) {
  const stick = isNearBottom();
  fn();
  if (stick) scroller.scrollTop = scroller.scrollHeight;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60) % (24 * 60);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

// Append a message (to the chat log, or to `target`), grouping it with the
// previous one if it has the same sender. Returns its bubble.
function appendMessage({ sender, message }, time, target = log) {
  removeTyping();
  const prev = target.lastElementChild;
  const grouped = sender !== 'admin' && prev !== null &&
    prev.classList.contains('message-container') && prev.dataset.sender === sender;
  if (grouped) prev.classList.remove('msg-last');

  const container = document.createElement('div');
  container.classList.add('message-container', sender, 'msg-last');
  if (!grouped) container.classList.add('msg-first');
  container.dataset.sender = sender;

  const bubble = document.createElement('div');
  bubble.className = 'message';
  if (!grouped && sender !== 'z' && sender !== 'admin') {
    bubble.appendChild(createSpan('message-sender', displayName(sender)));
  }
  bubble.appendChild(richText('message-text', message));
  if (sender !== 'admin') bubble.appendChild(createTime('message-time', time));
  container.appendChild(bubble);
  target.appendChild(container);
  if (target === log) updateHeader(null);
  return bubble;
}

// A span with the text, its evidence fragments wrapped in .evidence
function richText(className, text) {
  const span = document.createElement('span');
  span.className = className;
  parseText(text).forEach(part => {
    if (!part.key) {
      span.append(part.text);
      return;
    }
    const mark = createSpan('evidence', part.text);
    mark.dataset.evidence = part.key;
    span.appendChild(mark);
  });
  return span;
}

function createSpan(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

function createTime(className, seconds) {
  const clock = document.createElement('time');
  clock.className = className;
  clock.textContent = formatTime(seconds);
  clock.dateTime = clock.textContent;
  return clock;
}

// Hidden from screen readers: the log would announce every indicator
function typingIndicator(className, sender) {
  const indicator = document.createElement('div');
  indicator.classList.add(className, sender);
  indicator.dataset.sender = sender;
  indicator.setAttribute('aria-hidden', 'true');
  const dots = createSpan('typing-dots', '');
  dots.append(document.createElement('span'), document.createElement('span'),
              document.createElement('span'));
  indicator.append(createSpan('typing-name', displayName(sender)), ' ',
                   createSpan('typing-label', ui().typing), dots);
  return indicator;
}

function showTyping(sender, target = log) {
  removeTyping();
  keepAtBottom(() => target.appendChild(typingIndicator('typing-indicator', sender)));
  if (target === log) updateHeader();
}

function removeTyping() {
  const indicator = log.querySelector('.typing-indicator');
  if (!indicator) return;
  indicator.remove();
  updateHeader(null);
}

// Empty the chat log (or fill it with `nodes`) and refresh the header
function clearLog(...nodes) {
  log.replaceChildren(...nodes);
  updateHeader(null);
}

function showLoadError() {
  const error = document.createElement('p');
  error.className = 'chat-error';
  error.setAttribute('role', 'alert');
  error.textContent = ui().loadError;
  log.replaceChildren(error);
}

// ---------------------------------------------------------------------------
// Chats
// ---------------------------------------------------------------------------

// Every line of a chat: its messages, then the lines of its finale that
// happen in that same room (up to its first scene)
function chatLines(chat) {
  if (!chat.finale) return chat.messages;
  const scene = chat.finale.findIndex(step => step.do);
  const room = scene === -1 ? chat.finale : chat.finale.slice(0, scene);
  return chat.messages.concat(room.filter(isChatLine));
}

// A finale step that is an ordinary line of the chat (not a scene, not a
// line of the team channel, not a line the agent types and deletes)
function isChatLine(step) {
  return Boolean(step.sender) && !step.do && step.in !== 'relay' && !step.erase;
}

// Fictional time (seconds since midnight) of each line of a chat
function chatTimes(chatIndex) {
  let t = CLOCK_START;
  for (let c = 0; c < chatIndex; c++) {
    chatLines(story.chats[c]).forEach(m => { t += messageWait(m, true) / 1000; });
    t += CHAT_GAP;
  }
  return chatLines(story.chats[chatIndex]).map(m => (t += messageWait(m, true) / 1000));
}

// Open the chat with the given index (the same index as its sidebar entry).
// Read chats are shown at once; new ones are animated and can be skipped.
function openChat(chatIndex) {
  if (run && run.chatIndex === chatIndex && !run.finished) return;
  stopRun();
  const chat = story.chats[chatIndex];
  if (!chat) return;

  activeChat = chatIndex;
  if (toastIndex === chatIndex || chatIndex === lastChatIndex()) hideToast();
  const times = chatTimes(chatIndex);
  clearLog();

  if (isRead(chatIndex)) {
    chatLines(chat).forEach((m, i) => appendMessage(m, times[i]));
    scroller.scrollTop = 0;
    updateSidebar();
    return;
  }

  // The last chat is the finale: every sidebar entry disappears
  if (chatIndex === lastChatIndex()) {
    document.body.classList.add('finale');
    log.focus({ preventScroll: true });
  }
  run = { chatIndex, messages: chat.messages, times, shown: 0, finished: false,
          awaitingFinale: false, finale: null };
  skipButton.hidden = false;
  updateSidebar();
  fireTrigger(`chat:${chatIndex}:start`, times[0] || CLOCK_START, false);

  let at = 0;
  let quietUntil = 0; // after an interrupted typer gives up, before it starts again
  chat.messages.forEach(m => {
    const wait = messageWait(m);
    // "interrupts": the message arrives while someone else is typing
    const typer = m.interrupts || m.sender;
    if (m.sender !== 'admin' && (wait >= TYPING_MIN || m.interrupts)) {
      schedule(() => showTyping(typer), Math.max(at + wait * TYPING_START, quietUntil));
    }
    at += wait;
    schedule(showNextMessage, at);
    if (m.interrupts) quietUntil = at + INTERRUPT_HOLD + INTERRUPT_QUIET;
  });
  if (!chat.messages.length) schedule(() => messagesDone(false), 0);
}

function showNextMessage() {
  const i = run.shown;
  let bubble;
  keepAtBottom(() => { bubble = appendMessage(run.messages[i], run.times[i]); });
  run.shown++;
  previewChat(run.chatIndex);
  Sound.message(run.messages[i].sender);
  onMessageShown(run.messages[i], run.times[i], bubble, false);
  // Interrupted: the other one keeps typing a moment, then stops
  const typer = run.messages[i].interrupts;
  if (typer) {
    showTyping(typer);
    schedule(removeTyping, INTERRUPT_HOLD);
  }
  if (run && run.shown === run.messages.length) messagesDone(false);
}

// Show the rest of the current chat at once
function skipRun() {
  if (!run || run.finished || run.shown === run.messages.length) return;
  cancelTimers();
  keepAtBottom(() => {
    while (run.shown < run.messages.length) {
      const i = run.shown;
      const bubble = appendMessage(run.messages[i], run.times[i]);
      run.shown++;
      onMessageShown(run.messages[i], run.times[i], bubble, true);
    }
  });
  previewChat(run.chatIndex);
  flushTeam();
  messagesDone(true);
  if (run && run.finale) {
    log.focus({ preventScroll: true });
    return;
  }
  // The skip button is now hidden: move the focus to the chat just unlocked
  const next = chatList.querySelector('.chat-view:not([hidden]) .chat-link.new');
  if (next && !sidebar.inert) next.focus();
  else if (next) menuButton.focus();
  else log.focus({ preventScroll: true });
}

skipButton.addEventListener('click', skipRun);

// Every message of the chat is shown: play its finale, or finish it
function messagesDone(skipped) {
  skipButton.hidden = true;
  fireTrigger(`chat:${run.chatIndex}:end`, run.times[run.messages.length - 1] || CLOCK_START, skipped);
  if (story.chats[run.chatIndex].finale) {
    run.awaitingFinale = true;
    maybeStartFinale();
    return;
  }
  finishRun(skipped);
}

// The chat was read to the end: unlock the next one, or end the story
function finishRun(skipped) {
  run.finished = true;
  skipButton.hidden = true;
  markRead(run.chatIndex);

  if (run.chatIndex === lastChatIndex()) return;
  const next = run.chatIndex + 1;
  if (skipped) unlock(next);
  else schedule(() => unlock(next), randomNormal(4000, 800));
}

// ---------------------------------------------------------------------------
// Archived chats (investigation version)
// ---------------------------------------------------------------------------

// Locked entries show an "access denied" screen; entries with messages are
// read-only transcripts
function openArchived(index) {
  stopRun();
  const entry = story.archived[index];
  if (!entry) return;
  activeArchived = index;
  updateSidebar();

  if (entry.corrupt) {
    showCorrupt(entry);
  } else if (Array.isArray(entry.messages)) {
    clearLog();
    let t = parseClock(entry.start);
    entry.messages.forEach(m => appendMessage(m, (t += messageWait(m, true) / 1000)));
    scroller.scrollTop = 0;
  } else {
    showLocked(entry);
  }
  archiveOpened(index);
}

// The team channel reacts to what the agent looks at: "archive:N" when N
// different archived chats have been opened, "archive:USER" for each one
function archiveOpened(index) {
  if (!isAgent()) return;
  const p = langProgress();
  if (!p.archives.includes(index)) {
    p.archives.push(index);
    saveState();
    fireTrigger(`archive:${p.archives.length}`, teamClock(), false);
  }
  fireTrigger(`archive:${story.archived[index].user}`, teamClock(), false);
}

// A damaged record: a few raw lines survive, without names or times
function showCorrupt(entry) {
  const screen = document.createElement('div');
  screen.className = 'corrupt-log';
  const head = createSpan('corrupt-head', entry.note || ui().corrupt);
  const meta = createSpan('corrupt-meta', [entry.user, entry.date].filter(Boolean).join(' · '));
  screen.append(head, meta);
  (entry.messages || []).forEach(m => {
    const line = document.createElement('p');
    line.className = 'corrupt-line';
    line.textContent = `> ${plainText(m.message)}`;
    screen.appendChild(line);
  });
  const noise = document.createElement('p');
  noise.className = 'corrupt-noise';
  noise.setAttribute('aria-hidden', 'true');
  noise.textContent = '▒░▓ ░▒░░▓▒ ▓░ ▒▒░ ░▓▒░';
  screen.append(noise, createSpan('corrupt-end', `[${ui().corruptEnd}]`));
  clearLog(screen);
  scroller.scrollTop = 0;
}

function showLocked(entry) {
  const screen = document.createElement('div');
  screen.className = 'locked-screen';
  screen.setAttribute('role', 'status');
  const icon = document.createElement('div');
  icon.className = 'locked-icon';
  icon.setAttribute('aria-hidden', 'true');
  const title = document.createElement('h2');
  title.className = 'locked-title';
  title.textContent = ui().locked;
  const meta = createSpan('locked-meta', [entry.user, entry.date].filter(Boolean).join(' · '));
  const text = document.createElement('p');
  text.className = 'locked-text';
  text.textContent = entry.note || ui().lockedText;
  screen.append(icon, title, meta, text);
  clearLog(screen);
  Sound.denied();
}

// "HH:MM" -> seconds since midnight (00:00 if missing or malformed)
function parseClock(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text || '');
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 : 0;
}

// ---------------------------------------------------------------------------
// Evidence and dossier (investigation version)
// ---------------------------------------------------------------------------

// A chat message has just been shown: record its evidence and fire its cue
function onMessageShown(message, time, bubble, instant) {
  if (!isAgent()) return;
  parseText(message.message).forEach(part => {
    if (part.key) recordEvidence(part.key, part.text, time, bubble, instant);
  });
  if (message.cue) fireTrigger(`cue:${message.cue}`, time, instant);
}

// The first mention of each key goes to the dossier; later ones are only
// highlighted
function recordEvidence(key, value, time, bubble, instant) {
  const p = langProgress();
  if (p.evidence[key]) return;
  p.evidence[key] = { value, chat: story.chats[run.chatIndex].user, time };
  saveState();
  renderDossier(key);
  notifyWindow('dossier');
  if (!instant) stampEvidence(bubble, key);
  fireTrigger(`evidence:${key}`, time, instant);
}

// A brief selection highlight, as if the agent copied the fragment
function stampEvidence(bubble, key) {
  bubble.querySelectorAll(`.evidence[data-evidence="${key}"]`).forEach(mark => {
    mark.classList.add('flash');
    mark.addEventListener('animationend', () => mark.classList.remove('flash'), { once: true });
  });
}

function renderDossier(freshKey) {
  const p = langProgress();
  const keys = Object.keys(p.evidence);
  if (!keys.length) {
    const empty = document.createElement('li');
    empty.className = 'dossier-empty';
    empty.textContent = ui().dossierEmpty;
    dossierList.replaceChildren(empty);
    return;
  }
  dossierList.replaceChildren(...keys.map(key => {
    const entry = p.evidence[key];
    const def = story.evidence[key] || {};
    const check = verified[key] || { status: ui().unverified, tone: 'pending' };

    const item = document.createElement('li');
    item.className = 'dossier-entry';
    item.dataset.evidence = key;
    if (key === freshKey) item.classList.add('fresh');
    const head = document.createElement('div');
    head.className = 'dossier-head';
    head.append(createSpan('dossier-label', def.label || key),
                createSpan(`dossier-status ${check.tone || 'pending'}`, check.status));
    const meta = document.createElement('div');
    meta.className = 'dossier-meta';
    meta.append(`${entry.chat || '?'} · `, createTime('', entry.time));
    item.append(head, createSpan('dossier-value', entry.value), meta);
    return item;
  }));
}

// ---------------------------------------------------------------------------
// Team channel (investigation version)
// ---------------------------------------------------------------------------

// Each team sequence (story.team[i]) plays once, when its trigger happens:
// "start", "chat:N:start", "chat:N:end", "evidence:KEY", "cue:NAME",
// "archive:N" or "archive:USER". `on` can also be a list of triggers: the
// sequence plays when the last of them happens. Sequences queue up and play
// on their own clock, independent of the chat being shown.
function fireTrigger(on, time, instant) {
  if (!isAgent()) return;
  const p = langProgress();
  if (!p.events.includes(on)) p.events.push(on);
  story.team.forEach((sequence, id) => {
    const needs = [].concat(sequence.on);
    if (!needs.includes(on) || p.fired.some(f => f.id === id)) return;
    if (!needs.every(event => p.events.includes(event))) return;
    p.fired.push({ id, time });
    team.queue.push({ id, time });
  });
  saveState();
  if (instant) flushTeam();
  else if (!team.current) playNextTeam();
}

// Fictional times of a sequence: from its trigger, at the mean typing pace
function teamTimes({ id, time }) {
  let t = time;
  return story.team[id].messages.map(m => (t += messageWait(m, true) / 1000));
}

// Clock of the channel outside the chats (before the first one, while the
// agent looks at the archive): right after the last sequence played, or
// the case's introStart
function teamClock() {
  const start = story.case.introStart ? parseClock(story.case.introStart) : CLOCK_START;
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
  team.current = { messages: story.team[item.id].messages, times: teamTimes(item), shown: 0 };
  playTeamMessage(TEAM_LEAD);
}

// One message at a time: the partner's come after a typing indicator; the
// agent's are typed letter by letter in the window's input line, then sent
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
      // Started while the partner was typing: finish it now that it is its turn
      if (draft.held) {
        draft.held = false;
        team.draftTimer = later(typeDraft, OVERLAP_RESUME);
      }
      return;
    }
    teamSchedule(() => startDraft(index), lead + Math.min(wait * TYPING_START, 1200));
    return;
  }
  // The partner types; "unlock" opens a chat in the sidebar meanwhile, and
  // a following agent line with "overlap" starts being typed at the same time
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

// The agent's line, letter by letter in the window's input line. A line
// typed ahead of its turn (overlap) stops before its last letter until the
// message before it has been sent.
function startDraft(index) {
  const text = plainText(team.current.messages[index].message);
  team.draft = { index, text, count: 0, held: false };
  teamWindow.classList.add('drafting');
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
  teamDraft.textContent = draft.text.slice(0, draft.count);
  if (draft.count >= draft.text.length) {
    team.draftTimer = later(showNextTeamMessage, DRAFT_SEND);
    return;
  }
  team.draftTimer = later(typeDraft, keystrokeDelay(draft.text, draft.count));
}

// Pause before typing the next character: a little irregular, with a breath
// after punctuation
function keystrokeDelay(text, count) {
  const pause = /[.,;:?!]/.test(text[count - 1]) ? 180 : 0;
  return Math.max(15, randomNormal(DRAFT_CHAR, DRAFT_CHAR / 3)) + pause;
}

function clearDraft() {
  cancelLater(team.draftTimer);
  team.draftTimer = null;
  team.draft = null;
  teamDraft.textContent = '';
  teamWindow.classList.remove('drafting');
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

// Show at once everything still pending in the team channel
function flushTeam() {
  team.timers.forEach(cancelLater);
  team.timers = [];
  clearDraft();
  const current = team.current;
  if (current) {
    while (current.shown < current.messages.length) {
      appendTeamMessage(current.messages[current.shown], current.times[current.shown], 'flush');
      current.shown++;
    }
  }
  team.queue.splice(0).forEach(item => {
    const times = teamTimes(item);
    story.team[item.id].messages.forEach((m, i) => appendTeamMessage(m, times[i], 'flush'));
  });
  team.current = null;
}

// mode: "live" (animated), "flush" (shown at once) or "restore" (saved progress)
function appendTeamMessage(m, time, mode) {
  removeTeamTyping();
  const line = document.createElement('div');
  line.className = `team-msg ${m.sender}`;
  line.append(createTime('team-time', time), createSpan('team-from', senderName(m.sender)),
              richText('team-text', m.message));
  const stick = teamLog.scrollHeight - teamLog.scrollTop - teamLog.clientHeight <= SCROLL_SLACK;
  teamLog.appendChild(line);
  if (stick) teamLog.scrollTop = teamLog.scrollHeight;
  if (mode === 'live') {
    line.classList.add('live');
    Sound.team(m.sender);
  }
  if (mode !== 'restore') notifyWindow('team');
  applyTeamEffects(m, mode === 'live');
}

// A team message can verify a piece of evidence, unlock or open a chat,
// and/or order the intervention
function applyTeamEffects(m, live) {
  if (Number.isInteger(m.unlock)) unlock(m.unlock);
  if (m.action === 'open' && live && Number.isInteger(m.chat)) openFromTeam(m.chat);
  if (m.verify && m.verify.key) {
    verified[m.verify.key] = { status: m.verify.status || '', tone: m.verify.tone || 'pending' };
    renderDossier();
    if (live) {
      const entry = dossierList.querySelector(`[data-evidence="${m.verify.key}"]`);
      if (entry) entry.classList.add('updated');
    }
  }
  if (m.action === 'intervene') {
    const p = langProgress();
    if (!p.intervened) {
      p.intervened = true;
      saveState();
    }
    maybeStartFinale();
  }
}

// The team sends the agent to a chat: open it, unless it is already open
function openFromTeam(index) {
  if (index > langProgress().unlocked || activeChat === index) return;
  if (document.body.classList.contains('finale')) return;
  setDrawer(false);
  openChat(index);
}

function showTeamTyping(sender) {
  removeTeamTyping();
  teamLog.appendChild(typingIndicator('team-typing', sender));
  teamLog.scrollTop = teamLog.scrollHeight;
}

function removeTeamTyping() {
  const indicator = teamLog.querySelector('.team-typing');
  if (indicator) indicator.remove();
}

// The channel and the dossier as the saved progress leaves them
function renderTeamFromState() {
  verified = {};
  teamLog.replaceChildren();
  langProgress().fired.forEach(item => {
    const times = teamTimes(item);
    story.team[item.id].messages.forEach((m, i) => appendTeamMessage(m, times[i], 'restore'));
  });
  renderDossier();
  teamLog.scrollTop = teamLog.scrollHeight;
  // The bar is narrow: the short codes show, the full name@machine is the tooltip
  const sub = document.getElementById('team-sub');
  const ids = [story.case.agentId, story.case.partnerId].filter(Boolean);
  const names = [story.case.agent, story.case.partner].filter(Boolean);
  sub.textContent = (ids.length ? ids : names).join(' ↔ ');
  sub.title = names.join(' ↔ ');
  document.getElementById('dossier-file').textContent = story.case.file || '';
  document.getElementById('fw-prompt').textContent = `${senderName('agent')}>`;
}

// ---------------------------------------------------------------------------
// Floating window: the agent's own tool, over the site (investigation version)
// ---------------------------------------------------------------------------

// Show it only during a session of this version
function updateWindow() {
  const visible = isAgent() && loggedIn && !introPending;
  const wasHidden = teamWindow.hidden;
  teamWindow.hidden = !visible;
  composerForm.hidden = !visible;
  document.body.classList.toggle('agent-session', visible);
  if (visible && wasHidden) restoreWindow();
}

function setTab(tab) {
  fw.tab = tab;
  teamWindow.querySelectorAll('.fw-tab').forEach(button => {
    const selected = button.dataset.tab === tab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  document.getElementById('team-pane').hidden = tab !== 'team';
  document.getElementById('dossier-pane').hidden = tab !== 'dossier';
  if (tab === 'team') teamLog.scrollTop = teamLog.scrollHeight;
  clearUnread();
}

function setMinimized(minimized) {
  fw.minimized = minimized;
  teamWindow.classList.toggle('minimized', minimized);
  windowMin.setAttribute('aria-expanded', String(!minimized));
  windowMin.setAttribute('aria-label', minimized ? ui().restore : ui().minimize);
  clearUnread();
  placeWindow();
  saveWindow();
}

// The agent is about to write: open the window on the team tab, so the
// player sees the line being typed
function showTeamChannel() {
  if (teamWindow.hidden) return;
  if (fw.tab !== 'team') setTab('team');
  if (fw.minimized) setMinimized(false);
}

// On phones, minimized is a small circle (styled in style.css)
function isBubble() {
  return fw.minimized && phoneQuery.matches;
}

// Count what arrives where the player is not looking
function notifyWindow(tab) {
  if (!fw.minimized && fw.tab === tab) return;
  fw.unread[tab]++;
  updateBadges();
  const button = teamWindow.querySelector(`.fw-tab[data-tab="${tab}"]`);
  button.classList.remove('ping');
  void button.offsetWidth; // restart the animation
  button.classList.add('ping');
  teamWindow.classList.remove('ping');
  void teamWindow.offsetWidth;
  teamWindow.classList.add('ping');
}

function clearUnread() {
  if (!fw.minimized) fw.unread[fw.tab] = 0;
  updateBadges();
}

function updateBadges() {
  teamWindow.querySelectorAll('.fw-tab').forEach(button => {
    const count = fw.unread[button.dataset.tab];
    button.querySelector('.fw-count').textContent = count ? String(count) : '';
  });
  const total = fw.unread.team + fw.unread.dossier;
  document.getElementById('fw-badge').textContent = fw.minimized && total ? String(total) : '';
}

function windowPos() {
  return isBubble() ? fw.bubble : fw.pos;
}

// Keep the window inside the viewport (default: top right, over the chat,
// under its header; on phones, bottom right, above the composer). Without
// arguments it stays where it was.
function placeWindow(x, y) {
  const pos = windowPos();
  if (x === undefined) ({ x, y } = pos);
  const width = teamWindow.offsetWidth;
  const height = teamWindow.offsetHeight;
  if (x === null || y === null) {
    x = window.innerWidth - width - (isBubble() ? 16 : 24);
    y = phoneQuery.matches ? window.innerHeight - height - 150 : chatHeader.offsetHeight + 16;
  }
  pos.x = Math.round(Math.min(Math.max(x, WINDOW_MARGIN), window.innerWidth - width - WINDOW_MARGIN));
  pos.y = Math.round(Math.min(Math.max(y, WINDOW_MARGIN), window.innerHeight - height - WINDOW_MARGIN));
  teamWindow.style.left = `${pos.x}px`;
  teamWindow.style.top = `${pos.y}px`;
}

// Position and minimized state are a per-viewer convenience
function restoreWindow() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(WINDOW_KEY));
  } catch (e) { /* storage unavailable or corrupt */ }
  const point = (x, y) => typeof x === 'number' && typeof y === 'number'
    ? { x, y } : { x: null, y: null };
  fw.pos = point(saved && saved.x, saved && saved.y);
  fw.bubble = point(saved && saved.bx, saved && saved.by);
  // on phones it starts minimized, so the chat is visible
  setMinimized(saved && typeof saved.minimized === 'boolean'
    ? saved.minimized : window.innerWidth <= 700);
  setTab(fw.tab);
}

function saveWindow() {
  try {
    localStorage.setItem(WINDOW_KEY, JSON.stringify({
      x: fw.pos.x, y: fw.pos.y, bx: fw.bubble.x, by: fw.bubble.y, minimized: fw.minimized,
    }));
  } catch (e) { /* storage unavailable */ }
}

// Drag it by its title bar (the bubble, from anywhere on it)
const DRAG_SLOP = 6;          // px a press may wander and still be a tap
let drag = null;
let dragged = false;          // the press that just ended moved the window
teamBar.addEventListener('pointerdown', event => {
  if (event.button !== 0 || (event.target.closest('button') && !isBubble())) return;
  const pos = windowPos();
  drag = { id: event.pointerId, x0: event.clientX, y0: event.clientY,
    dx: event.clientX - pos.x, dy: event.clientY - pos.y, moved: false };
  dragged = false;
  teamBar.setPointerCapture(event.pointerId);
  teamWindow.classList.add('dragging');
  event.preventDefault();
});
teamBar.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(event.clientX - drag.x0, event.clientY - drag.y0) < DRAG_SLOP) return;
  drag.moved = true;
  placeWindow(event.clientX - drag.dx, event.clientY - drag.dy);
});
function endDrag(event) {
  if (!drag || event.pointerId !== drag.id) return;
  dragged = drag.moved;
  drag = null;
  teamWindow.classList.remove('dragging');
  saveWindow();
  later(() => { dragged = false; }, 0);
}
teamBar.addEventListener('pointerup', endDrag);
teamBar.addEventListener('pointercancel', endDrag);
teamBar.addEventListener('dblclick', event => {
  if (!event.target.closest('button') && !isBubble()) setMinimized(!fw.minimized);
});
// The button, or a tap on the bubble (not the end of a drag), opens or
// closes it. Listened on the bar: with pointer capture the click may land there.
teamBar.addEventListener('click', event => {
  if (dragged) return;
  if (event.target.closest('#fw-min') || isBubble()) setMinimized(!fw.minimized);
});

teamWindow.querySelector('.fw-tabs').addEventListener('click', event => {
  const button = event.target.closest('.fw-tab');
  if (button) setTab(button.dataset.tab);
});
// Arrow keys move between the tabs
teamWindow.querySelector('.fw-tabs').addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const next = fw.tab === 'team' ? 'dossier' : 'team';
  setTab(next);
  teamWindow.querySelector(`.fw-tab[data-tab="${next}"]`).focus();
});
teamWindow.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !fw.minimized) {
    setMinimized(true);
    windowMin.focus();
  }
});
teamWindow.addEventListener('animationend', event => event.target.classList.remove('ping'));
window.addEventListener('resize', () => {
  if (!teamWindow.hidden) placeWindow();
});

// ---------------------------------------------------------------------------
// Finale: the agent steps into the last chat (investigation version)
// ---------------------------------------------------------------------------

// Set by the admin panel: the scene ("do") the finale starts at, skipping
// everything before it
let finaleFrom = null;

function maybeStartFinale() {
  if (!run || !run.awaitingFinale) return;
  const ordered = story.team.some(s => s.messages.some(m => m.action === 'intervene'));
  if (ordered && !langProgress().intervened) return; // wait for the order
  run.awaitingFinale = false;
  const steps = story.chats[run.chatIndex].finale;
  const from = steps.findIndex(step => step.do === finaleFrom);
  finaleFrom = null;
  run.finale = { steps, shown: Math.max(from, 0) };
  run.clock = run.times[run.messages.length - 1] || CLOCK_START;
  document.body.classList.add('intervening');
  playFinaleStep();
}

// The finale is a script of steps, played one after the other:
// - chat lines, as usual; the agent's type themselves in the composer
//   (with "erase": true they are typed and deleted, never sent)
// - lines of the team channel ("in": "relay")
// - scenes ("do"): see SCENES
function playFinaleStep() {
  const { finale } = run;
  if (finale.shown === finale.steps.length) {
    endFinale();
    return;
  }
  const step = finale.steps[finale.shown];
  const next = () => {
    finale.shown++;
    playFinaleStep();
  };
  if (step.do) {
    const scene = SCENES[step.do];
    schedule(() => (scene ? scene(step, next) : next()), step.delay || 0);
    return;
  }
  if (step.in === 'relay') {
    playRelayLine(step, next);
    return;
  }
  if (run.cli) {
    playCliLine(step, next);
    return;
  }
  const wait = messageWait(step);
  if (step.sender === 'agent') {
    schedule(() => typeComposer(step, next), Math.min(wait * TYPING_START, 1200));
    return;
  }
  if (composerForm.dataset.state === 'observer') setComposer('open');
  if (step.sender !== 'admin' && wait >= TYPING_MIN) {
    schedule(() => showTyping(step.sender), wait * TYPING_START);
  }
  schedule(() => {
    showFinaleLine(step);
    next();
  }, wait);
}

// Fictional time of the next line of the finale
function advanceClock(step) {
  run.clock += messageWait(step, true) / 1000;
  return run.clock;
}

function showFinaleLine(step) {
  keepAtBottom(() => appendMessage(step, advanceClock(step)));
  Sound.message(step.sender);
}

// A line of the team channel, played inside the finale (the regular team
// sequences have already finished by then)
function playRelayLine(step, done) {
  const wait = messageWait(step);
  if (step.sender !== 'agent') {
    if (wait >= TYPING_MIN) schedule(() => showTeamTyping(step.sender), wait * TYPING_START);
    schedule(() => {
      appendTeamMessage(step, advanceClock(step), 'live');
      done();
    }, wait);
    return;
  }
  const text = plainText(step.message);
  const set = value => {
    teamDraft.textContent = value;
    teamWindow.classList.add('drafting');
  };
  showTeamChannel();
  schedule(() => typeText(set, text, () => {
    if (step.erase) {
      eraseText(set, text, () => {
        clearDraft();
        schedule(done, 700);
      });
      return;
    }
    schedule(() => {
      clearDraft();
      appendTeamMessage(step, advanceClock(step), 'live');
      done();
    }, DRAFT_SEND);
  }), Math.min(wait * TYPING_START, 1200));
}

// Scenes of the finale. Each one gets its step and calls done when finished;
// step.delay is the pause before it starts.
const SCENES = {
  // The screen switches off like an old TV and stays black
  shutdown(step, done) {
    removeTyping();
    setComposer('closed');
    tvOff(done);
  },

  // A terminal opens on the black screen
  terminal(step, done) {
    openTerminal();
    schedule(done, 1200);
  },

  // The agent types a command; its output follows. With "pager" the output
  // stays on screen, like less, until the player presses a key or clicks
  // (or "read" ms pass).
  cmd(step, done) {
    runCommand(step, done);
  },

  // The team window comes back, over the black screen
  relay(step, done) {
    document.body.classList.add('relay');
    setMinimized(false);
    setTab('team');
    schedule(done, 900);
  },

  // The last line of a sender in the team channel is deleted
  retract(step, done) {
    const lines = teamLog.querySelectorAll(`.team-msg.${step.sender || 'partner'}:not(.retracted)`);
    const line = lines[lines.length - 1];
    if (line) {
      line.classList.add('retracted');
      line.querySelector('.team-text').textContent = ui().retracted;
      Sound.denied();
    }
    done();
  },

  // The team window goes away, then everything else: only a bare CLI is left,
  // where the next lines of the finale are written
  cli(step, done) {
    document.body.classList.remove('relay');
    Sound.denied();
    schedule(() => {
      closeTerminal();
      document.body.classList.remove('isolated');
      document.body.classList.add('blackout', 'screen-dark');
      run.cli = true;
      termLog.replaceChildren();
      terminal.classList.add('cli');
      terminal.hidden = false;
      cliLine('term-rule', `*** ${displayName('i')} ${ui().cliJoined || 'ha abierto una sesión'} ***`);
      schedule(done, 1400);
    }, 1600);
  },

  // The map i shows Morant (mapa.js): step.phase is one of Mapa.PHASES, or
  // "off" for its closing phase (the mind folds into a point, until the
  // restart); step.words float in the mind. The map changes only once the
  // last line has had time to be read, so it never runs ahead of the text;
  // if the script gives the scene its own wait ([espera]), that one is used.
  map(step, done) {
    const shown = termLog.querySelectorAll('.term-out:not(.cli-typing), .term-input');
    const last = shown[shown.length - 1];
    const wait = step.delay === undefined && terminal.classList.contains('mapping') && last
      ? readingTime(last.textContent) : 0;
    schedule(() => {
      const first = !terminal.classList.contains('mapping');
      terminal.classList.add('mapping');
      Mapa.show(step.phase === 'off' ? 'end' : step.phase, step.words);
      if (first) pinCliScroll(MAP_OPEN_MS);
      termLog.scrollTop = termLog.scrollHeight;
      // the first time, the text settles into its strip before going on
      schedule(done, first ? MAP_OPEN_MS : 900);
    }, wait);
  },

  // The end of the CLI: someone runs a sed over the agent's AGENTS.md; at
  // that very moment "z" sends a message that comes out corrupted, and the
  // singularity the map folded into swallows the screen, text and all.
  // Then black, and the service restarts.
  restart(step, done) {
    if (!terminal.classList.contains('mapping')) pinCliScroll(MAP_OPEN_MS);
    terminal.classList.add('mapping');
    const cmd = step.message
      || "sed -i 's/Laura Morant/z/g; s/Morant/z/g' /srv/sim/agentes/2455/AGENTS.md";
    const line = cliLine('term-input', '');
    line.append(createSpan('term-prompt', `${displayName('i')}$`), ' ');
    const text = createSpan('term-cmd', '');
    line.append(text, createSpan('term-caret', ''));
    schedule(() => typeText(value => { text.textContent = value; }, cmd, () => schedule(() => {
      line.classList.add('entered');
      cliLine('term-out cli-corrupt', `z> ${corruptText(step.corrupt || 'hola?')}`);
      Sound.denied();
      schedule(() => collapseCli(() => {
        cliLine('term-rule', ui().restarting || 'servicio reiniciado');
        schedule(done, 2200);
      }), 1400);
    }, 400)), 1200);
  },

  // The screen comes back on, in a new, empty room (the team window is gone)
  chat(step, done) {
    closeTerminal();
    document.body.classList.remove('blackout', 'relay', 'intervening');
    document.body.classList.add('isolated');
    clearLog();
    if (step.message) appendMessage({ sender: 'admin', message: step.message }, run.clock);
    setComposer('open');
    tvOn();
    schedule(done, 1200);
  },
};

// ---- the bare CLI at the very end: "name> text", the agent types hers ----

// How long the CLI takes to shrink into its strip when the map first
// appears (the transition on .terminal.mapping .term-log)
const MAP_OPEN_MS = 1600;

// Keep the newest line in view while the log changes size
function pinCliScroll(ms) {
  const end = performance.now() + ms + 100;
  const pin = now => {
    termLog.scrollTop = termLog.scrollHeight;
    if (now < end && terminal.classList.contains('mapping')) requestAnimationFrame(pin);
  };
  requestAnimationFrame(pin);
}

function cliLine(kind, text) {
  const line = document.createElement('div');
  line.className = `term-line ${kind}`;
  line.textContent = text;
  termLog.appendChild(line);
  termLog.scrollTop = termLog.scrollHeight;
  return line;
}

// "name> ···" while someone else is typing in the CLI: shown before a long
// line, or when a line arrives "while X is typing" ([mientras X está
// escribiendo]), and removed when X's next line arrives
function showCliTyping(sender) {
  if (termLog.querySelector(`.cli-typing[data-sender="${sender}"]`)) return;
  const line = cliLine(`term-out cli-${sender} cli-typing`, `${displayName(sender)}> `);
  line.dataset.sender = sender;
  line.append(createSpan('cli-dots', '···'));
}

function playCliLine(step, done) {
  const name = displayName(step.sender);
  const text = plainText(step.message);
  if (step.interrupts && step.interrupts !== step.sender) showCliTyping(step.interrupts);
  if (step.sender !== 'agent') {
    const wait = messageWait(step);
    // "i> ···" while i writes a long line, so the silence reads as typing
    if (wait >= TYPING_MIN) schedule(() => showCliTyping(step.sender), wait * TYPING_START);
    schedule(() => {
      const typing = termLog.querySelector(`.cli-typing[data-sender="${step.sender}"]`);
      if (typing) typing.remove();
      cliLine(`term-out cli-${step.sender}`, `${name}> ${text}`);
      Sound.message(step.sender);
      done();
    }, wait);
    return;
  }
  const line = cliLine('term-input', '');
  const typed = createSpan('term-cmd', '');
  line.append(createSpan('term-prompt', `${name}>`), ' ', typed, createSpan('term-caret', ''));
  const set = value => {
    typed.textContent = value;
    termLog.scrollTop = termLog.scrollHeight;
  };
  schedule(() => typeText(set, text, () => {
    if (step.erase) {
      eraseText(set, text, () => {
        line.remove();
        schedule(done, 700);
      });
      return;
    }
    schedule(() => {
      line.classList.add('entered');
      Sound.message('agent');
      // whoever was typing is still at it, below her line
      termLog.querySelectorAll('.cli-typing').forEach(t => termLog.appendChild(t));
      termLog.scrollTop = termLog.scrollHeight;
      done();
    }, DRAFT_SEND);
  }), Math.min(messageWait(step) * TYPING_START, 1200));
}

// The singularity (Mapa) swallows the CLI: every letter on screen falls into
// it, spiralling, the nearest first, so the corrupted line goes last; then it
// implodes and the screen is left black and empty for done()
const ABSORB_MS = 3400;

function collapseCli(done) {
  const myRun = runId;
  const ms = reducedMotion() ? 900 : ABSORB_MS;
  const box = terminal.getBoundingClientRect();
  const center = Mapa.center() || { x: box.left + box.width / 2, y: box.top + box.height * 0.3 };
  absorbText(center, ms);
  Sound.collapse(ms / 1000);
  Mapa.absorb(ms, () => {
    if (myRun !== runId) return;
    clearAbsorb();
    termLog.replaceChildren();
    terminal.classList.remove('mapping');
    schedule(done, 1600);
  });
}

function absorbText(center, ms) {
  const box = terminal.getBoundingClientRect();
  const view = termLog.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'term-absorb';
  const range = document.createRange();
  const letters = [];
  termLog.querySelectorAll('.term-line').forEach(line => {
    const r = line.getBoundingClientRect();
    if (r.bottom < view.top || r.top > view.bottom) return;
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const style = getComputedStyle(node.parentElement);
      let i = 0;
      for (const ch of node.data) {
        range.setStart(node, i);
        range.setEnd(node, i + ch.length);
        i += ch.length;
        if (!ch.trim()) continue;
        const rect = range.getBoundingClientRect();
        if (!rect.width || rect.bottom < view.top || rect.top > view.bottom) continue;
        letters.push({ ch, rect, color: style.color, font: style.fontWeight });
      }
    }
  });
  // the top of the log fades out (its mask): the copies start as faint
  const fadeTop = terminal.classList.contains('mapping') ? 48 : 0;
  const far = letters.reduce((m, l) => Math.max(m, Math.hypot(
    l.rect.left - center.x, l.rect.top - center.y)), 1);
  const near = letters.reduce((m, l) => Math.min(m, Math.hypot(
    l.rect.left - center.x, l.rect.top - center.y)), far);
  const still = reducedMotion();
  letters.forEach(({ ch, rect, color, font }) => {
    const span = document.createElement('span');
    span.textContent = ch;
    span.style.left = `${rect.left - box.left}px`;
    span.style.top = `${rect.top - box.top}px`;
    span.style.lineHeight = `${rect.height}px`;
    span.style.color = color;
    span.style.fontWeight = font;
    layer.appendChild(span);
    const alpha = fadeTop ? Math.max(0, Math.min(1, (rect.top - view.top) / fadeTop)) : 1;
    if (still) {
      span.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms * 0.8, fill: 'forwards' });
      return;
    }
    // from the letter to the centre, turning as it falls in, faster and
    // smaller the closer it gets
    const x0 = rect.left + rect.width / 2 - center.x;
    const y0 = rect.top + rect.height / 2 - center.y;
    const turn = 0.9 + Math.random() * 0.7;
    const frames = [];
    for (let k = 0; k <= 10; k++) {
      const p = k / 10;
      const s = 1 - Math.pow(p, 1.9);
      const a = turn * p * p;
      const x = (x0 * Math.cos(a) - y0 * Math.sin(a)) * s;
      const y = (x0 * Math.sin(a) + y0 * Math.cos(a)) * s;
      frames.push({
        offset: p,
        transform: `translate(${x - x0}px, ${y - y0}px) rotate(${a * 57}deg) scale(${0.1 + 0.9 * s})`,
        opacity: p < 0.8 ? Math.max(alpha, 0.35 * p) : alpha * (1 - (p - 0.8) / 0.2),
      });
    }
    const d = Math.hypot(rect.left - center.x, rect.top - center.y);
    const duration = 1000 + Math.random() * 400;
    const delay = ((d - near) / Math.max(1, far - near)) * (ms - 1500) + Math.random() * 100;
    span.animate(frames, { duration, delay, easing: 'linear', fill: 'both' });
  });
  terminal.appendChild(layer);
  termLog.style.visibility = 'hidden';
}

function clearAbsorb() {
  terminal.querySelectorAll('.term-absorb').forEach(layer => layer.remove());
  termLog.style.visibility = '';
}

// A text with some of its letters swapped for noise
function corruptText(text) {
  const noise = '▒░▓#%&?¿';
  return [...text].map(c => (c !== ' ' && Math.random() < 0.45
    ? noise[Math.floor(Math.random() * noise.length)] : c)).join('');
}

function endFinale() {
  // after the CLI the screen has already collapsed: no TV switching off
  const collapsed = run.cli;
  setComposer('closed');
  finishRun(false);
  const p = langProgress();
  p.ended = true;
  saveState();
  const close = () => {
    closeTerminal();
    showEnding();
  };
  schedule(() => {
    if (!collapsed) {
      tvOff(close);
      return;
    }
    document.body.classList.add('blackout', 'screen-dark');
    close();
  }, CLOSING_PAUSE);
}

// ---------------------------------------------------------------------------
// Screen effects of the finale: old TV, terminal, ending (investigation)
// ---------------------------------------------------------------------------

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The whole screen collapses into a line, then a dot, and goes black
function tvOff(done) {
  setDrawer(false);
  removeTyping();
  Sound.tvOff();
  document.body.classList.add('screen-dark');
  screenEl.classList.remove('tv-on');
  screenEl.classList.add('tv-off');
  schedule(() => {
    document.body.classList.add('blackout');
    screenEl.classList.remove('tv-off');
    done();
  }, reducedMotion() ? 0 : TV_OFF_MS);
}

function tvOn() {
  document.body.classList.remove('screen-dark');
  Sound.tvOn();
  screenEl.classList.add('tv-on');
  schedule(() => screenEl.classList.remove('tv-on'), TV_ON_MS);
}

// Undo every screen effect (when the run is stopped)
function resetScreen() {
  document.body.classList.remove('blackout', 'screen-dark', 'relay', 'isolated');
  screenEl.classList.remove('tv-off', 'tv-on');
  closeTerminal();
}

const term = { cwd: '', pager: null };

function openTerminal() {
  const t = story.case.terminal || {};
  term.cwd = t.home || '/';
  termLog.replaceChildren();
  termHint.hidden = true;
  terminal.hidden = false;
  newPromptLine();
}

function closeTerminal() {
  if (term.pager) term.pager();
  Mapa.stop();
  terminal.hidden = true;
  clearAbsorb();
  terminal.classList.remove('cli', 'mapping');
  termHint.hidden = true;
}

function promptText() {
  const t = (story && story.case.terminal) || {};
  const home = t.home || '';
  const cwd = home && (term.cwd === home || term.cwd.startsWith(`${home}/`))
    ? `~${term.cwd.slice(home.length)}` : term.cwd;
  return `${t.user || 'agent'}@${t.host || 'localhost'}:${cwd}$`;
}

function newPromptLine() {
  const line = document.createElement('div');
  line.className = 'term-line term-input';
  line.append(createSpan('term-prompt', promptText()), ' ', createSpan('term-cmd', ''),
              createSpan('term-caret', ''));
  termLog.appendChild(line);
  termLog.scrollTop = termLog.scrollHeight;
  return line;
}

function runCommand(step, done) {
  const line = termLog.lastElementChild;
  const cmd = line.querySelector('.term-cmd');
  const text = step.message;
  schedule(() => typeText(value => { cmd.textContent = value; }, text, () => schedule(() => {
    line.classList.add('entered');
    Sound.team('agent');
    const cd = /^cd\s+(.+)$/.exec(text.trim());
    if (cd) term.cwd = resolvePath(cd[1]);
    printOutput(step.output || [], () => {
      if (step.pager) {
        waitPager(step, () => {
          newPromptLine();
          schedule(done, 1500);
        });
        return;
      }
      newPromptLine();
      schedule(done, 1200);
    });
  }, 350)), 900);
}

function resolvePath(path) {
  const home = (story.case.terminal || {}).home || '/';
  const parts = path.startsWith('/') ? [] : (path.startsWith('~') ? home : term.cwd).split('/');
  path.replace(/^~/, '').split('/').forEach(part => {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  });
  return `/${parts.filter(Boolean).join('/')}`;
}

// Output appears a line at a time; Markdown headings and rules get their style
function printOutput(lines, done, i = 0) {
  if (i === lines.length) {
    done();
    return;
  }
  const text = lines[i];
  const kind = /^# /.test(text) ? 'term-h1' : /^## /.test(text) ? 'term-h2'
    : /^---+$/.test(text) ? 'term-rule' : 'term-out';
  const line = document.createElement('div');
  line.className = `term-line ${kind}`;
  line.textContent = text || ' ';
  termLog.appendChild(line);
  termLog.scrollTop = termLog.scrollHeight;
  schedule(() => printOutput(lines, done, i + 1), OUTPUT_LINE);
}

// Like less: "(END)" until the player presses a key or clicks
function waitPager(step, done) {
  const end = document.createElement('div');
  end.className = 'term-line term-end';
  end.textContent = '(END)';
  termLog.appendChild(end);
  termHint.textContent = ui().pagerHint || '';
  termHint.hidden = false;
  // its last lines matter most: keep them (and "(END)") in view
  termLog.scrollTop = termLog.scrollHeight;
  terminal.focus({ preventScroll: true });

  const myRun = runId;
  let timer = null;
  const finish = () => {
    if (!term.pager) return;
    term.pager();
    if (myRun !== runId) return;
    end.remove();
    termHint.hidden = true;
    done();
  };
  const onKey = event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // arrows and paging keys scroll the text, as in less
    if (/^(Arrow|Page|Home|End)/.test(event.key)) return;
    event.preventDefault();
    finish();
  };
  term.pager = () => {
    term.pager = null;
    cancelLater(timer);
    document.removeEventListener('keydown', onKey);
    terminal.removeEventListener('click', finish);
  };
  // a moment before it listens, so a stray key does not close it at once
  later(() => {
    if (!term.pager || myRun !== runId) return;
    document.addEventListener('keydown', onKey);
    terminal.addEventListener('click', finish);
  }, 1500);
  timer = later(finish, step.read || 60000);
}

function createEm(text) {
  const em = document.createElement('em');
  em.textContent = text;
  return em;
}

// Black screen with the case's last lines, one after the other, and a way to
// start over (as the next instance)
function showEnding() {
  document.body.classList.add('blackout', 'screen-dark');
  const overlay = document.createElement('div');
  overlay.className = 'closing-screen ending';
  overlay.setAttribute('role', 'status');
  const lines = Array.isArray(story.case.ending) && story.case.ending.length
    ? story.case.ending : [story.case.closing || ui().closed];
  lines.forEach((text, i) => {
    const line = document.createElement('p');
    line.className = 'closing-text';
    line.textContent = text;
    line.style.animationDelay = `${(i * ENDING_STEP) / 1000}s`;
    overlay.appendChild(line);
  });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'closing-button';
  button.textContent = ui().restart;
  button.style.animationDelay = `${(lines.length * ENDING_STEP + 600) / 1000}s`;
  button.addEventListener('click', restart);
  overlay.appendChild(button);
  const c = ui().endCredit;
  if (c) {
    const credit = document.createElement('p');
    credit.className = 'ending-credit';
    const link = document.createElement('a');
    link.href = c.link.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = c.link.text;
    credit.append(c.before, createEm(c.title), c.by, link, c.middle, createEm(c.book), c.after);
    credit.style.animationDelay = `${(lines.length * ENDING_STEP + 1400) / 1000}s`;
    overlay.appendChild(credit);
  }
  document.body.appendChild(overlay);
  overlay.tabIndex = -1;
  overlay.focus({ preventScroll: true });
}

// Wipe the progress of this version and go back to the login
function restart() {
  progress[lang] = emptyProgress();
  loggedIn = false;
  hideToast();
  saveState();
  location.reload();
}

// ---------------------------------------------------------------------------
// Composer: locked while observing, used by the agent in the finale
// ---------------------------------------------------------------------------

// state: "observer" (locked), "open" (the agent is in the chat), "typing"
// or "closed". The player never types: the field is always disabled.
function setComposer(state) {
  composerForm.dataset.state = state;
  composerInput.placeholder = '';
  composerForm.classList.remove('ready');
  if (state !== 'typing') composerInput.value = '';
}

// The agent's line appears letter by letter, then it is sent (or deleted)
function typeComposer(step, done) {
  const text = plainText(step.message);
  const set = value => {
    composerInput.value = value;
    composerInput.scrollLeft = composerInput.scrollWidth;
  };
  setComposer('typing');
  typeText(set, text, () => {
    if (step.erase) {
      eraseText(set, text, () => {
        setComposer('open');
        schedule(done, 700);
      });
      return;
    }
    composerForm.classList.add('ready');
    schedule(() => {
      setComposer('open');
      showFinaleLine(step);
      done();
    }, DRAFT_SEND);
  });
}

// Write text letter by letter through set(value), then call done
function typeText(set, text, done, count = 1) {
  set(text.slice(0, count));
  if (count >= text.length) {
    done();
    return;
  }
  schedule(() => typeText(set, text, done, count + 1), keystrokeDelay(text, count));
}

// After a hesitation, delete it letter by letter
function eraseText(set, text, done) {
  const step = count => {
    set(text.slice(0, count));
    if (count === 0) {
      done();
      return;
    }
    schedule(() => step(count - 1), Math.max(12, randomNormal(ERASE_CHAR, ERASE_CHAR / 4)));
  };
  schedule(() => step(text.length - 1), ERASE_PAUSE);
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

// Time (ms) before a message is shown: its explicit delay, or a typing time
// depending on its length (the mean one when mean is true)
function messageWait(message, mean = false) {
  if (message.delay !== undefined) return message.delay;
  const text = plainText(message.message);
  return mean ? meanTypingDelay(text) : typingDelay(text);
}

// Time to read a line already on screen (about 250 words a minute)
function readingTime(text) {
  const words = text.trim().split(/\s+/).length;
  return Math.max(1200, Math.min(9000, words * 240));
}

function meanTypingDelay(text) {
  const wordsPerSecond = 1.5;
  const inter = 1.5;
  const words = text.split(' ').length;
  return (inter + words) * (1 / wordsPerSecond) * 1000;
}

function typingDelay(text) {
  const mean = meanTypingDelay(text);
  return randomNormal(mean, mean / 10);
}

// Normally distributed random number (Box-Muller)
function randomNormal(mean, sd) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random(); // Ensuring 0 < u < 1
  while (v === 0) v = Math.random(); // Ensuring 0 < v < 1
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return Math.round(mean + z * sd);
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

// No credentials: z's first "???" arrives and the player answers it, which
// makes them i (the classic versions). In the investigation version the
// agent cannot write without blowing their cover: they hold a button to
// slip into the session as an invisible admin.
function renderLogin({ draft = '', instant = false } = {}) {
  runId++;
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
  select.value = lang;
  select.setAttribute('aria-label', t.language);
  select.addEventListener('change', onVersionChange);

  const action = version().agent ? setupHold(fragment) : setupReply(fragment, draft);
  action.hidden = false;
  log.replaceChildren(fragment);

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
    Sound.message('z');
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

// Press and hold (pointer, Space or Enter) until the bar fills; letting go
// early drains it. A click with no press behind it (assistive tech) enters
// straight away.
function setupHold(fragment) {
  const t = ui();
  const row = fragment.querySelector('.login-hold-row');
  const button = row.querySelector('#login-hold');
  button.querySelector('.login-hold-label').textContent = t.hold;
  button.title = t.holdHelp;
  let start = null;
  let frame = 0;
  let done = false;
  let lastPress = 0;

  const tick = now => {
    const p = Math.min(1, (now - start) / HOLD_MS);
    button.style.setProperty('--hold', p);
    if (p < 1) {
      frame = requestAnimationFrame(tick);
      return;
    }
    done = true;
    button.classList.remove('holding');
    button.classList.add('granted');
    button.querySelector('.login-hold-label').textContent = t.granted;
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
  return row;
}

// The answer (or the admin's entrance) shows up in the thread, then the card
// fades and the session starts. The session is saved right away, so a reload
// skips the login.
function startIntro(entrance) {
  if (loggedIn) return;
  stopRun();
  loggedIn = true;
  introPending = true;
  langProgress();
  saveState();
  loadStory();

  const card = log.querySelector('.login-container');
  const thread = card.querySelector('.login-thread');
  card.classList.add('entering');
  const field = card.querySelector('#login-input');
  if (field) field.disabled = true;

  if (entrance.sender === 'i') {
    appendMessage(entrance, CLOCK_START, thread);
    Sound.message('i');
    schedule(() => {
      appendMessage({ sender: 'admin', message: ui().signedOn }, CLOCK_START, thread);
      Sound.unlock();
    }, 900);
  } else {
    appendMessage(entrance, CLOCK_START, thread);
    Sound.unlock();
  }
  schedule(() => card.classList.add('leaving'), 2300);
  schedule(finishIntro, 2800);
}

function finishIntro() {
  introPending = false;
  if (log.querySelector('.login-container')) log.replaceChildren();
  document.body.classList.add('logged-in');
  startSession();
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

// Load the chats of the session and show the sidebar (and, in the
// investigation version, the team panel)
async function startSession() {
  const loaded = await loadStory();
  if (!loaded || !loggedIn || introPending) {
    if (!loaded) showLoadError();
    return;
  }
  story = loaded;
  clampProgress();
  buildSidebar();
  updateWindow();
  // On a phone the list starts open: there is nothing else to see yet
  if (activeChat === null && activeArchived === null && !langProgress().ended) setDrawer(true);
  if (!isAgent()) return;
  setComposer('observer');
  renderTeamFromState();
  // The story is over: only the ending screen is left
  if (langProgress().ended) {
    showEnding();
    return;
  }
  fireTrigger('start', teamClock(), false);
}

// Show what corresponds to the saved state: login or an empty chat
function renderCurrentState() {
  if (!loggedIn) {
    renderLogin();
    return;
  }
  document.body.classList.add('logged-in');
  log.replaceChildren();
  startSession().then(() => Admin.afterStart());
}

// Shortcut: open the page with ?reset to wipe saved progress and start over
if (new URLSearchParams(location.search).has('reset')) {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* storage unavailable */ }
  history.replaceState(null, '', location.pathname + location.hash);
}

loadState();
applyVersion();
renderCurrentState();
