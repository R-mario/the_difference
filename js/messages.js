// ---------------------------------------------------------------------------
// Message rendering, typing indicator, and scroll-to-bottom indicator
// ---------------------------------------------------------------------------

import { SCROLL_SLACK } from './config.js';
import {
  createSpan,
  createTime,
  dom,
  richText,
} from './dom.js';
import {
  displayName,
  ui,
} from './state.js';
import { later } from './timers.js';

let unreadBelow = 0;
const bubbles = new WeakMap(); // message -> its container in the chat log
let onHeaderUpdate = () => {};

export function initMessages({ updateHeader }) {
  onHeaderUpdate = updateHeader;
  dom.scroller.addEventListener('scroll', () => {
    if (isNearBottom() && unreadBelow > 0) {
      resetScrollButton();
    }
  }, { passive: true });
  dom.scrollBottom.addEventListener('click', () => {
    scrollToBottom(true);
  });
}

export function isNearBottom() {
  return dom.scroller.scrollHeight - dom.scroller.scrollTop - dom.scroller.clientHeight <= SCROLL_SLACK;
}

export function scrollToBottom(smooth = false) {
  dom.scroller.scrollTo({
    top: dom.scroller.scrollHeight,
    behavior: smooth ? 'smooth' : 'auto',
  });
  resetScrollButton();
}

export function resetScrollButton() {
  unreadBelow = 0;
  dom.scrollBottom.hidden = true;
}

export function notifyNewBelow(count = 1) {
  unreadBelow += count;
  const label = dom.scrollBottom.querySelector('.scroll-bottom-label');
  const badge = dom.scrollBottom.querySelector('.scroll-bottom-count');
  if (label) label.textContent = ui().newMessages;
  if (badge) badge.textContent = unreadBelow > 1 ? String(unreadBelow) : '';
  dom.scrollBottom.hidden = false;
}

function forgetNewBelow() {
  unreadBelow = Math.max(0, unreadBelow - 1);
  if (unreadBelow === 0) {
    dom.scrollBottom.hidden = true;
    return;
  }
  const badge = dom.scrollBottom.querySelector('.scroll-bottom-count');
  if (badge) badge.textContent = unreadBelow > 1 ? String(unreadBelow) : '';
}

// Run fn, and follow the new content only if the reader was already at the bottom.
// When `isNewMessage` is true and the reader has scrolled up, show the floating
// "↓ New messages" pill instead of stealing their scroll position.
export function keepAtBottom(fn, { isNewMessage = false } = {}) {
  const stick = isNearBottom();
  fn();
  if (stick) {
    dom.scroller.scrollTop = dom.scroller.scrollHeight;
    if (unreadBelow > 0) resetScrollButton();
  } else if (isNewMessage) {
    notifyNewBelow();
  }
}

// Append a message (to the chat log, or to `target`), grouping it with the
// previous one if it has the same sender. Returns its bubble.
export function appendMessage(line, time, target = dom.log) {
  const { sender, message } = line;
  removeTyping(sender, target);
  const firstTyping = target.querySelector('.typing-indicator');
  const prev = firstTyping ? firstTyping.previousElementSibling : target.lastElementChild;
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
  if (firstTyping) target.insertBefore(container, firstTyping);
  else target.appendChild(container);
  if (target === dom.log) {
    bubbles.set(line, container);
    onHeaderUpdate();
  }
  return bubble;
}

// [borrar_otros Xs]: X seconds after it arrives the line is gone, with no
// "deleted" placeholder. `gone` is the run's record of vanished lines, so that
// reopening the chat does not bring them back; `current` says whether the run
// is still the live one; `onGone` refreshes whatever else showed the line.
export function scheduleVanish(message, gone, current, onGone = () => {}) {
  if (!Number.isFinite(message.vanishAfter) || message.vanishAfter <= 0) return;
  later(() => {
    if (!current() || gone.has(message)) return;
    gone.add(message);
    removeMessage(message);
    onGone();
  }, message.vanishAfter);
}

// Take a line out of the chat log and mend the grouping around the hole
export function removeMessage(message) {
  const container = bubbles.get(message);
  if (!container || !container.isConnected) return;
  const prev = container.previousElementSibling;
  const next = container.nextElementSibling;
  // Below the visible area the reader has not seen it: the "new messages" pill must not count it
  const unseen = unreadBelow > 0 &&
    container.getBoundingClientRect().top >= dom.scroller.getBoundingClientRect().bottom;
  keepAtBottom(() => container.remove());
  [prev, next].forEach(regroup);
  if (unseen) forgetNewBelow();
  onHeaderUpdate();
}

function regroup(el) {
  if (!el || !el.classList.contains('message-container')) return;
  const sender = el.dataset.sender;
  const sameAs = other => sender !== 'admin' && Boolean(other) &&
    other.classList.contains('message-container') && other.dataset.sender === sender;
  const first = !sameAs(el.previousElementSibling);
  el.classList.toggle('msg-first', first);
  el.classList.toggle('msg-last', !sameAs(el.nextElementSibling));
  const bubble = el.querySelector('.message');
  const label = bubble.querySelector('.message-sender');
  if (first && sender !== 'z' && sender !== 'admin') {
    if (!label) bubble.prepend(createSpan('message-sender', displayName(sender)));
  } else if (label) {
    label.remove();
  }
}

// Hidden from screen readers: the log would announce every indicator
export function typingIndicator(className, sender) {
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

export function showTyping(sender, target = dom.log) {
  const existing = [...target.querySelectorAll('.typing-indicator')].find(el => el.dataset.sender === sender);
  if (existing) return;
  const add = () => target.appendChild(typingIndicator('typing-indicator', sender));
  if (target === dom.log) {
    keepAtBottom(add);
    onHeaderUpdate();
  } else {
    add();
  }
}

export function removeTyping(sender = null, target = dom.log) {
  const indicators = [...target.querySelectorAll('.typing-indicator')];
  const matching = sender ? indicators.filter(el => el.dataset.sender === sender) : indicators;
  if (!matching.length) return;
  matching.forEach(el => el.remove());
  if (target === dom.log) onHeaderUpdate();
}

// Empty the chat log (or fill it with `nodes`) and refresh the header
export function clearLog(...nodes) {
  resetScrollButton();
  dom.log.replaceChildren(...nodes);
  onHeaderUpdate(null);
}

export function showLoadError() {
  const error = document.createElement('p');
  error.className = 'chat-error';
  error.setAttribute('role', 'alert');
  error.textContent = ui().loadError;
  dom.log.replaceChildren(error);
}
