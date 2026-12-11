// ---------------------------------------------------------------------------
// Screen effects, terminal, CLI, singularity absorption, and ending screen
// ---------------------------------------------------------------------------

import {
  ABSORB_MS,
  DRAFT_SEND,
  ENDING_STEP,
  OUTPUT_LINE,
  TV_OFF_MS,
  TV_ON_MS,
} from './config.js';
import {
  createEm,
  createSpan,
  dom,
  plainText,
  reducedMotion,
  touchQuery,
} from './dom.js';
import { clearLight } from './light.js';
import { removeTyping } from './messages.js';
import {
  hideToast,
  setDrawer,
} from './sidebar.js';
import {
  displayName,
  emptyProgress,
  saveState,
  state,
  ui,
  updateDocumentTitle,
} from './state.js';
import {
  cancelLater,
  eraseText,
  getEffectiveSpeed,
  getRunId,
  later,
  keptText,
  leadTime,
  messageWait,
  readingTime,
  schedule,
  scheduleTyping,
  typeOver,
  typeText,
  typingSpans,
} from './timers.js';

const term = { cwd: '', pager: null };
const CLI_OUTPUT_LINE = 90; // ms between lines of a command's output in the bare CLI
const ABSORB_CHAR_LIMIT = 200;

// ---- TV effects -----------------------------------------------------------

export function tvOff(done) {
  setDrawer(false);
  removeTyping();
  window.Sound.tvOff();
  document.body.classList.add('screen-dark');
  dom.screenEl.classList.remove('tv-on');
  if (reducedMotion()) {
    dom.screenEl.style.animationDuration = '';
    document.body.classList.add('blackout');
    updateDocumentTitle();
    done();
    return;
  }
  dom.screenEl.style.animationDuration = `${TV_OFF_MS / getEffectiveSpeed()}ms`;
  dom.screenEl.classList.add('tv-off');
  updateDocumentTitle();
  schedule(() => {
    document.body.classList.add('blackout');
    dom.screenEl.classList.remove('tv-off');
    dom.screenEl.style.animationDuration = '';
    updateDocumentTitle();
    done();
  }, TV_OFF_MS);
}

export function tvOn() {
  document.body.classList.remove('screen-dark');
  window.Sound.tvOn();
  updateDocumentTitle();
  if (reducedMotion()) {
    dom.screenEl.classList.remove('tv-on');
    dom.screenEl.style.animationDuration = '';
    return;
  }
  dom.screenEl.style.animationDuration = `${TV_ON_MS / getEffectiveSpeed()}ms`;
  dom.screenEl.classList.add('tv-on');
  schedule(() => {
    dom.screenEl.classList.remove('tv-on');
    dom.screenEl.style.animationDuration = '';
  }, TV_ON_MS);
}

// The invitation that gates the CLI: nothing moves until it is accepted
let invite = null;

export function dismissInvite() {
  if (!invite) return;
  invite.remove();
  invite = null;
}

export function showInvite(onAccept) {
  dismissInvite();
  const card = document.createElement('div');
  card.className = 'invite';
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-modal', 'true');
  const text = createSpan('invite-text', '');
  text.append(createSpan('invite-from', displayName('i')), ` ${ui().cliInvite}`);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'invite-accept';
  button.textContent = ui().accept;
  button.addEventListener('click', () => {
    if (invite !== card) return;
    dismissInvite();
    onAccept();
  });
  card.append(text, button);
  card.setAttribute('aria-label', text.textContent);
  document.body.appendChild(card);
  invite = card;
  window.Sound.team('i');
  button.focus({ preventScroll: true });
}

export function resetScreen() {
  dismissInvite();
  document.querySelectorAll('body > .closing-screen').forEach(el => el.remove());
  clearLight();
  document.body.classList.remove('blackout', 'screen-dark', 'relay', 'isolated', 'cli-session');
  dom.screenEl.classList.remove('tv-off', 'tv-on');
  dom.screenEl.style.animationDuration = '';
  closeTerminal();
  updateDocumentTitle();
}

// ---- Terminal -------------------------------------------------------------

export function openTerminal() {
  dom.termLog.setAttribute('aria-live', 'polite');
  if (!dom.terminal.hidden && !dom.terminal.classList.contains('cli')) {
    document.body.classList.add('term-open');
    dom.termLog.scrollTop = dom.termLog.scrollHeight;
    updateDocumentTitle();
    return;
  }
  const t = state.story.case.terminal || {};
  term.cwd = t.home || '/';
  if (dom.termTitle) dom.termTitle.textContent = `${t.user || 'agent'}@${t.host || 'localhost'}`;
  dom.termLog.replaceChildren();
  dom.termHint.hidden = true;
  dom.terminal.hidden = false;
  document.body.classList.add('term-open');
  newPromptLine();
  updateDocumentTitle();
}

export function closeTerminal() {
  if (term.pager) term.pager();
  window.Mapa.stop();
  if (window.Sound.stopCollapse) window.Sound.stopCollapse();
  dom.terminal.hidden = true;
  clearAbsorb();
  dom.terminal.classList.remove('cli', 'mapping');
  document.body.classList.remove('term-open');
  dom.termLog.setAttribute('aria-live', 'polite');
  dom.termHint.hidden = true;
  updateDocumentTitle();
}

function promptText() {
  const t = (state.story && state.story.case.terminal) || {};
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
  dom.termLog.appendChild(line);
  dom.termLog.scrollTop = dom.termLog.scrollHeight;
  return line;
}

export function runCommandInstant(step) {
  const line = dom.termLog.lastElementChild;
  if (!line) return;
  const cmd = line.querySelector('.term-cmd');
  const text = step.message || '';
  if (cmd) cmd.textContent = text;
  line.classList.add('entered');
  const cd = /^cd\s+(.+)$/.exec(text.trim());
  if (cd) term.cwd = resolvePath(cd[1]);
  const hl = grepHighlighter(text);
  (step.output || []).forEach(out => appendOutputLine(out, hl));
  newPromptLine();
}

export function runCommand(step, done) {
  const line = dom.termLog.lastElementChild;
  const cmd = line.querySelector('.term-cmd');
  const text = step.message;
  schedule(() => typeText(value => { cmd.textContent = value; }, text, () => schedule(() => {
    line.classList.add('entered');
    window.Sound.team('agent');
    const cd = /^cd\s+(.+)$/.exec(text.trim());
    if (cd) term.cwd = resolvePath(cd[1]);
    // Suspend aria-live during rapid line-by-line file output (e.g. AGENTS.md)
    const prevLive = dom.termLog.getAttribute('aria-live');
    if (step.output && step.output.length > 3) dom.termLog.setAttribute('aria-live', 'off');
    const hl = grepHighlighter(text);
    printOutput(step.output || [], () => {
      if (prevLive) dom.termLog.setAttribute('aria-live', prevLive);
      if (step.pager) {
        waitPager(step, () => {
          newPromptLine();
          schedule(done, 1500);
        });
        return;
      }
      newPromptLine();
      schedule(done, 1200);
    }, 0, hl);
  }, 350)), 900);
}

function resolvePath(path) {
  const home = (state.story.case.terminal || {}).home || '/';
  const parts = path.startsWith('/') ? [] : (path.startsWith('~') ? home : term.cwd).split('/');
  path.replace(/^~/, '').split('/').forEach(part => {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  });
  return `/${parts.filter(Boolean).join('/')}`;
}

function splitPipes(cmd) {
  const parts = [];
  let cur = '';
  let quote = '';
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) quote = '';
      cur += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
    } else if (ch === '|') {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function grepHighlighter(cmd) {
  const last = splitPipes(cmd).pop() || '';
  if (!/^grep\s/.test(last) || !/(?:^|\s)--color(?:=(?:always|auto))?(?:\s|$)/.test(last)) {
    return null;
  }
  const patternMatch = /'([^']*)'|"([^"]*)"/.exec(last);
  if (!patternMatch) return null;
  const pattern = patternMatch[1] ?? patternMatch[2];
  const before = last.slice(4, patternMatch.index);
  const shortFlags = [...before.matchAll(/(?:^|\s)-([A-Za-z]+)/g)].map(m => m[1]).join('');
  try {
    return {
      re: new RegExp(pattern, shortFlags.includes('i') ? 'gi' : 'g'),
      lineNumbers: shortFlags.includes('n'),
    };
  } catch {
    return null;
  }
}

function appendGrepHighlight(line, text, hl) {
  let prefix = '';
  let body = text;
  if (hl.lineNumbers) {
    const m = /^(\d+:)(.*)$/.exec(text);
    if (!m) return false;
    prefix = m[1];
    body = m[2];
  }
  const matches = [...body.matchAll(hl.re)].filter(m => m[0].length > 0);
  if (!matches.length) return false;
  if (prefix) line.append(prefix);
  let cursor = 0;
  for (const m of matches) {
    if (m.index > cursor) line.append(body.slice(cursor, m.index));
    line.append(createSpan('term-grep', m[0]));
    cursor = m.index + m[0].length;
  }
  if (cursor < body.length) line.append(body.slice(cursor));
  return true;
}

function appendOutputLine(text, hl = null) {
  const kind = /^# /.test(text) ? 'term-h1' : /^## /.test(text) ? 'term-h2'
    : /^---+$/.test(text) ? 'term-rule' : 'term-out';
  const line = document.createElement('div');
  line.className = `term-line ${kind}`;
  // **text** marks what matters for the conversation (see .term-hl)
  const parts = text.split(/\*\*(.+?)\*\*/);
  if (parts.length > 1) {
    parts.forEach((part, k) => line.append(k % 2 ? createSpan('term-hl', part) : part));
  } else if (!hl || !appendGrepHighlight(line, text, hl)) {
    line.textContent = text || '\u00a0';
  }
  dom.termLog.appendChild(line);
  dom.termLog.scrollTop = dom.termLog.scrollHeight;
}

function printOutput(lines, done, i = 0, hl = null) {
  if (i === lines.length) {
    done();
    return;
  }
  appendOutputLine(lines[i], hl);
  schedule(() => printOutput(lines, done, i + 1, hl), OUTPUT_LINE);
}

function waitPager(step, done) {
  const end = document.createElement('div');
  end.className = 'term-line term-end';
  end.textContent = '(END)';
  dom.termLog.appendChild(end);
  const hint = touchQuery.matches
    ? (ui().pagerHintTouch || ui().pagerHint || '')
    : (ui().pagerHint || '');
  dom.termHint.textContent = hint;
  dom.termHint.hidden = false;
  dom.termLog.scrollTop = dom.termLog.scrollHeight;
  dom.terminal.focus({ preventScroll: true });

  const myRun = getRunId();
  let timer = null;
  let armTimer = null;
  const finish = () => {
    if (!term.pager) return;
    term.pager();
    if (myRun !== getRunId()) return;
    end.remove();
    dom.termHint.hidden = true;
    done();
  };
  const onClick = event => {
    if (event.target.closest('#term-bar')) return;
    const sel = window.getSelection && window.getSelection().toString();
    if (sel) return;
    finish();
  };
  const onKey = event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target && event.target.closest('button, input, select, textarea, a, #team-window, .admin-panel')) return;
    if (/^(Arrow|Page|Home|End|Tab|Shift|Control|Alt|Meta|CapsLock|F\d+)$/.test(event.key)) return;
    if (event.key === ' ' || event.key === 'b' || event.key === 'B') {
      event.preventDefault();
      const dir = event.key === ' ' ? 1 : -1;
      dom.termLog.scrollBy({ top: dir * Math.max(80, dom.termLog.clientHeight * 0.8), behavior: 'auto' });
      return;
    }
    if (event.key === 'j' || event.key === 'k') {
      event.preventDefault();
      dom.termLog.scrollBy({ top: event.key === 'j' ? 40 : -40, behavior: 'auto' });
      return;
    }
    if (event.key === 'q' || event.key === 'Q' || event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      finish();
    }
  };
  term.pager = () => {
    term.pager = null;
    cancelLater(armTimer);
    cancelLater(timer);
    document.removeEventListener('keydown', onKey);
    dom.terminal.removeEventListener('click', onClick);
  };
  armTimer = later(() => {
    armTimer = null;
    if (!term.pager || myRun !== getRunId()) return;
    document.addEventListener('keydown', onKey);
    dom.terminal.addEventListener('click', onClick);
  }, 1500);
  timer = later(finish, step.read || 60000);
}

// ---- Bare CLI at the very end ---------------------------------------------

export function pinCliScroll(ms) {
  const end = performance.now() + ms + 100;
  const pin = now => {
    dom.termLog.scrollTop = dom.termLog.scrollHeight;
    if (now < end && dom.terminal.classList.contains('mapping')) requestAnimationFrame(pin);
  };
  requestAnimationFrame(pin);
}

export function cliLine(kind, text) {
  const line = document.createElement('div');
  line.className = `term-line ${kind}`;
  line.textContent = text;
  dom.termLog.appendChild(line);
  dom.termLog.scrollTop = dom.termLog.scrollHeight;
  return line;
}

// A line said by someone else in the CLI: *word* is highlighted (the stars
// are not shown). A lone * (a typo correction like "ordenador*") stays as is.
export function cliSaid(sender, text) {
  const line = cliLine(`term-out cli-${sender}`, `${displayName(sender)}> `);
  text.split(/\*([^*\n]+)\*/).forEach((part, i) => {
    if (i % 2) line.append(createSpan('cli-em', part));
    else if (part) line.append(part);
  });
  return line;
}

// The caret stays solid while characters are changing and blinks again once
// the line has been idle for a moment
function keepCaretLit(line) {
  line.classList.add('typing');
  clearTimeout(line.caretTimer);
  line.caretTimer = setTimeout(() => line.classList.remove('typing'), 500);
}

function showCliTyping(sender) {
  if (dom.termLog.querySelector(`.cli-typing[data-sender="${sender}"]`)) return;
  const line = cliLine(`term-out cli-${sender} cli-typing`, `${displayName(sender)}> `);
  line.dataset.sender = sender;
  line.append(createSpan('cli-dots', '···'));
}

function hideCliTyping(sender) {
  const typing = dom.termLog.querySelector(`.cli-typing[data-sender="${sender}"]`);
  if (typing) typing.remove();
}

export function playCliLine(step, done) {
  const name = displayName(step.sender);
  const text = plainText(step.message);
  if (step.interrupts && step.interrupts !== step.sender) showCliTyping(step.interrupts);
  if (step.sender !== 'agent') {
    const wait = messageWait(step);
    scheduleTyping(typingSpans(step, wait), 0, () => showCliTyping(step.sender),
                   () => hideCliTyping(step.sender));
    schedule(() => {
      hideCliTyping(step.sender);
      cliSaid(step.sender, text);
      window.Sound.cli(step.sender);
      done();
    }, wait);
    return;
  }
  // A line a [borrar] left half-written stays open and the next one carries on from it
  let line = dom.termLog.querySelector('.term-input.cli-draft');
  if (line) {
    dom.termLog.appendChild(line);
  } else {
    line = cliLine('term-input', '');
    line.append(createSpan('term-prompt', `${name}>`), ' ', createSpan('term-cmd', ''),
                createSpan('term-caret', ''));
  }
  const typed = line.querySelector('.term-cmd');
  const set = value => {
    typed.textContent = value;
    keepCaretLit(line);
    dom.termLog.scrollTop = dom.termLog.scrollHeight;
  };
  schedule(() => typeOver(set, typed.textContent, text, () => {
    line.classList.remove('cli-draft');
    if (step.erase) {
      const kept = keptText(step);
      eraseText(set, text, () => {
        if (kept) line.classList.add('cli-draft');
        else line.remove();
        schedule(done, 700);
      }, kept.length);
      return;
    }
    schedule(() => {
      line.classList.add('entered');
      window.Sound.cli('agent');
      dom.termLog.querySelectorAll('.cli-typing').forEach(t => dom.termLog.appendChild(t));
      dom.termLog.scrollTop = dom.termLog.scrollHeight;
      done();
    }, DRAFT_SEND);
  }), leadTime(step));
}

// A command typed by i in the bare CLI. The output is one block so it keeps
// its columns; lines that look like a unified diff are colored.
function cliOutputClass(text) {
  if (/^(---|\+\+\+)(\s|$)/.test(text)) return 'diff-file';
  if (/^@@/.test(text)) return 'diff-hunk';
  if (/^\+/.test(text)) return 'diff-add';
  if (/^-/.test(text)) return 'diff-del';
  return 'diff-ctx';
}

function cliPromptLine(text, entered) {
  const line = cliLine('term-input', '');
  const typed = createSpan('term-cmd', text);
  line.append(createSpan('term-prompt', `${displayName('i')}$`), ' ', typed);
  if (entered) line.classList.add('entered');
  else line.append(createSpan('term-caret', ''));
  return { line, typed };
}

function cliOutputBlock(lines, paced, done) {
  const block = cliLine('term-out term-diff', '');
  const add = i => {
    if (i) block.append('\n');
    block.append(createSpan(cliOutputClass(lines[i]), lines[i] || ' '));
    dom.termLog.scrollTop = dom.termLog.scrollHeight;
  };
  if (!paced) {
    lines.forEach((_, i) => add(i));
    return;
  }
  const next = i => {
    if (i === lines.length) {
      done();
      return;
    }
    add(i);
    schedule(() => next(i + 1), CLI_OUTPUT_LINE);
  };
  next(0);
}

export function cliCommandInstant(step) {
  cliPromptLine(step.message || '', true);
  if (step.output && step.output.length) cliOutputBlock(step.output, false);
}

export function runCliCommand(step, done) {
  const { line, typed } = cliPromptLine('', false);
  const lines = step.output || [];
  const read = () => schedule(done, step.read || readingTime(lines.join(' ')));
  schedule(() => typeText(value => {
    typed.textContent = value;
    dom.termLog.scrollTop = dom.termLog.scrollHeight;
  }, step.message || '', () => schedule(() => {
    line.classList.add('entered');
    window.Sound.cli('i');
    if (lines.length) cliOutputBlock(lines, true, read);
    else read();
  }, 400)), 1200);
}

// ---- Singularity absorption (character or word-grouped for smooth 60fps) ---

export function collapseCli(done) {
  const myRun = getRunId();
  const ms = reducedMotion() ? 900 : ABSORB_MS;
  const box = dom.terminal.getBoundingClientRect();
  const center = window.Mapa.center() || { x: box.left + box.width / 2, y: box.top + box.height * 0.3 };
  absorbText(center, ms);
  window.Sound.collapse(ms / 1000);
  window.Mapa.absorb(ms, () => {
    if (myRun !== getRunId()) return;
    clearAbsorb();
    dom.termLog.replaceChildren();
    dom.terminal.classList.remove('mapping');
    schedule(done, 1600);
  });
}

function collectTokens(view, byWord) {
  const range = document.createRange();
  const tokens = [];
  dom.termLog.querySelectorAll('.term-line').forEach(line => {
    const r = line.getBoundingClientRect();
    if (r.bottom < view.top || r.top > view.bottom) return;
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const style = getComputedStyle(node.parentElement);
      if (byWord) {
        for (const match of node.data.matchAll(/\S+/g)) {
          const start = match.index;
          const end = start + match[0].length;
          range.setStart(node, start);
          range.setEnd(node, end);
          const rect = range.getBoundingClientRect();
          if (!rect.width || rect.bottom < view.top || rect.top > view.bottom) continue;
          tokens.push({
            ch: match[0],
            rect,
            color: style.color,
            font: style.fontWeight,
            size: style.fontSize,
            spacing: style.letterSpacing,
          });
        }
      } else {
        let i = 0;
        for (const ch of node.data) {
          range.setStart(node, i);
          range.setEnd(node, i + ch.length);
          i += ch.length;
          if (!ch.trim()) continue;
          const rect = range.getBoundingClientRect();
          if (!rect.width || rect.bottom < view.top || rect.top > view.bottom) continue;
          tokens.push({
            ch,
            rect,
            color: style.color,
            font: style.fontWeight,
            size: style.fontSize,
            spacing: style.letterSpacing,
          });
        }
      }
    }
  });
  return tokens;
}

function absorbText(center, ms) {
  const box = dom.terminal.getBoundingClientRect();
  const view = dom.termLog.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'term-absorb';

  // Estimate visible non-space characters first; group by word if above threshold
  let visibleChars = 0;
  dom.termLog.querySelectorAll('.term-line').forEach(line => {
    const r = line.getBoundingClientRect();
    if (r.bottom >= view.top && r.top <= view.bottom) {
      visibleChars += line.textContent.replace(/\s+/g, '').length;
    }
  });
  const tokens = collectTokens(view, visibleChars > ABSORB_CHAR_LIMIT);

  const fadeTop = dom.terminal.classList.contains('mapping') ? 48 : 0;
  const far = tokens.reduce((m, l) => Math.max(m, Math.hypot(
    l.rect.left - center.x, l.rect.top - center.y)), 1);
  const near = tokens.reduce((m, l) => Math.min(m, Math.hypot(
    l.rect.left - center.x, l.rect.top - center.y)), far);
  const still = reducedMotion();

  tokens.forEach(({ ch, rect, color, font, size, spacing }) => {
    const span = document.createElement('span');
    span.textContent = ch;
    span.style.left = `${rect.left - box.left}px`;
    span.style.top = `${rect.top - box.top}px`;
    span.style.lineHeight = `${rect.height}px`;
    span.style.color = color;
    span.style.fontWeight = font;
    span.style.fontSize = size;
    span.style.letterSpacing = spacing;
    layer.appendChild(span);
    const alpha = fadeTop ? Math.max(0, Math.min(1, (rect.top - view.top) / fadeTop)) : 1;
    if (still) {
      span.animate([{ opacity: alpha }, { opacity: 0 }], { duration: ms * 0.8, fill: 'forwards' });
      return;
    }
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
        opacity: alpha * (p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2),
      });
    }
    const d = Math.hypot(rect.left - center.x, rect.top - center.y);
    const duration = 1000 + Math.random() * 400;
    const delay = ((d - near) / Math.max(1, far - near)) * (ms - 1500) + Math.random() * 100;
    span.animate(frames, { duration, delay, easing: 'linear', fill: 'both' });
  });
  dom.terminal.appendChild(layer);
  dom.termLog.style.visibility = 'hidden';
}

export function clearAbsorb() {
  dom.terminal.querySelectorAll('.term-absorb').forEach(layer => layer.remove());
  dom.termLog.style.visibility = '';
}

export function corruptText(text) {
  const noise = '▒░▓#%&?¿';
  return [...text].map(c => (c !== ' ' && Math.random() < 0.45
    ? noise[Math.floor(Math.random() * noise.length)] : c)).join('');
}

// ---- Ending screen --------------------------------------------------------

// A run of data that never settles: what the ending won't say is being started
function corruptGlyphs() {
  const span = createSpan('ending-corrupt', '');
  span.setAttribute('aria-hidden', 'true');
  const glyphs = '▒░▓█#%&?¿/\\<>_0123456789ABCDEF';
  const pick = () => glyphs[Math.floor(Math.random() * glyphs.length)];
  const scramble = () => {
    const length = 7 + Math.floor(Math.random() * 4);
    span.textContent = Array.from({ length }, pick).join('');
  };
  scramble();
  if (!reducedMotion()) {
    const timer = setInterval(() => {
      if (!span.isConnected) clearInterval(timer);
      else scramble();
    }, 70);
  }
  return span;
}

export function showEnding() {
  document.querySelectorAll('body > .closing-screen').forEach(el => el.remove());
  document.body.classList.add('blackout', 'screen-dark');
  const overlay = document.createElement('div');
  overlay.className = 'closing-screen ending';
  overlay.setAttribute('role', 'status');
  const lines = Array.isArray(state.story.case.ending) && state.story.case.ending.length
    ? state.story.case.ending : [state.story.case.closing || ui().closed];
  lines.forEach((text, i) => {
    const line = document.createElement('p');
    line.className = 'closing-text';
    text.split(/(\[corrupt(?:o)?\])/i).forEach(part => {
      if (/^\[corrupt(?:o)?\]$/i.test(part)) line.appendChild(corruptGlyphs());
      else if (part) line.append(part);
    });
    line.style.animationDelay = `${(i * ENDING_STEP) / 1000}s`;
    overlay.appendChild(line);
  });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'closing-button';
  button.textContent = ui().restart;
  button.disabled = true;
  button.style.pointerEvents = 'none';
  button.style.animationDelay = `${(lines.length * ENDING_STEP + 600) / 1000}s`;
  const enableButton = () => {
    button.disabled = false;
    button.style.pointerEvents = '';
  };
  button.addEventListener('animationstart', enableButton, { once: true });
  setTimeout(enableButton, lines.length * ENDING_STEP + 700);
  button.addEventListener('click', restart);
  overlay.appendChild(button);
  const c = ui().endCredit;
  if (c) {
    const credit = document.createElement('div');
    credit.className = 'ending-credit';
    const link = document.createElement('a');
    link.href = c.link.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = c.link.text;
    credit.append(c.before, createEm(c.title), c.by, link, c.middle, createEm(c.book), c.after);
    if (c.author) credit.append(document.createElement('br'), c.author);
    credit.style.animationDelay = `${(lines.length * ENDING_STEP + 1400) / 1000}s`;
    overlay.appendChild(credit);
  }
  document.body.appendChild(overlay);
  overlay.tabIndex = -1;
  overlay.focus({ preventScroll: true });
  updateDocumentTitle();
}

export function restart() {
  state.progress[state.editionId] = emptyProgress();
  state.loggedIn = false;
  hideToast();
  saveState();
  location.reload();
}
