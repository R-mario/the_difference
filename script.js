// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Per language: the conversations file and the sidebar entries.
// users[i] is the sidebar label for chats[i]; users[0] is the title.
const LANGS = {
  es: {
    file: 'chats_es_adaptacion.json',
    users: ['La diferencia', 'jvicehan', 'bleepening', 'user11344', 'pimpimpq',
            'flickspirals', 'yottagod', 'hazygun', 'aredshadow', 'i'],
  },
  en: {
    file: 'chats.json',
    users: ['The Difference', 'jvicehan', 'bleepening', 'flickspirals', 'pimpimpq',
            'yottagod', 'surpr', 'hazygun', 'aredshadow', 'i'],
  },
};
const DEFAULT_LANG = 'es';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let lang = DEFAULT_LANG;
let unlockedUpTo = 0;   // sidebar entries with index <= this are visible
let activeChat = null;  // index of the chat being shown
let finale = false;     // last chat: every entry except the title disappears
let runId = 0;          // identifies the current chat run, to discard stale ones
let timers = [];        // pending timeouts of the current chat run
const chatsCache = {};  // lang -> parsed chats

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

const chatList = document.getElementById('chat-links');

function buildSidebar() {
  chatList.innerHTML = '';
  LANGS[lang].users.forEach((name, index) => {
    const link = document.createElement('a');
    link.textContent = name;
    if (index === 0) {
      link.classList.add('sidebar-title');
    } else {
      link.dataset.chat = index;
      link.classList.add('hidden');
    }
    chatList.appendChild(link);
  });
  updateSidebar();
}

function updateSidebar() {
  chatList.querySelectorAll('a[data-chat]').forEach(link => {
    const index = Number(link.dataset.chat);
    const visible = !finale && index <= unlockedUpTo;
    link.classList.toggle('show', visible);
    link.classList.toggle('hidden', !visible);
    link.classList.toggle('active', index === activeChat);
  });
}

function unlock(index) {
  unlockedUpTo = Math.max(unlockedUpTo, index);
  updateSidebar();
}

chatList.addEventListener('click', event => {
  const link = event.target.closest('a[data-chat]');
  if (link) loadChat(Number(link.dataset.chat));
});

// ---------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------

const languageSelect = document.getElementById('language-select');

function readSavedLang() {
  try {
    const saved = localStorage.getItem('language');
    return saved in LANGS ? saved : DEFAULT_LANG;
  } catch (e) {
    return DEFAULT_LANG;
  }
}

document.getElementById('apply-button').addEventListener('click', () => {
  lang = languageSelect.value;
  try { localStorage.setItem('language', lang); } catch (e) { /* storage unavailable */ }
  buildSidebar();
});

lang = readSavedLang();
languageSelect.value = lang;
buildSidebar();

// ---------------------------------------------------------------------------
// Chats
// ---------------------------------------------------------------------------

async function fetchChats() {
  if (chatsCache[lang]) return chatsCache[lang];
  try {
    const response = await fetch(LANGS[lang].file);
    chatsCache[lang] = await response.json();
    return chatsCache[lang];
  } catch (error) {
    console.error('Error fetching chats:', error);
    return [];
  }
}

function cancelTimers() {
  timers.forEach(clearTimeout);
  timers = [];
}

function schedule(fn, ms) {
  timers.push(setTimeout(fn, ms));
}

function createMessageElement({ sender, message }) {
  const container = document.createElement('div');
  container.classList.add('message-container', sender);

  const bubble = document.createElement('div');
  bubble.classList.add('message');
  if (!['self', 'admin'].includes(sender)) {
    const name = document.createElement('b');
    name.textContent = sender;
    bubble.append(name, document.createElement('br'), ` ${message}`);
  } else {
    bubble.textContent = message;
  }
  container.appendChild(bubble);
  return container;
}

// Play the chat with the given index (the same index as its sidebar entry)
async function loadChat(chatIndex) {
  cancelTimers();
  const myRun = ++runId;

  const chats = await fetchChats();
  if (myRun !== runId) return; // another chat was requested meanwhile
  const chatMessages = chats[chatIndex];
  if (!chatMessages) return;

  activeChat = chatIndex;
  finale = chatIndex === LANGS[lang].users.length - 1;
  unlock(chatIndex);

  const scroller = document.getElementById('chat-content');
  const container = document.getElementById('chat-messages');
  container.innerHTML = '';

  let delay = 0;
  chatMessages.forEach((message, index) => {
    delay += message.delay !== undefined ? message.delay : typingDelay(message.message);
    schedule(() => {
      container.appendChild(createMessageElement(message));
      scroller.scrollTop = scroller.scrollHeight;

      if (index === chatMessages.length - 1) {
        // Chat finished: unlock the next one after a short pause
        schedule(() => unlock(chatIndex + 1), randomNormal(4000, 800));
      }
    }, delay);
  });
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------

// Time (ms) before a message is shown, depending on its length
function typingDelay(text) {
  const wordsPerSecond = 1.5;
  const inter = 1.5;
  const words = text.split(' ').length;
  const mean = (inter + words) * (1 / wordsPerSecond) * 1000;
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
// Theme (not wired to anything yet)
// ---------------------------------------------------------------------------

function toggleTheme() {
  document.body.classList.toggle('dark-theme');
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

document.getElementById('login-form').addEventListener('submit', event => {
  event.preventDefault();
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;

  if (username === 'i' && password === 'z') {
    document.getElementById('login-form').innerHTML = `<div class="d-flex flex-column align-items-center justify-content-center">
      <div class="row">
          <div class="spinner-border text-success" role="status">

          </div>
        </div>
        <div class="row">
          <strong style="color:white;">Starting server</strong>
        </div>
    </div> `;
    setTimeout(() => {
      // first message from z
      document.getElementById('chat-content').innerHTML += ` <div class="message-container z"><div class="message"><b>z</b><br>???</div></div>`;
      setTimeout(() => {
        // reveal the first user
        unlock(1);
        setTimeout(() => {
          document.getElementById('chat-content').innerHTML = `<div id="chat-messages"></div>`;
        }, 1000);
      }, 1500);
    }, 1500);
  } else {
    document.getElementById('error-message').textContent = 'Please provide correct credentials.';
  }
});
