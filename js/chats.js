// ---------------------------------------------------------------------------
// Chat playback, skip, archived rooms, and evidence jump navigation
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  INTERRUPT_HOLD,
  INTERRUPT_QUIET,
  NEXT_CHAT_MAX,
  NEXT_CHAT_MIN,
  TYPING_MIN,
  TYPING_START,
} from './config.js';
import {
  createSpan,
  dom,
  parseClock,
  plainText,
  withoutLive,
} from './dom.js';
import { onMessageShown } from './dossier.js';
import {
  maybeStartFinale,
  setComposer,
} from './finale.js';
import {
  appendMessage,
  clearLog,
  keepAtBottom,
  removeTyping,
  showTyping,
} from './messages.js';
import {
  hideToast,
  markRead,
  previewChat,
  setDrawer,
  unlock,
  updateSidebar,
} from './sidebar.js';
import {
  chatLines,
  chatTimes,
  isAgent,
  isRead,
  langProgress,
  lastChatIndex,
  saveState,
  state,
  ui,
} from './state.js';
import {
  fireTrigger,
  flushTeam,
  teamClock,
} from './team.js';
import { resetScreen } from './terminal.js';
import {
  bumpRunId,
  cancelTimers,
  messageWait,
  schedule,
} from './timers.js';

let onFinishIntro = () => {};

export function initChats({ finishIntro }) {
  onFinishIntro = finishIntro;
  dom.skipButton.addEventListener('click', skipRun);
}

export function stopRun() {
  bumpRunId();
  cancelTimers();
  if (state.introPending) onFinishIntro();
  if (state.run && state.run.finished && state.run.chatIndex < lastChatIndex()) {
    unlock(state.run.chatIndex + 1);
  }
  state.run = null;
  state.activeChat = null;
  state.activeArchived = null;
  removeTyping();
  dom.skipButton.hidden = true;
  document.body.classList.remove('finale', 'intervening');
  resetScreen();
  setComposer('observer');
  updateSidebar();
}

export function openChat(chatIndex) {
  if (state.run && state.run.chatIndex === chatIndex && !state.run.finished) return;
  stopRun();
  const chat = state.story.chats[chatIndex];
  if (!chat) return;

  state.activeChat = chatIndex;
  if (state.toastIndex === chatIndex || chatIndex === lastChatIndex()) hideToast();
  const times = chatTimes(chatIndex);
  clearLog();

  if (isRead(chatIndex)) {
    withoutLive(dom.log, () => {
      chatLines(chat).forEach((m, i) => appendMessage(m, times[i]));
    });
    dom.scroller.scrollTop = 0;
    updateSidebar();
    return;
  }

  if (chatIndex === lastChatIndex()) {
    document.body.classList.add('finale');
    dom.log.focus({ preventScroll: true });
  }
  state.run = {
    chatIndex,
    messages: chat.messages,
    times,
    shown: 0,
    finished: false,
    awaitingFinale: false,
    finale: null,
  };
  dom.skipButton.hidden = false;
  updateSidebar();
  fireTrigger(`chat:${chatIndex}:start`, times[0] || CLOCK_START, false);

  let at = 0;
  let quietUntil = 0;
  chat.messages.forEach(m => {
    const wait = messageWait(m);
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
  const i = state.run.shown;
  let bubble;
  keepAtBottom(() => {
    bubble = appendMessage(state.run.messages[i], state.run.times[i]);
  }, { isNewMessage: true });
  state.run.shown++;
  previewChat(state.run.chatIndex);
  window.Sound.message(state.run.messages[i].sender);
  onMessageShown(state.run.messages[i], state.run.times[i], bubble, false);
  const typer = state.run.messages[i].interrupts;
  if (typer) {
    showTyping(typer);
    schedule(removeTyping, INTERRUPT_HOLD);
  }
  if (state.run && state.run.shown === state.run.messages.length) messagesDone(false);
}

export function skipRun() {
  if (!state.run || state.run.finished || state.run.shown === state.run.messages.length) return;
  cancelTimers();
  withoutLive(dom.log, () => {
    keepAtBottom(() => {
      while (state.run.shown < state.run.messages.length) {
        const i = state.run.shown;
        const bubble = appendMessage(state.run.messages[i], state.run.times[i]);
        state.run.shown++;
        onMessageShown(state.run.messages[i], state.run.times[i], bubble, true);
      }
    });
  });
  previewChat(state.run.chatIndex);
  flushTeam();
  messagesDone(true);
  if (state.run && state.run.finale) {
    dom.log.focus({ preventScroll: true });
    return;
  }
  const next = dom.chatList.querySelector('.chat-view:not([hidden]) .chat-link.new');
  if (next && !dom.sidebar.inert) next.focus();
  else if (next) dom.menuButton.focus();
  else dom.log.focus({ preventScroll: true });
}

function messagesDone(skipped) {
  dom.skipButton.hidden = true;
  fireTrigger(`chat:${state.run.chatIndex}:end`, state.run.times[state.run.messages.length - 1] || CLOCK_START, skipped);
  if (state.story.chats[state.run.chatIndex].finale) {
    state.run.awaitingFinale = true;
    maybeStartFinale();
    return;
  }
  finishRun(skipped);
}

export function finishRun(skipped) {
  state.run.finished = true;
  dom.skipButton.hidden = true;
  markRead(state.run.chatIndex);

  if (state.run.chatIndex === lastChatIndex()) return;
  const next = state.run.chatIndex + 1;
  if (skipped) unlock(next);
  else schedule(() => unlock(next), NEXT_CHAT_MIN + Math.random() * (NEXT_CHAT_MAX - NEXT_CHAT_MIN));
}

// Jump from a dossier record straight to the message where that evidence appeared
export function jumpToEvidence(key) {
  if (document.body.classList.contains('finale') || !state.story) return;
  const entry = langProgress().evidence[key];
  if (!entry) return;
  let chatIndex = Number.isInteger(entry.chatIndex) ? entry.chatIndex : -1;
  if (chatIndex < 1) {
    chatIndex = state.story.chats.findIndex((c, i) => i > 0 && c.user === entry.chat);
  }
  if (chatIndex < 1 || chatIndex > langProgress().unlocked) return;
  if (state.activeChat !== chatIndex) {
    setDrawer(false);
    openChat(chatIndex);
  }
  requestAnimationFrame(() => {
    const mark = dom.log.querySelector(`.evidence[data-evidence="${key}"]`);
    if (!mark) return;
    mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    mark.classList.remove('flash');
    void mark.offsetWidth;
    mark.classList.add('flash');
    mark.addEventListener('animationend', () => mark.classList.remove('flash'), { once: true });
  });
}

// ---- Archived chats (investigation version) -------------------------------

export function openArchived(index) {
  stopRun();
  const entry = state.story.archived[index];
  if (!entry) return;
  state.activeArchived = index;
  updateSidebar();

  if (entry.corrupt) {
    showCorrupt(entry);
  } else if (Array.isArray(entry.messages)) {
    clearLog();
    withoutLive(dom.log, () => {
      let t = parseClock(entry.start);
      entry.messages.forEach(m => appendMessage(m, (t += messageWait(m, true) / 1000)));
    });
    dom.scroller.scrollTop = 0;
  } else {
    showLocked(entry);
  }
  archiveOpened(index);
}

export function archiveOpened(index) {
  if (!isAgent()) return;
  const p = langProgress();
  if (!p.archives.includes(index)) {
    p.archives.push(index);
    saveState();
    fireTrigger(`archive:${p.archives.length}`, teamClock(), false);
  }
  fireTrigger(`archive:${state.story.archived[index].user}`, teamClock(), false);
}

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
  dom.scroller.scrollTop = 0;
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
  window.Sound.denied();
}
