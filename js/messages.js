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

let unreadBelow = 0;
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
export function appendMessage({ sender, message }, time, target = dom.log) {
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
  if (target === dom.log) onHeaderUpdate(null);
  return bubble;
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
  removeTyping();
  keepAtBottom(() => target.appendChild(typingIndicator('typing-indicator', sender)));
  if (target === dom.log) onHeaderUpdate();
}

export function removeTyping() {
  const indicator = dom.log.querySelector('.typing-indicator');
  if (!indicator) return;
  indicator.remove();
  onHeaderUpdate(null);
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
