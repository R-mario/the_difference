// ---------------------------------------------------------------------------
// Finale: the agent steps into the last chat (investigation version)
// ---------------------------------------------------------------------------

import {
  CLOCK_START,
  CLOSING_PAUSE,
  DRAFT_SEND,
  MAP_OPEN_MS,
} from './config.js';
import {
  createSpan,
  dom,
  plainText,
} from './dom.js';
import { clearLight, flashLight } from './light.js';
import {
  appendMessage,
  clearLog,
  keepAtBottom,
  removeTyping,
  scheduleVanish,
  showTyping,
} from './messages.js';
import {
  displayName,
  editionProgress,
  saveState,
  state,
  ui,
  updateDocumentTitle,
} from './state.js';
import {
  appendTeamMessage,
  clearDraft,
  fireTrigger,
  isDocked,
  removeTeamTyping,
  setMinimized,
  setTab,
  showTeamChannel,
  showTeamTyping,
  teamClock,
  whenTeamIdle,
} from './team.js';
import {
  cliCommandInstant,
  cliLine,
  cliSaid,
  closeTerminal,
  collapseCli,
  corruptText,
  openTerminal,
  pinCliScroll,
  playCliLine,
  runCliCommand,
  runCommand,
  runCommandInstant,
  showEnding,
  showInvite,
  tvOff,
  tvOn,
} from './terminal.js';
import { onMessageShown } from './dossier.js';
import {
  eraseText,
  getEffectiveSpeed,
  getRunId,
  keptText,
  leadTime,
  messageWait,
  readingTime,
  schedule,
  scheduleTyping,
  setUserPaused,
  typeOver,
  typeText,
  typingSpans,
} from './timers.js';

let onFinishRun = () => {};

// The map runs on its own clock: it goes at the pace of the story (1.5x, or
// the admin's x5...), so each phase keeps up with what i is saying
function showMap(phase, words) {
  window.Mapa.setSpeed(getEffectiveSpeed());
  window.Mapa.show(phase === 'off' ? 'end' : phase, words);
}

export function initFinale({ finishRun }) {
  onFinishRun = finishRun;
  document.addEventListener('pace-change', () => window.Mapa.setSpeed(getEffectiveSpeed()));
}

export function setComposer(composerState) {
  dom.composerForm.dataset.state = composerState;
  dom.composerInput.placeholder = '';
  dom.composerForm.classList.remove('ready');
  if (composerState !== 'typing') dom.composerInput.value = '';
}

function hasInterveneOrder() {
  return Boolean(state.story && state.story.team && state.story.team.some(
    entry => entry.messages && entry.messages.some(m => m.action === 'intervene'),
  ));
}

export function maybeStartFinale() {
  if (!state.run || !state.run.awaitingFinale) return;
  const target = state.finaleFrom;
  if (hasInterveneOrder() && !editionProgress().intervened && target === null) return;
  if (!editionProgress().intervened) {
    const p = editionProgress();
    p.intervened = true;
    saveState();
  }
  state.run.awaitingFinale = false;
  const steps = state.story.chats[state.run.chatIndex].finale;
  state.finaleFrom = null;
  let from = 0;
  if (Number.isInteger(target)) {
    from = Math.max(0, Math.min(target, steps.length));
  } else if (typeof target === 'string') {
    from = Math.max(steps.findIndex(step => step.do === target), 0);
  }
  // Jumping into the finale (admin) puts the channel where it would be by then;
  // a block that already played is not played again
  fireTrigger('action:intervenir', teamClock(), from > 0, 0);
  if (from > 0) fireTrigger(`chat:${state.run.chatIndex}:end`, teamClock(), true, 0);
  state.run.finale = { steps, shown: from };
  state.run.clock = state.run.times[state.run.messages.length - 1] || CLOCK_START;
  document.body.classList.add('intervening');
  if (from > 0) prepareFinaleAt(steps, from);
  playFinaleStep();
}

function prepareFinaleAt(steps, from) {
  let lastMap = null;
  for (let i = 0; i < from; i++) {
    const step = steps[i];
    // Steady light commands are state, so they survive a resume; blinks do not
    if (step.light && !(step.light.ms > 0)) flashLight(step.light);
    if (step.do === 'shutdown') {
      removeTyping();
      setComposer('closed');
      document.body.classList.add('blackout', 'screen-dark');
    } else if (step.do === 'terminal') {
      document.body.classList.remove('relay');
      if (!isDocked()) setMinimized(true);
      openTerminal();
    } else if (step.do === 'cmd' && state.run.cli) {
      cliCommandInstant(step);
      window.Mapa.doubt(true);
    } else if (step.do === 'cmd') {
      if (document.body.classList.contains('relay')) {
        document.body.classList.remove('relay');
        if (!isDocked()) setMinimized(true);
      }
      runCommandInstant(step);
    } else if (step.do === 'relay') {
      document.body.classList.add('relay');
      if (!isDocked()) setMinimized(false);
      setTab('team');
    } else if (step.do === 'retract') {
      const lines = dom.teamLog.querySelectorAll(`.team-msg.${step.sender || 'partner'}:not(.retracted)`);
      const line = lines[lines.length - 1];
      if (line) {
        line.classList.add('retracted');
        line.querySelector('.team-text').textContent = ui().retracted;
      }
    } else if (step.do === 'cli') {
      closeTerminal();
      document.body.classList.remove('relay', 'isolated');
      document.body.classList.add('blackout', 'screen-dark', 'cli-session');
      state.run.cli = true;
      setUserPaused(false);
      dom.termLog.replaceChildren();
      dom.terminal.classList.add('cli');
      dom.terminal.hidden = false;
      cliLine('term-rule', `*** ${displayName('i')} ${ui().cliJoined} ***`);
    } else if (step.do === 'map') {
      lastMap = step;
    } else if (step.do === 'chat') {
      closeTerminal();
      document.body.classList.remove('blackout', 'relay', 'intervening', 'cli-session');
      document.body.classList.add('isolated');
      clearLog();
      if (step.message) appendMessage({ sender: 'admin', message: step.message }, state.run.clock);
      setComposer('open');
      lastMap = null;
    } else if (step.in === 'relay') {
      if (!step.erase) appendTeamMessage(step, advanceClock(step), 'restore');
    } else if (state.run.cli) {
      if (!step.erase) {
        const name = displayName(step.sender);
        const text = plainText(step.message);
        if (step.sender !== 'agent') {
          cliSaid(step.sender, text);
        } else {
          const line = cliLine('term-input entered', '');
          line.append(createSpan('term-prompt', `${name}>`), ' ', createSpan('term-cmd', text));
        }
      }
    } else if (step.sender) {
      const time = advanceClock(step);
      if (!step.erase && !Number.isFinite(step.vanishAfter)) appendMessage(step, time);
      // its evidence and cue still reach the channel, as if it had been played
      onMessageShown(step, time, null, true);
    }
  }
  if (lastMap && state.run.cli) {
    dom.terminal.classList.add('mapping');
    showMap(lastMap.phase, lastMap.words);
    dom.termLog.scrollTop = dom.termLog.scrollHeight;
  }
  updateDocumentTitle();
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
    const play = () => schedule(() => (scene ? scene(step, next) : next()), step.delay || 0);
    if (step.do !== 'terminal') {
      play();
      return;
    }
    // The agent finishes her talk with Rea before she starts typing in the terminal
    const runId = getRunId();
    whenTeamIdle(() => {
      if (runId === getRunId()) play();
    });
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
    if (step.interrupts && step.interrupts !== 'agent') showTyping(step.interrupts);
    schedule(() => typeComposer(step, next), leadTime(step));
    return;
  }
  if (dom.composerForm.dataset.state === 'observer') setComposer('open');
  if (step.interrupts && step.interrupts !== step.sender) {
    scheduleTyping([[wait * 0.35, wait]], 0, () => showTyping(step.interrupts), () => removeTyping(step.interrupts));
  }
  if (step.sender !== 'admin') {
    scheduleTyping(typingSpans(step, wait), 0, () => showTyping(step.sender), () => removeTyping(step.sender));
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
  const run = state.run;
  if (run) scheduleVanish(step, run.gone, () => state.runs.get(run.chatIndex) === run);
}

function playRelayLine(step, done) {
  const wait = messageWait(step);
  if (step.sender !== 'agent') {
    scheduleTyping(typingSpans(step, wait), 0, () => showTeamTyping(step.sender), removeTeamTyping);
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
  if (document.body.classList.contains('term-open') && !document.body.classList.contains('relay')) {
    document.body.classList.add('relay');
    updateDocumentTitle();
  }
  showTeamChannel();
  schedule(() => typeOver(set, dom.teamDraft.textContent, text, () => {
    if (step.erase) {
      if (step.light) flashLight(step.light);
      const kept = keptText(step);
      eraseText(set, text, () => {
        if (!kept) clearDraft();
        schedule(done, 700);
      }, kept.length);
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
  const current = dom.composerInput.value;
  setComposer('typing');
  typeOver(set, current, text, () => {
    if (step.erase) {
      const kept = keptText(step);
      eraseText(set, text, () => {
        setComposer('open');
        set(kept);
        schedule(done, 700);
      }, kept.length);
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
    if (!isDocked()) setMinimized(true);
    openTerminal();
    schedule(done, 1200);
  },

  cmd(step, done) {
    if (step.light) flashLight(step.light);
    if (state.run.cli) {
      window.Mapa.doubt(); // i is reading her AGENTS.md
      runCliCommand(step, done);
      return;
    }
    if (document.body.classList.contains('relay')) {
      document.body.classList.remove('relay');
      if (!isDocked()) setMinimized(true);
      updateDocumentTitle();
    }
    runCommand(step, done);
  },

  relay(step, done) {
    document.body.classList.add('relay');
    if (!isDocked()) setMinimized(false);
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
    // The user has to accept before the last scene, which cannot be paused
    showInvite(() => {
      setUserPaused(false);
      document.body.classList.remove('relay');
      clearLight();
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
        cliLine('term-rule', `*** ${displayName('i')} ${ui().cliJoined} ***`);
        schedule(done, 1400);
      }, 150);
    });
  },

  map(step, done) {
    const shown = dom.termLog.querySelectorAll('.term-out:not(.cli-typing), .term-input');
    const last = shown[shown.length - 1];
    const wait = step.delay === undefined && dom.terminal.classList.contains('mapping') && last
      ? readingTime(last.textContent) : 0;
    schedule(() => {
      const first = !dom.terminal.classList.contains('mapping');
      dom.terminal.classList.add('mapping');
      showMap(step.phase, step.words);
      if (first) pinCliScroll(MAP_OPEN_MS);
      dom.termLog.scrollTop = dom.termLog.scrollHeight;
      schedule(done, first ? MAP_OPEN_MS : 900);
    }, wait);
  },

  restart(step, done) {
    if (!dom.terminal.classList.contains('mapping')) pinCliScroll(MAP_OPEN_MS);
    dom.terminal.classList.add('mapping');
    const cmd = step.message || ui().restartCommand;
    const line = cliLine('term-input', '');
    line.append(createSpan('term-prompt', `${displayName('i')}$`), ' ');
    const text = createSpan('term-cmd', '');
    line.append(text, createSpan('term-caret', ''));
    schedule(() => typeText(value => { text.textContent = value; }, cmd, () => schedule(() => {
      line.classList.add('entered');
      window.Mapa.rename('z'); // the sed rewrites her name at the core of the map
      cliLine('term-out cli-corrupt', `z> ${corruptText(step.corrupt || ui().corruptGreeting)}`);
      window.Sound.denied();
      schedule(() => collapseCli(() => {
        cliLine('term-rule', ui().restarting);
        schedule(done, 2200);
      }), 1400);
    }, 400)), 1200);
  },

  chat(step, done) {
    closeTerminal();
    clearLight();
    state.run.cli = false;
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
  const p = editionProgress();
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
