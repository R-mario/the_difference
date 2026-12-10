// ---------------------------------------------------------------------------
// DOM references and small pure DOM / text helpers
// ---------------------------------------------------------------------------

import { EVIDENCE_RE } from './config.js';

export const dom = {
  sidebar: document.getElementById('chat-list'),
  sidebarTitle: document.getElementById('sidebar-title'),
  chatList: document.getElementById('chat-links'),
  sidebarSid: document.getElementById('sidebar-sid'),
  drawerClose: document.getElementById('drawer-close'),
  drawerBackdrop: document.getElementById('drawer-backdrop'),
  chatHeader: document.getElementById('chat-header'),
  menuButton: document.getElementById('menu-button'),
  menuBadge: document.getElementById('menu-badge'),
  chatAvatar: document.getElementById('chat-avatar'),
  chatTitle: document.getElementById('chat-title'),
  chatStatus: document.getElementById('chat-status'),
  chatToast: document.getElementById('chat-toast'),
  scroller: document.getElementById('chat-content'),
  log: document.getElementById('chat-messages'),
  scrollBottom: document.getElementById('scroll-bottom'),
  skipButton: document.getElementById('skip-button'),
  composerForm: document.getElementById('composer'),
  composerInput: document.getElementById('composer-input'),
  teamWindow: document.getElementById('team-window'),
  teamBar: document.getElementById('team-window').querySelector('.fw-bar'),
  teamLog: document.getElementById('team-log'),
  teamDraft: document.getElementById('team-draft'),
  windowMin: document.getElementById('fw-min'),
  dossierList: document.getElementById('dossier-list'),
  dossierDetail: document.getElementById('dossier-detail'),
  screenEl: document.querySelector('.chat-container'),
  terminal: document.getElementById('terminal'),
  termTitle: document.getElementById('term-title'),
  termLog: document.getElementById('term-log'),
  termHint: document.getElementById('term-hint'),
  paceControls: document.getElementById('pace-controls'),
  speedToggle: document.getElementById('speed-toggle'),
  pauseToggle: document.getElementById('pause-toggle'),
  fullscreenToggle: document.getElementById('fullscreen-toggle'),
  entryNotice: document.getElementById('entry-notice'),
  noticeEyebrow: document.getElementById('notice-eyebrow'),
  noticeTitle: document.getElementById('notice-title'),
  noticeList: document.getElementById('notice-list'),
  noticeContinue: document.getElementById('notice-continue'),
};

export const phoneQuery = window.matchMedia('(max-width: 840px)');
export const touchQuery = window.matchMedia('(pointer: coarse)');

export function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Split a text with evidence markup into [{ text, key? }]
export function parseText(text) {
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

export function plainText(text) {
  return text.replace(EVIDENCE_RE, '$2');
}

export function createSpan(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

export function createEm(text) {
  const em = document.createElement('em');
  em.textContent = text;
  return em;
}

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60) % (24 * 60);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

// "HH:MM" -> seconds since midnight (00:00 if missing or malformed)
export function parseClock(text) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text || '');
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 : 0;
}

export function createTime(className, seconds) {
  const clock = document.createElement('time');
  clock.className = className;
  clock.textContent = formatTime(seconds);
  clock.dateTime = clock.textContent;
  return clock;
}

// A span with the text, its evidence fragments wrapped in .evidence
export function richText(className, text) {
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

// Initial on a colour of its own, the same for a name every time. i gets
// its cold square instead.
export function avatarFor(el, name) {
  let hue = 0;
  for (const ch of name || '') hue = (hue * 31 + ch.codePointAt(0)) % 360;
  el.style.setProperty('--hue', hue);
  el.textContent = name ? name[0].toUpperCase() : '';
  el.classList.toggle('i', name === 'i');
  return el;
}

// Temporarily suspend aria-live while dumping bulk content (read chats,
// skip, restored team logs, fast terminal output) so screen readers don't
// queue dozens of announcements.
export function withoutLive(el, fn) {
  if (!el) return fn();
  const prev = el.getAttribute('aria-live');
  if (prev && prev !== 'off') el.setAttribute('aria-live', 'off');
  try {
    return fn();
  } finally {
    if (prev && prev !== 'off') {
      requestAnimationFrame(() => el.setAttribute('aria-live', prev));
    }
  }
}
