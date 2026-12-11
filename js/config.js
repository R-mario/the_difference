// Published editions and their locale packs. A null file keeps the edition pending.
import es from './locales/es.js';
import en from './locales/en.js';

export const LOCALES = { es, en };
export const ORIGINAL_ENABLED = false;
const originalUsers = [
  'jvicehan', 'bleepening', 'flickspirals', 'pimpimq', 'yottagod',
  'surpr', 'hazygun', 'aredshadow', 'i',
];

function edition(story, htmlLang, file) {
  return {
    story, htmlLang, file,
    title: 'FreeMe',
    manifest: LOCALES[htmlLang].manifest,
    agent: story === 'Conceptual',
    users: story === 'Original' ? originalUsers : undefined,
    ...LOCALES[htmlLang][story],
  };
}

// IDs are also the keys of existing saved games. Keep them stable.
export const EDITIONS = {
  inv: edition('Conceptual', 'es', 'investigacion_es.json'),
  inv_en: edition('Conceptual', 'en', null),
  original_es: edition('Original', 'es', 'chats_original_es.json'),
  en: edition('Original', 'en', 'chats.json'),
};

export const STORIES = {};
for (const [id, entry] of Object.entries(EDITIONS)) {
  if (entry.story === 'Original' && !ORIGINAL_ENABLED) continue;
  const editions = STORIES[entry.story] ??= {};
  editions[entry.htmlLang] = entry.file ? id : null;
}

export function isEditionEnabled(id) {
  return Object.hasOwn(EDITIONS, id) && Boolean(EDITIONS[id].file)
    && STORIES[EDITIONS[id].story]?.[EDITIONS[id].htmlLang] === id;
}

export const DEFAULT_EDITION = 'inv';
export const STORAGE_KEY = 'the-difference';
export const WINDOW_KEY = 'the-difference-window';
export const PACE_KEY = 'the-difference-pace';
export const NOTICE_KEY = 'the-difference-notice';

// User-facing reading speeds: slower (0.8x), normal, faster (capped at 1.5x)
export const USER_SPEEDS = [0.8, 1, 1.5];

// Fictional clock, in seconds since midnight
export const CLOCK_START = 2 * 3600 + 17 * 60; // 02:17
export const CHAT_GAP = 41 * 60;

export const TYPING_MIN = 500;       // waits shorter than this (ms) get no typing indicator
export const TYPING_START = 0.3;     // fraction of the wait before the indicator appears
export const INTERRUPT_HOLD = 1100;  // ms an interrupted typer keeps typing before stopping
export const INTERRUPT_QUIET = 1300; // ms of silence before it starts typing again
export const NEXT_CHAT_MIN = 1000;  // random wait (ms) between a chat ending and the next one arriving
export const NEXT_CHAT_MAX = 10000;
export const SCROLL_SLACK = 80;      // px from the bottom that still count as "at the bottom"
export const TEAM_LEAD = 1500;       // ms before the team reacts to a trigger
export const TEAM_AUTO_MIN_DELAY = 2600; // min ms after the channel stops speaking before auto-minimizing
export const DRAFT_CHAR = 55;        // mean ms per character the agent types (channel and finale)
export const DRAFT_SEND = 450;       // ms between the last character and sending it
export const OVERLAP_RESUME = 700;   // ms the agent waits to finish a line the partner beat
export const WINDOW_MARGIN = 8;      // px the floating window keeps from the viewport edges
export const CLOSING_PAUSE = 3000;   // ms between the end of the finale and the closing screen
export const TV_OFF_MS = 1100;       // old-TV switch-off animation (see .tv-off in style.css)
export const TV_ON_MS = 700;         // and its reverse
export const ERASE_CHAR = 32;        // ms per character when the agent deletes a line
export const ERASE_PAUSE = 900;      // ms of hesitation before deleting it
export const OUTPUT_LINE = 22;       // ms between lines of terminal output
export const ENDING_STEP = 1800;     // ms between the lines of the ending screen
export const HOLD_MS = 1400;         // how long the agent holds to slip in as admin
export const TOAST_MS = 7000;        // how long the new-conversation notice stays up
export const MAP_OPEN_MS = 1600;     // how long the CLI takes to shrink into its strip
export const ABSORB_MS = 4600;       // how long the mind takes the CLI text before it implodes

// Evidence markup inside a message: {{key|text}} (Unicode-safe keys)
export const EVIDENCE_RE = /\{\{([\p{L}\p{N}_-]+)\|([^}]*)\}\}/gu;
