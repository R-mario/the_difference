// ---------------------------------------------------------------------------
// Chat playback, skip, archived rooms, and evidence jump navigation
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  INTERRUPT_HOLD,
  INTERRUPT_QUIET,
  NEXT_CHAT_MAX,
  NEXT_CHAT_MIN,
  TYPING_START,
} from './config.js';
import {
  createSpan,
  dom,
  formatTime,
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
  isNearBottom,
  keepAtBottom,
  notifyNewBelow,
  removeMessage,
  removeTyping,
  scheduleVanish,
  showTyping,
} from './messages.js';
import {
  hideToast,
  markRead,
  previewChat,
  setDrawer,
  showToast,
  unlock,
  updateSidebar,
} from './sidebar.js';
import {
  archivedEntry,
  chatLines,
  chatTimes,
  isAgent,
  isRead,
  isVanished,
  editionProgress,
  lastChatIndex,
  saveState,
  state,
  ui,
} from './state.js';
import {
  fireTrigger,
  flushTeam,
  isDocked,
  setMinimized,
  teamClock,
  whenTeamIdle,
} from './team.js';
import { resetScreen } from './terminal.js';
import {
  bumpRunId,
  cancelLater,
  cancelTimers,
  getRunId,
  later,
  messageWait,
  scheduleTyping,
  typingSpans,
} from './timers.js';

let onFinishIntro = () => {};

export function initChats({ finishIntro }) {
  onFinishIntro = finishIntro;
  dom.skipButton.addEventListener('click', skipRun);
}

function scheduleForRun(run, fn, ms) {
  const id = later(() => {
    const idx = run.timers.indexOf(id);
    if (idx !== -1) run.timers.splice(idx, 1);
    if (state.runs.get(run.chatIndex) === run) fn();
  }, ms);
  run.timers.push(id);
  return id;
}

function cancelRunTimers(run) {
  if (!run) return;
  run.timers.forEach(cancelLater);
  run.timers = [];
}

function leaveCurrentView() {
  if (state.activeChat !== null) {
    const prevRun = state.runs.get(state.activeChat);
    if (prevRun) {
      prevRun.wasAtBottom = isNearBottom();
      prevRun.scrollTop = dom.scroller.scrollTop;
    }
  }
  state.run = null;
  state.activeChat = null;
  state.activeArchived = null;
  removeTyping();
  dom.skipButton.hidden = true;
  document.body.classList.remove('finale', 'intervening');
  resetScreen();
  setComposer('observer');
}

export function stopRun() {
  bumpRunId();
  cancelTimers();
  if (state.introPending) onFinishIntro();
  state.runs.forEach(run => {
    cancelRunTimers(run);
    if (run.finished && run.chatIndex < lastChatIndex()) {
      unlock(run.chatIndex + 1);
    }
  });
  state.runs.clear();
  leaveCurrentView();
  updateSidebar();
}

export function openChat(chatIndex) {
  if (state.activeChat === chatIndex && state.activeArchived === null) return;
  const chat = state.story.chats[chatIndex];
  if (!chat) return;

  leaveCurrentView();
  state.activeChat = chatIndex;
  if (state.toastIndex === chatIndex || chatIndex === lastChatIndex()) hideToast();
  clearLog();

  const existing = state.runs.get(chatIndex);
  if (existing) {
    if (chatIndex === lastChatIndex() && !existing.finished) {
      document.body.classList.add('finale');
      dom.log.focus({ preventScroll: true });
    }
    state.run = existing;
    const hadUnread = existing.unread;
    existing.unread = 0;
    existing.unseen.clear();
    withoutLive(dom.log, () => {
      for (let i = 0; i < existing.shown; i++) {
        if (!existing.gone.has(existing.messages[i])) appendMessage(existing.messages[i], existing.times[i]);
      }
    });
    existing.typing.forEach(typer => showTyping(typer));
    dom.skipButton.hidden = existing.finished || existing.shown === existing.messages.length;
    if (existing.wasAtBottom || existing.scrollTop === null) {
      dom.scroller.scrollTop = dom.scroller.scrollHeight;
    } else {
      dom.scroller.scrollTop = existing.scrollTop;
      if (hadUnread > 0) notifyNewBelow(hadUnread);
    }
    updateSidebar();
    if (existing.awaitingFinale && !existing.finale) maybeStartFinale();
    return;
  }

  const times = chatTimes(chatIndex);
  if (isRead(chatIndex)) {
    withoutLive(dom.log, () => {
      chatLines(chat).forEach((m, i) => {
        if (!isVanished(chatIndex, m)) appendMessage(m, times[i]);
      });
    });
    dom.scroller.scrollTop = 0;
    updateSidebar();
    return;
  }

  if (chatIndex === lastChatIndex()) {
    document.body.classList.add('finale');
    dom.log.focus({ preventScroll: true });
  }
  const run = {
    chatIndex,
    messages: chat.messages,
    times,
    shown: 0,
    unread: 0,
    unseen: new Set(), // lines delivered while the chat was not open
    gone: new Set(),   // lines that have vanished ([borrar_otros])
    typing: new Set(),
    finished: false,
    awaitingFinale: false,
    finale: null,
    timers: [],
    scrollTop: null,
    wasAtBottom: true,
  };
  state.runs.set(chatIndex, run);
  state.run = run;
  dom.skipButton.hidden = false;
  updateSidebar();
  fireTrigger(`chat:${chatIndex}:start`, times[0] || CLOCK_START, false);

  let at = 0;
  let quietUntil = 0;
  const planTyper = (typer, rawSpans) => {
    // After an interruption the typer stays quiet a moment before starting again;
    // drop any span pushed past the line's arrival so it never fires late
    const spans = rawSpans
      .map(([from, to]) => [Math.max(at + from, quietUntil) - at, to])
      .filter(([from, to]) => from < to);
    scheduleTyping(spans, at, () => {
      run.typing.add(typer);
      if (state.activeChat === run.chatIndex) showTyping(typer);
    }, () => {
      run.typing.delete(typer);
      if (state.activeChat === run.chatIndex) removeTyping(typer);
    }, (fn, ms) => scheduleForRun(run, fn, ms));
  };
  chat.messages.forEach(m => {
    const wait = messageWait(m);
    if (m.typing && m.interrupts && m.interrupts !== m.sender) {
      if (m.sender !== 'admin') planTyper(m.sender, typingSpans(m, wait));
      planTyper(m.interrupts, [[wait * TYPING_START, wait]]);
    } else {
      const typer = m.interrupts || m.sender;
      let spans = m.sender === 'admin' ? [] : typingSpans(m, wait);
      if (!spans.length && m.interrupts) spans = [[wait * TYPING_START, wait]];
      planTyper(typer, spans);
    }
    at += wait;
    scheduleForRun(run, () => showNextMessage(run), at);
    if (m.interrupts) quietUntil = at + INTERRUPT_HOLD + INTERRUPT_QUIET;
  });
  if (!chat.messages.length) scheduleForRun(run, () => messagesDone(run, false), 0);
}

function showNextMessage(run) {
  const i = run.shown;
  if (i >= run.messages.length) return;
  const msg = run.messages[i];
  const time = run.times[i];
  const isActive = state.activeChat === run.chatIndex;

  run.typing.delete(msg.sender);
  if (!msg.interrupts) {
    run.typing.clear();
    if (isActive) removeTyping();
  }
  run.shown++;

  let bubble = null;
  if (isActive) {
    keepAtBottom(() => {
      bubble = appendMessage(msg, time);
    }, { isNewMessage: true });
    previewChat(run.chatIndex);
  } else {
    run.unread++;
    run.unseen.add(msg);
    updateSidebar();
    showToast(run.chatIndex, { kind: 'message' });
  }

  window.Sound.message(msg.sender);
  onMessageShown(msg, time, bubble, false, run.chatIndex);
  scheduleVanish(msg, run.gone, () => state.runs.get(run.chatIndex) === run, () => {
    // Unread and never opened: the notification goes too
    if (run.unseen.delete(msg)) run.unread--;
    updateSidebar();
    previewChat(run.chatIndex);
  });

  const typer = msg.interrupts;
  if (typer) {
    run.typing.add(typer);
    if (isActive) showTyping(typer);
    scheduleForRun(run, () => {
      run.typing.delete(typer);
      if (state.activeChat === run.chatIndex) removeTyping(typer);
    }, INTERRUPT_HOLD);
  }

  if (run.shown === run.messages.length) messagesDone(run, false);
}

export function skipRun() {
  const run = state.run;
  if (!run || run.finished || run.shown === run.messages.length) return;
  cancelRunTimers(run);
  run.typing.clear();
  removeTyping();
  // Skipping fast-forwards: lines already on screen that were about to vanish go now
  for (let i = 0; i < run.shown; i++) {
    const line = run.messages[i];
    if (Number.isFinite(line.vanishAfter) && !run.gone.has(line)) {
      run.gone.add(line);
      removeMessage(line);
      if (run.unseen.delete(line)) run.unread--;
    }
  }
  withoutLive(dom.log, () => {
    keepAtBottom(() => {
      while (run.shown < run.messages.length) {
        const i = run.shown;
        const line = run.messages[i];
        let bubble = null;
        if (Number.isFinite(line.vanishAfter)) run.gone.add(line);
        else bubble = appendMessage(line, run.times[i]);
        run.shown++;
        onMessageShown(run.messages[i], run.times[i], bubble, true, run.chatIndex);
      }
    });
  });
  previewChat(run.chatIndex);
  flushTeam();
  messagesDone(run, true);
  if (run.finale) {
    dom.log.focus({ preventScroll: true });
    return;
  }
  const next = dom.chatList.querySelector('.chat-view:not([hidden]) .chat-link.new');
  if (next && !dom.sidebar.inert) next.focus();
  else if (next) dom.menuButton.focus();
  else dom.log.focus({ preventScroll: true });
}

function messagesDone(run, skipped) {
  if (state.activeChat === run.chatIndex) dom.skipButton.hidden = true;
  fireTrigger(`chat:${run.chatIndex}:end`, run.times[run.messages.length - 1] || CLOCK_START, skipped);
  if (state.story.chats[run.chatIndex].finale) {
    run.awaitingFinale = true;
    if (state.activeChat === run.chatIndex) maybeStartFinale();
    return;
  }
  finishRun(skipped, run);
}

export function finishRun(skipped, run = state.run) {
  if (!run) return;
  run.finished = true;
  if (state.activeChat === run.chatIndex) dom.skipButton.hidden = true;
  markRead(run.chatIndex);

  if (run.chatIndex === lastChatIndex()) return;
  const next = run.chatIndex + 1;
  const { autoNext } = state.story.chats[run.chatIndex];
  if (Number.isFinite(autoNext)) {
    if (skipped) {
      unlock(next);
      return;
    }
    // [sigue 13s]: the host moves the agent into the next chat by itself, once
    // she has finished what she was telling Rea, so the channel follows the move
    scheduleForRun(run, () => {
      const id = getRunId();
      whenTeamIdle(() => {
        if (id === getRunId()) enterNext(next);
      });
    }, autoNext);
    return;
  }
  if (skipped) unlock(next);
  else scheduleForRun(run, () => unlock(next), NEXT_CHAT_MIN + Math.random() * (NEXT_CHAT_MAX - NEXT_CHAT_MIN));
}

function enterNext(index) {
  if (!state.loggedIn || !state.story || !state.story.chats[index]) return;
  if (state.runs.has(index) || isRead(index)) return; // she is there already
  unlock(index);
  hideToast();
  setDrawer(false);
  openChat(index);
}

// Jump from a dossier record straight to the message where that evidence appeared
export function jumpToEvidence(key) {
  if (document.body.classList.contains('finale') || !state.story) return;
  const entry = editionProgress().evidence[key];
  if (!entry) return;
  let chatIndex = Number.isInteger(entry.chatIndex) ? entry.chatIndex : -1;
  if (chatIndex < 1) {
    chatIndex = state.story.chats.findIndex((c, i) => i > 0 && c.user === entry.chat);
  }
  if (chatIndex < 1 || chatIndex > editionProgress().unlocked) return;
  const targetChat = state.story.chats[chatIndex];
  if (targetChat && targetChat.vanishes && isRead(chatIndex)) return;
  if (!isDocked()) setMinimized(true);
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
  if (state.activeArchived === index) return;
  const entry = archivedEntry(index);
  if (!entry) return;
  leaveCurrentView();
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
  if (Number.isInteger(index)) archiveOpened(index);
}

export function archiveOpened(index) {
  if (!isAgent()) return;
  const p = editionProgress();
  const userEvent = `archive:${state.story.archived[index].user}`;
  const isNew = !p.archives.includes(index);
  if (isNew) {
    p.archives.push(index);
    saveState();
  }
  // Record the room event first so count-based triggers can check for it (e.g. !archive:4F21)
  if (!p.events.includes(userEvent)) p.events.push(userEvent);
  if (isNew) fireTrigger(`archive:${p.archives.length}`, teamClock(), false);
  fireTrigger(userEvent, teamClock(), false);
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
  const date = entry.date || (Number.isFinite(entry.at) ? formatTime(entry.at) : '');
  const meta = createSpan('locked-meta', [entry.user, date].filter(Boolean).join(' · '));
  const text = document.createElement('p');
  text.className = 'locked-text';
  text.textContent = entry.note || ui().lockedText;
  screen.append(icon, title, meta, text);
  clearLog(screen);
  window.Sound.denied();
}
