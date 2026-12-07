// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Per language: the conversations file, the sidebar entries and the UI texts.
// users[i] is the sidebar label for chats[i]; users[0] is the title.
//
// The chat order differs between languages (the Spanish adaptation reorders
// and replaces some conversations: ES has user11344 where EN has surpr, and
// flickspirals comes later), so the same index is not the same conversation
// in both files. Progress (unlocked and read chats, and therefore the ending)
// is therefore stored per language: switching language continues from the
// progress made in that language, starting at its first chat if there is none.
// The session (logged in or not) and the chosen language are global.
const LANGS = {
  es: {
    file: 'chats_es_adaptacion.json',
    users: ['La diferencia', 'jvicehan', 'bleepening', 'user11344', 'pimpimq',
            'flickspirals', 'yottagod', 'hazygun', 'aredshadow', 'i'],
    ui: {
      language: 'Idioma',
      loginTitle: 'Iniciar sesión',
      username: 'Usuario',
      password: 'Contraseña',
      loginButton: 'Entrar',
      loginError: 'Usuario o contraseña incorrectos.',
      starting: 'Iniciando servidor',
      typing: 'está escribiendo',
      skip: 'Saltar',
      loadError: 'No se han podido cargar las conversaciones. Recarga la página para intentarlo de nuevo.',
      ending: 'La puerta sigue cerrada. Al otro lado, z espera a que alguien vuelva a escribir.',
      restart: 'Volver a empezar',
    },
  },
  en: {
    file: 'chats.json',
    users: ['The Difference', 'jvicehan', 'bleepening', 'flickspirals', 'pimpimq',
            'yottagod', 'surpr', 'hazygun', 'aredshadow', 'i'],
    ui: {
      language: 'Language',
      loginTitle: 'Log in',
      username: 'Username',
      password: 'Password',
      loginButton: 'Log in',
      loginError: 'Please provide correct credentials.',
      starting: 'Starting server',
      typing: 'is typing',
      skip: 'Skip',
      loadError: 'The conversations could not be loaded. Reload the page to try again.',
      ending: 'The door stays shut. On the other side, z waits for someone to type again.',
      restart: 'Start over',
    },
  },
};
const DEFAULT_LANG = 'es';
const STORAGE_KEY = 'the-difference';
const CREDENTIALS = { username: 'i', password: 'z' };

// Fictional clock, in seconds since midnight. Each chat starts CHAT_GAP after
// the previous one ends, and messages advance it by their mean delay, so the
// times are the same whether a chat is animated or shown at once.
const CLOCK_START = 2 * 3600 + 17 * 60; // 02:17
const CHAT_GAP = 41 * 60;

const TYPING_MIN = 500;      // waits shorter than this (ms) get no typing indicator
const TYPING_START = 0.3;    // fraction of the wait before the indicator appears
const SCROLL_SLACK = 80;     // px from the bottom that still count as "at the bottom"
const ENDING_PAUSE = 4000;   // ms between the last message and the ending screen

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let lang = DEFAULT_LANG;
let loggedIn = false;
let progress = {};          // lang -> { unlocked: highest visible chat, read: [chat indexes] }
let introPending = false;   // logged in, but the login animation is still running
let activeChat = null;      // index of the chat being shown
let run = null;             // chat being animated: { chatIndex, messages, times, shown, finished }
let runId = 0;              // identifies the current run, to discard stale ones
let timers = [];            // pending timeouts of the current run
const chatsCache = {};      // lang -> parsed chats

const chatList = document.getElementById('chat-links');
const languageSelect = document.getElementById('language-select');
const scroller = document.getElementById('chat-content');
const log = document.getElementById('chat-messages');
const skipButton = document.getElementById('skip-button');

function ui() {
  return LANGS[lang].ui;
}

function lastChatIndex() {
  return LANGS[lang].users.length - 1;
}

// ---------------------------------------------------------------------------
// Progress (localStorage is optional: every access is guarded)
// ---------------------------------------------------------------------------

function langProgress() {
  if (!progress[lang]) progress[lang] = { unlocked: 1, read: [] };
  return progress[lang];
}

function isRead(index) {
  return langProgress().read.includes(index);
}

function isEnded() {
  return isRead(lastChatIndex());
}

function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (e) { /* storage unavailable or corrupt */ }
  if (!saved || typeof saved !== 'object') return;

  if (saved.lang in LANGS) lang = saved.lang;
  loggedIn = saved.loggedIn === true;
  Object.keys(LANGS).forEach(code => {
    const p = saved.progress && saved.progress[code];
    if (!p) return;
    const last = LANGS[code].users.length - 1;
    const read = Array.isArray(p.read)
      ? p.read.filter(i => Number.isInteger(i) && i >= 1 && i <= last)
      : [];
    // A read chat always unlocks the next one, even if the page was closed
    // during the pause before the unlock
    const unlocked = Math.max(Number.isInteger(p.unlocked) ? p.unlocked : 1,
                              ...read.map(i => i + 1));
    progress[code] = { unlocked: Math.min(unlocked, last), read };
  });
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang, loggedIn, progress }));
  } catch (e) { /* storage unavailable */ }
}

function unlock(index) {
  const p = langProgress();
  p.unlocked = Math.min(Math.max(p.unlocked, index), lastChatIndex());
  saveState();
  updateSidebar();
}

function markRead(index) {
  const p = langProgress();
  if (!p.read.includes(index)) p.read.push(index);
  saveState();
  updateSidebar();
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

function buildSidebar() {
  const [title, ...names] = LANGS[lang].users;
  const heading = document.createElement('h1');
  heading.className = 'sidebar-title';
  heading.textContent = title;
  chatList.replaceChildren(heading);

  names.forEach((name, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-link hidden';
    button.dataset.chat = i + 1;
    button.textContent = name;
    chatList.appendChild(button);
  });
  updateSidebar();
}

function updateSidebar() {
  const finale = document.body.classList.contains('finale');
  const { unlocked, read } = langProgress();
  chatList.querySelectorAll('.chat-link').forEach(button => {
    const index = Number(button.dataset.chat);
    const visible = loggedIn && !introPending && !finale && index <= unlocked;
    const active = index === activeChat;
    button.classList.toggle('show', visible);
    button.classList.toggle('hidden', !visible);
    button.classList.toggle('active', active);
    button.classList.toggle('read', read.includes(index));
    button.classList.toggle('new', visible && !active && !read.includes(index));
    button.tabIndex = visible ? 0 : -1;
    button.toggleAttribute('aria-hidden', !visible);
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
}

chatList.addEventListener('click', event => {
  const button = event.target.closest('.chat-link');
  if (button) openChat(Number(button.dataset.chat));
});

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------

function applyLanguage() {
  document.documentElement.lang = lang;
  languageSelect.value = lang;
  languageSelect.setAttribute('aria-label', ui().language);
  skipButton.textContent = ui().skip;
  buildSidebar();
}

// Changing the language stops whatever is playing and shows the state of the
// new language's progress (see the note on LANGS)
languageSelect.addEventListener('change', () => {
  if (!(languageSelect.value in LANGS)) return;
  const typed = readLoginInputs();
  stopRun();
  lang = languageSelect.value;
  saveState();
  applyLanguage();
  renderCurrentState(typed);
});

// ---------------------------------------------------------------------------
// Runs (timers of the chat or login animation being played)
// ---------------------------------------------------------------------------

// Timeouts only fire if their run is still the current one
function schedule(fn, ms) {
  const myRun = runId;
  timers.push(setTimeout(() => {
    if (myRun === runId) fn();
  }, ms));
}

function cancelTimers() {
  timers.forEach(clearTimeout);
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
  removeTyping();
  skipButton.hidden = true;
  document.body.classList.remove('finale', 'ended');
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

// Append a message, grouping it with the previous one if it has the same sender
function appendMessage({ sender, message }, time) {
  removeTyping();
  const prev = log.lastElementChild;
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
    bubble.appendChild(createSpan('message-sender', sender));
  }
  bubble.appendChild(createSpan('message-text', message));
  if (sender !== 'admin') {
    const clock = document.createElement('time');
    clock.className = 'message-time';
    clock.textContent = formatTime(time);
    clock.dateTime = clock.textContent;
    bubble.appendChild(clock);
  }
  container.appendChild(bubble);
  log.appendChild(container);
}

function createSpan(className, text) {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

// Hidden from screen readers: the log would announce every indicator
function showTyping(sender) {
  removeTyping();
  const indicator = document.createElement('div');
  indicator.classList.add('typing-indicator', sender);
  indicator.setAttribute('aria-hidden', 'true');
  const dots = createSpan('typing-dots', '');
  dots.append(document.createElement('span'), document.createElement('span'),
              document.createElement('span'));
  indicator.append(createSpan('typing-name', sender), ' ',
                   createSpan('typing-label', ui().typing), dots);
  keepAtBottom(() => log.appendChild(indicator));
}

function removeTyping() {
  const indicator = log.querySelector('.typing-indicator');
  if (indicator) indicator.remove();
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

// Parsed chats of the current language, or null if they could not be loaded
async function fetchChats() {
  const code = lang;
  if (chatsCache[code]) return chatsCache[code];
  try {
    const response = await fetch(LANGS[code].file);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const chats = await response.json();
    if (!Array.isArray(chats)) throw new Error('unexpected format');
    chatsCache[code] = chats;
    return chats;
  } catch (error) {
    console.error(`Error loading ${LANGS[code].file}:`, error);
    return null;
  }
}

// Fictional time (seconds since midnight) of each message of a chat
function chatTimes(chats, chatIndex) {
  let t = CLOCK_START;
  for (let c = 0; c < chatIndex; c++) {
    chats[c].forEach(m => { t += messageWait(m, true) / 1000; });
    t += CHAT_GAP;
  }
  return chats[chatIndex].map(m => (t += messageWait(m, true) / 1000));
}

// Open the chat with the given index (the same index as its sidebar entry).
// Read chats are shown at once; new ones are animated and can be skipped.
async function openChat(chatIndex) {
  if (run && run.chatIndex === chatIndex && !run.finished) return;
  stopRun();
  const myRun = runId;

  const chats = await fetchChats();
  if (myRun !== runId) return; // something else was requested meanwhile
  if (!chats) {
    showLoadError();
    return;
  }
  const messages = chats[chatIndex];
  if (!messages) return;

  activeChat = chatIndex;
  const times = chatTimes(chats, chatIndex);
  log.replaceChildren();

  if (isRead(chatIndex)) {
    messages.forEach((m, i) => appendMessage(m, times[i]));
    scroller.scrollTop = 0;
    updateSidebar();
    return;
  }

  // The last chat is the finale: every sidebar entry disappears
  if (chatIndex === lastChatIndex()) {
    document.body.classList.add('finale');
    log.focus({ preventScroll: true });
  }
  run = { chatIndex, messages, times, shown: 0, finished: false };
  skipButton.hidden = false;
  updateSidebar();

  let at = 0;
  messages.forEach(m => {
    const wait = messageWait(m);
    if (m.sender !== 'admin' && wait >= TYPING_MIN) {
      schedule(() => showTyping(m.sender), at + wait * TYPING_START);
    }
    at += wait;
    schedule(showNextMessage, at);
  });
}

function showNextMessage() {
  keepAtBottom(() => appendMessage(run.messages[run.shown], run.times[run.shown]));
  run.shown++;
  if (run.shown === run.messages.length) finishRun(false);
}

// Show the rest of the current chat at once
function skipRun() {
  if (!run || run.finished) return;
  cancelTimers();
  keepAtBottom(() => {
    while (run.shown < run.messages.length) {
      appendMessage(run.messages[run.shown], run.times[run.shown]);
      run.shown++;
    }
  });
  finishRun(true);
  // The skip button is now hidden: move the focus to the chat just unlocked
  const next = chatList.querySelector('.chat-link.new');
  if (next) next.focus();
  else log.focus({ preventScroll: true });
}

skipButton.addEventListener('click', skipRun);

// The chat was read to the end: unlock the next one, or end the story
function finishRun(skipped) {
  run.finished = true;
  skipButton.hidden = true;
  markRead(run.chatIndex);

  if (run.chatIndex === lastChatIndex()) {
    schedule(showEnding, ENDING_PAUSE);
    return;
  }
  const next = run.chatIndex + 1;
  if (skipped) unlock(next);
  else schedule(() => unlock(next), randomNormal(4000, 800));
}

// ---------------------------------------------------------------------------
// Ending
// ---------------------------------------------------------------------------

function showEnding(focus = true) {
  stopRun();
  document.body.classList.add('finale', 'ended');
  updateSidebar();

  const screen = document.createElement('div');
  screen.className = 'ending-screen';
  const text = document.createElement('p');
  text.className = 'ending-text';
  text.textContent = ui().ending;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'restart-button';
  button.textContent = ui().restart;
  button.addEventListener('click', restart);
  screen.append(text, button);
  log.replaceChildren(screen);
  if (focus) button.focus();
}

// Forget all progress and go back to the login
function restart() {
  stopRun();
  loggedIn = false;
  progress = {};
  saveState();
  document.body.classList.remove('logged-in');
  updateSidebar();
  renderLogin();
  document.getElementById('username').focus();
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

// Time (ms) before a message is shown: its explicit delay, or a typing time
// depending on its length (the mean one when mean is true)
function messageWait(message, mean = false) {
  if (message.delay !== undefined) return message.delay;
  return mean ? meanTypingDelay(message.message) : typingDelay(message.message);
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

function renderLogin(typed = {}) {
  const fragment = document.getElementById('login-template').content.cloneNode(true);
  const t = ui();
  fragment.querySelector('.login-title').textContent = t.loginTitle;
  fragment.querySelector('.login-button').textContent = t.loginButton;
  [['#username', t.username, typed.username], ['#password', t.password, typed.password]]
    .forEach(([selector, label, value]) => {
      const input = fragment.querySelector(selector);
      input.placeholder = label;
      input.setAttribute('aria-label', label);
      input.value = value || '';
    });
  fragment.querySelector('#login-form').addEventListener('submit', onLoginSubmit);
  log.replaceChildren(fragment);
}

function readLoginInputs() {
  const username = document.getElementById('username');
  const password = document.getElementById('password');
  return username && password ? { username: username.value, password: password.value } : {};
}

function onLoginSubmit(event) {
  event.preventDefault();
  const { username, password } = readLoginInputs();
  if (username === CREDENTIALS.username && password === CREDENTIALS.password) {
    startIntro(event.currentTarget);
  } else {
    document.getElementById('error-message').textContent = ui().loginError;
  }
}

// "Starting server", then z's first message, then the first chat appears.
// The session is saved right away, so a reload skips the login.
function startIntro(form) {
  stopRun();
  loggedIn = true;
  introPending = true;
  langProgress();
  saveState();

  const spinner = document.createElement('div');
  spinner.className = 'spinner';
  spinner.setAttribute('role', 'status');
  spinner.setAttribute('aria-label', ui().starting);
  const status = document.createElement('strong');
  status.className = 'login-status';
  status.textContent = ui().starting;
  form.replaceChildren(spinner, status);
  document.getElementById('error-message').textContent = '';

  schedule(() => {
    log.replaceChildren();
    showTyping('z');
  }, 1500);
  schedule(() => appendMessage({ sender: 'z', message: '???' }, CLOCK_START), 2700);
  schedule(finishIntro, 4200);
  schedule(() => log.replaceChildren(), 5200);
}

function finishIntro() {
  introPending = false;
  document.body.classList.add('logged-in');
  updateSidebar();
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

// Show what corresponds to the saved state: login, ending or an empty chat
function renderCurrentState(typed) {
  if (!loggedIn) {
    renderLogin(typed);
    return;
  }
  document.body.classList.add('logged-in');
  if (isEnded()) showEnding(false);
  else log.replaceChildren();
  updateSidebar();
}

loadState();
applyLanguage();
renderCurrentState();
