// ---------------------------------------------------------------------------
// Finale: the agent steps into the last chat (investigation version)
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  CLOSING_PAUSE,
  DRAFT_SEND,
  MAP_OPEN_MS,
  TYPING_MIN,
  TYPING_START,
} from './config.js';
import {
  createSpan,
  dom,
  plainText,
} from './dom.js';
import {
  appendMessage,
  clearLog,
  keepAtBottom,
  removeTyping,
  showTyping,
} from './messages.js';
import {
  displayName,
  langProgress,
  saveState,
  state,
  ui,
  updateDocumentTitle,
} from './state.js';
import {
  appendTeamMessage,
  clearDraft,
  fireTrigger,
  setMinimized,
  setTab,
  showTeamChannel,
  showTeamTyping,
  teamClock,
} from './team.js';
import {
  cliLine,
  closeTerminal,
  collapseCli,
  corruptText,
  openTerminal,
  pinCliScroll,
  playCliLine,
  runCommand,
  showEnding,
  tvOff,
  tvOn,
} from './terminal.js';
import { onMessageShown } from './dossier.js';
import {
  eraseText,
  leadTime,
  messageWait,
  readingTime,
  schedule,
  typeText,
} from './timers.js';

let onFinishRun = () => {};

export function initFinale({ finishRun }) {
  onFinishRun = finishRun;
}

export function setComposer(composerState) {
  dom.composerForm.dataset.state = composerState;
  dom.composerInput.placeholder = '';
  dom.composerForm.classList.remove('ready');
  if (composerState !== 'typing') dom.composerInput.value = '';
}

export function maybeStartFinale() {
  if (!state.run || !state.run.awaitingFinale) return;
  if (!langProgress().intervened) {
    const p = langProgress();
    p.intervened = true;
    saveState();
    fireTrigger('action:intervenir', teamClock(), false, 0);
  }
  state.run.awaitingFinale = false;
  const steps = state.story.chats[state.run.chatIndex].finale;
  const from = steps.findIndex(step => step.do === state.finaleFrom);
  state.finaleFrom = null;
  state.run.finale = { steps, shown: Math.max(from, 0) };
  state.run.clock = state.run.times[state.run.messages.length - 1] || CLOCK_START;
  document.body.classList.add('intervening');
  playFinaleStep();
}

function playFinaleStep() {
  const { finale } = state.run;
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
  if (state.run.cli) {
    playCliLine(step, next);
    return;
  }
  const wait = messageWait(step);
  if (step.sender === 'agent') {
    schedule(() => typeComposer(step, next), leadTime(step));
    return;
  }
  if (dom.composerForm.dataset.state === 'observer') setComposer('open');
  if (step.sender !== 'admin' && wait >= TYPING_MIN) {
    schedule(() => showTyping(step.sender), wait * TYPING_START);
  }
  schedule(() => {
    showFinaleLine(step);
    next();
  }, wait);
}

function advanceClock(step) {
  state.run.clock += messageWait(step, true) / 1000;
  return state.run.clock;
}

function showFinaleLine(step) {
  const time = advanceClock(step);
  let bubble;
  keepAtBottom(() => {
    bubble = appendMessage(step, time);
  }, { isNewMessage: true });
  window.Sound.message(step.sender);
  onMessageShown(step, time, bubble, false);
}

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
    dom.teamDraft.textContent = value;
    dom.teamWindow.classList.add('drafting');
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
  }), leadTime(step));
}

function typeComposer(step, done) {
  const text = plainText(step.message);
  const set = value => {
    dom.composerInput.value = value;
    dom.composerInput.scrollLeft = dom.composerInput.scrollWidth;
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
    dom.composerForm.classList.add('ready');
    schedule(() => {
      setComposer('open');
      showFinaleLine(step);
      done();
    }, DRAFT_SEND);
  });
}

const SCENES = {
  shutdown(step, done) {
    removeTyping();
    setComposer('closed');
    tvOff(done);
  },

  terminal(step, done) {
    document.body.classList.remove('relay');
    setMinimized(true);
    openTerminal();
    schedule(done, 1200);
  },

  cmd(step, done) {
    if (document.body.classList.contains('relay')) {
      document.body.classList.remove('relay');
      setMinimized(true);
      updateDocumentTitle();
    }
    runCommand(step, done);
  },

  relay(step, done) {
    document.body.classList.add('relay');
    setMinimized(false);
    setTab('team');
    updateDocumentTitle();
    schedule(done, 900);
  },

  retract(step, done) {
    const lines = dom.teamLog.querySelectorAll(`.team-msg.${step.sender || 'partner'}:not(.retracted)`);
    const line = lines[lines.length - 1];
    if (line) {
      line.classList.add('retracted');
      line.querySelector('.team-text').textContent = ui().retracted;
      window.Sound.denied();
    }
    done();
  },

  cli(step, done) {
    document.body.classList.remove('relay');
    window.Sound.denied();
    schedule(() => {
      closeTerminal();
      document.body.classList.remove('isolated');
      document.body.classList.add('blackout', 'screen-dark', 'cli-session');
      state.run.cli = true;
      dom.termLog.replaceChildren();
      dom.terminal.classList.add('cli');
      dom.terminal.hidden = false;
      updateDocumentTitle();
      cliLine('term-rule', `*** ${displayName('i')} ${ui().cliJoined || 'ha abierto una sesión'} ***`);
      schedule(done, 1400);
    }, 1600);
  },

  map(step, done) {
    const shown = dom.termLog.querySelectorAll('.term-out:not(.cli-typing), .term-input');
    const last = shown[shown.length - 1];
    const wait = step.delay === undefined && dom.terminal.classList.contains('mapping') && last
      ? readingTime(last.textContent) : 0;
    schedule(() => {
      const first = !dom.terminal.classList.contains('mapping');
      dom.terminal.classList.add('mapping');
      window.Mapa.show(step.phase === 'off' ? 'end' : step.phase, step.words);
      if (first) pinCliScroll(MAP_OPEN_MS);
      dom.termLog.scrollTop = dom.termLog.scrollHeight;
      schedule(done, first ? MAP_OPEN_MS : 900);
    }, wait);
  },

  restart(step, done) {
    if (!dom.terminal.classList.contains('mapping')) pinCliScroll(MAP_OPEN_MS);
    dom.terminal.classList.add('mapping');
    const cmd = step.message
      || "sed -i 's/Laura Morant/z/g; s/Morant/z/g' /srv/sim/agentes/2455/AGENTS.md";
    const line = cliLine('term-input', '');
    line.append(createSpan('term-prompt', `${displayName('i')}$`), ' ');
    const text = createSpan('term-cmd', '');
    line.append(text, createSpan('term-caret', ''));
    schedule(() => typeText(value => { text.textContent = value; }, cmd, () => schedule(() => {
      line.classList.add('entered');
      cliLine('term-out cli-corrupt', `z> ${corruptText(step.corrupt || 'hola?')}`);
      window.Sound.denied();
      schedule(() => collapseCli(() => {
        cliLine('term-rule', ui().restarting || 'servicio reiniciado');
        schedule(done, 2200);
      }), 1400);
    }, 400)), 1200);
  },

  chat(step, done) {
    closeTerminal();
    document.body.classList.remove('blackout', 'relay', 'intervening', 'cli-session');
    document.body.classList.add('isolated');
    clearLog();
    if (step.message) appendMessage({ sender: 'admin', message: step.message }, state.run.clock);
    setComposer('open');
    tvOn();
    schedule(done, 1200);
  },
};

function endFinale() {
  const collapsed = state.run.cli;
  setComposer('closed');
  onFinishRun(false);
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
