// ---------------------------------------------------------------------------
// Shared application state, persistence, story loading, and document title
// ---------------------------------------------------------------------------

import {
  CHAT_GAP,
  CLOCK_START,
  DEFAULT_EDITION,
  isEditionEnabled,
  EDITIONS,
  STORAGE_KEY,
} from './config.js';
import { dom } from './dom.js';
import { messageWait } from './timers.js';

export const state = {
  editionId: DEFAULT_EDITION,
  loggedIn: false,
  progress: {},         // version -> { unlocked, read, evidence, fired, events, archives, intervened, ended }
  introPending: false,
  story: null,
  activeChat: null,
  activeArchived: null,
  archiveView: false,
  run: null,
  runs: new Map(),      // chatIndex -> active or completed run in this session
  storyCache: {},       // version -> story
  verified: {},         // evidence key -> { status, tone }
  finaleFrom: null,     // set by admin panel to jump straight to a scene
  toastIndex: null,
  activeDossierKey: null,
};

export function version() {
  return EDITIONS[state.editionId];
}

export function selectEdition(id) {
  if (state.loggedIn || id === state.editionId || !isEditionEnabled(id)) return false;
  state.editionId = id;
  saveState();
  return true;
}

export function ui() {
  return version().ui;
}

export function isAgent() {
  return Boolean(state.story && state.story.agent);
}

export function lastChatIndex() {
  return state.story.chats.length - 1;
}

export function emptyProgress() {
  return {
    unlocked: 0,
    read: [],
    evidence: {},
    fired: [],
    events: [],
    archives: [],
    intervened: false,
    ended: false,
  };
}

export function editionProgress() {
  if (!state.progress[state.editionId]) state.progress[state.editionId] = emptyProgress();
  return state.progress[state.editionId];
}

export function isRead(index) {
  return editionProgress().read.includes(index);
}

export function firstUnlocked() {
  return state.story.case.startLocked ? 0 : 1;
}

export function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (e) { /* storage unavailable or corrupt */ }
  if (!saved || typeof saved !== 'object') return;

  const savedLang = saved.lang === 'es' ? 'original_es' : saved.lang;
  if (isEditionEnabled(savedLang)) {
    state.editionId = savedLang;
    state.loggedIn = saved.loggedIn === true;
  } else {
    state.editionId = DEFAULT_EDITION;
    state.loggedIn = false;
  }
  Object.keys(EDITIONS).forEach(code => {
    const p = saved.progress?.[code] ?? (code === 'original_es' ? saved.progress?.es : undefined);
    if (!p || typeof p !== 'object') return;
    const read = Array.isArray(p.read) ? p.read.filter(i => Number.isInteger(i) && i >= 1) : [];
    const unlocked = Math.max(Number.isInteger(p.unlocked) ? p.unlocked : 0,
                              ...read.map(i => i + 1));
    state.progress[code] = {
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

export function clampProgress() {
  const p = editionProgress();
  const last = lastChatIndex();
  p.read = p.read.filter(i => i <= last);
  p.unlocked = Math.min(Math.max(p.unlocked, firstUnlocked()), last);
  // A reload between a chat ending and the next one arriving must not strand the story
  if (p.unlocked >= 1 && p.read.includes(p.unlocked) && p.unlocked < last) p.unlocked++;
  p.fired = p.fired.filter(f => f.id < state.story.team.length);
  p.archives = p.archives.filter(i => i < state.story.archived.length);
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      lang: state.editionId,
      loggedIn: state.loggedIn,
      progress: state.progress,
    }));
  } catch (e) { /* storage unavailable */ }
}

// ---- story loading --------------------------------------------------------

export async function loadStory() {
  const code = state.editionId;
  if (state.storyCache[code]) return state.storyCache[code];
  const { file } = EDITIONS[code];
  try {
    const response = await fetch(file);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.storyCache[code] = normalizeStory(EDITIONS[code], await response.json());
    return state.storyCache[code];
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
      case: {},
      evidence: {},
      team: [],
      archived: [],
    };
  }
  if (!data || !Array.isArray(data.chats)) throw new Error('unexpected format');
  return {
    agent: true,
    chats: data.chats.map(c => ({
      user: c.user || null,
      messages: Array.isArray(c.messages) ? c.messages : [],
      finale: Array.isArray(c.finale) ? c.finale : null,
      vanishes: c.vanishes === true,
      autoNext: Number.isFinite(c.autoNext) ? c.autoNext : null,
    })),
    case: data.case || {},
    evidence: data.evidence || {},
    team: Array.isArray(data.team) ? data.team : [],
    archived: Array.isArray(data.archived) ? data.archived : [],
  };
}

// Display name of a sender: "agent" and "partner" are the case's agents
export function senderName(sender) {
  if (sender === 'agent') return (state.story && state.story.case.agent) || 'agent';
  if (sender === 'partner') return (state.story && state.story.case.partner) || 'partner';
  return sender;
}

// Name of a sender inside the chat: the agent signs as the case's chatName
export function displayName(sender) {
  if (sender === 'agent' && state.story && state.story.case.chatName) return state.story.case.chatName;
  return senderName(sender);
}

// A finale step that is an ordinary line of the chat
export function isChatLine(step) {
  return Boolean(step.sender) && !step.do && step.in !== 'relay' && !step.erase;
}

// Every line of a chat: its messages, then the lines of its finale that
// happen in that same room (up to its first scene)
export function chatLines(chat) {
  if (!chat.finale) return chat.messages;
  const scene = chat.finale.findIndex(step => step.do);
  const room = scene === -1 ? chat.finale : chat.finale.slice(0, scene);
  return chat.messages.concat(room.filter(isChatLine));
}

// A line with [borrar_otros] leaves no trace once it has vanished: in a live
// run when its timer has fired, and in any later replay always
export function isVanished(chatIndex, line) {
  const run = state.runs.get(chatIndex);
  return run ? run.gone.has(line) : Number.isFinite(line.vanishAfter);
}

// An archived room: a number is one of the story's archived rooms, and
// `chat:N` a chat that vanished ([desaparece]) and was archived, emptied, when
// it ended
export function archivedEntry(key) {
  if (typeof key === 'string' && key.startsWith('chat:')) {
    const index = Number(key.slice(5));
    const chat = state.story.chats[index];
    if (!chat) return null;
    const times = chatTimes(index);
    return { user: chat.user, at: times[times.length - 1] };
  }
  return state.story.archived[key] || null;
}

// Fictional time (seconds since midnight) of each line of a chat
export function chatTimes(chatIndex) {
  let t = CLOCK_START;
  for (let c = 0; c < chatIndex; c++) {
    chatLines(state.story.chats[c]).forEach(m => { t += messageWait(m, true) / 1000; });
    t += CHAT_GAP;
  }
  return chatLines(state.story.chats[chatIndex]).map(m => (t += messageWait(m, true) / 1000));
}

// Dynamic tab title: "(N) FreeMe" when new chats wait, or scene-specific in the finale
export function updateDocumentTitle() {
  const base = version().title;
  if (document.body.querySelector(':scope > .closing-screen')) {
    document.title = '…';
    return;
  }
  if (!dom.terminal.hidden) {
    if (dom.terminal.classList.contains('cli')) {
      document.title = `i · ${base}`;
    } else {
      const t = (state.story && state.story.case.terminal) || {};
      document.title = `${t.user || 'agent'}@${t.host || 'localhost'}`;
    }
    return;
  }
  if (document.body.classList.contains('relay')) {
    document.title = 'secure-relay';
    return;
  }
  if (document.body.classList.contains('blackout') || document.body.classList.contains('screen-dark')) {
    document.title = '…';
    return;
  }
  const unreadCount = dom.chatList.querySelectorAll('.chat-link.new').length;
  document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base;
}
