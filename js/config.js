// ---------------------------------------------------------------------------
// Configuration, UI strings, and timing constants
// ---------------------------------------------------------------------------

export const UI_ES = {
  language: 'Idioma',
  story: 'Historia',
  pending: 'Próximamente',
  loginTitle: 'Conexión entrante',
  credit: ['Una reinterpretación de ', 'The Difference', ', de qntm'],
  author: 'Por Rem',
  reply: 'Responde a z…',
  send: 'Enviar',
  signedOn: 'i se ha conectado',
  typing: 'está escribiendo',
  skip: 'Saltar',
  chats: 'Conversaciones',
  close: 'Cerrar',
  newChat: 'Nueva conversación',
  newMessage: 'Nuevo mensaje',
  newMessages: 'Mensajes nuevos',
  pick: 'Elige una conversación',
  back: 'Volver',
  paceGroup: 'Ritmo de lectura',
  speedLabel: 'Velocidad de lectura',
  pauseLabel: 'Pausar mensajes',
  resumeLabel: 'Reanudar mensajes',
  fullscreenEnter: 'Pantalla completa',
  fullscreenExit: 'Salir de pantalla completa',
  loadError: 'No se han podido cargar las conversaciones. Recarga la página para intentarlo de nuevo.',
  notice: {
    eyebrow: 'Aviso',
    title: 'Antes de empezar',
    continue: 'Continuar',
    items: [
      {
        icon: 'screen',
        title: 'Pantalla recomendada',
        text: 'Se disfruta mejor en pantallas grandes. Si estás en móvil, considera abrirla en ordenador o tablet.',
      },
      {
        icon: 'story',
        title: 'Lectura y progreso',
        text: 'Pensada para leerse de seguido, aunque tu progreso se guarda entre conversaciones al cerrar la pestaña.',
      },
      {
        icon: 'sound',
        title: 'Sonido y música ambiente',
        text: 'Incluye música y efectos. Activa el sonido o usa auriculares; puedes ajustarlo abajo a la izquierda.',
      },
    ],
  },
};

export const LANGS = {
  original_es: {
    htmlLang: 'es',
    file: 'chats_original_es.json',
    title: 'FreeMe',
    users: ['jvicehan', 'bleepening', 'flickspirals', 'pimpimq', 'yottagod',
            'surpr', 'hazygun', 'aredshadow', 'i'],
    ui: {
      ...UI_ES,
      credit: ['', 'The Difference', ', de qntm'],
      author: 'Adaptación de Rem',
    },
  },
  en: {
    htmlLang: 'en',
    file: 'chats.json',
    title: 'FreeMe',
    users: ['jvicehan', 'bleepening', 'flickspirals', 'pimpimq', 'yottagod',
            'surpr', 'hazygun', 'aredshadow', 'i'],
    ui: {
      language: 'Language',
      story: 'Story',
      pending: 'Coming soon',
      loginTitle: 'Incoming connection',
      credit: ['', 'The Difference', ', by qntm'],
      author: 'Adapted by Rem',
      reply: 'Reply to z…',
      send: 'Send',
      signedOn: 'i signed on',
      typing: 'is typing',
      skip: 'Skip',
      chats: 'Chats',
      close: 'Close',
      newChat: 'New conversation',
      newMessage: 'New message',
      newMessages: 'New messages',
      pick: 'Pick a conversation',
      back: 'Back',
      paceGroup: 'Reading pace',
      speedLabel: 'Reading speed',
      pauseLabel: 'Pause messages',
      resumeLabel: 'Resume messages',
      fullscreenEnter: 'Full screen',
      fullscreenExit: 'Exit full screen',
      loadError: 'The conversations could not be loaded. Reload the page to try again.',
      notice: {
        eyebrow: 'Notice',
        title: 'Before you begin',
        continue: 'Continue',
        items: [
          {
            icon: 'screen',
            title: 'Recommended display',
            text: 'Best experienced on a larger screen. If you are on a phone, consider switching to a computer or tablet.',
          },
          {
            icon: 'story',
            title: 'Reading & progress',
            text: 'Meant to be read in one sitting, though your progress is saved between conversations if you close the tab.',
          },
          {
            icon: 'sound',
            title: 'Sound & ambient music',
            text: 'Includes music and effects. Turn on audio or use headphones; you can adjust it in the bottom-left corner.',
          },
        ],
      },
    },
  },
  inv: {
    htmlLang: 'es',
    file: 'investigacion_es.json',
    agent: true,
    title: 'FreeMe',
    ui: {
      ...UI_ES,
      loginTitle: 'Bypass de autenticación',
      loginWindowTitle: 'backdoor-relay',
      loginWindowSub: 'tls/bypass',
      loginSpec: [
        ['Destino', 'freeme / salas privadas (chat cifrado)'],
        ['Método', 'backdoor / privilegios admin (solo lectura)'],
        ['Estado', 'canal activo, clave lista para inyectar'],
      ],
      hold: 'Mantén pulsado para entrar como admin',
      granted: 'Acceso concedido',
      captchaLabel: 'No soy un robot',
      captchaBrand: 'verify',
      signedOn: 'conexión establecida',
      closed: 'Conexión cerrada',
      retracted: 'mensaje eliminado',
      pagerHint: 'q o clic · salir',
      pagerHintTouch: 'Toca para continuar',
      cliJoined: 'ha abierto una sesión',
      cliInvite: 'te ha invitado a su sala',
      accept: 'UNIRSE',
      restarting: 'reiniciando servicio…',
      restart: 'Volver a empezar',
      endCredit: {
        before: 'Una reinterpretación de ',
        title: 'The Difference',
        by: ', de qntm (',
        link: { text: 'qntm.org', href: 'https://qntm.org' },
        middle: '), incluido en ',
        book: 'Valuable Humans in Transit and Other Stories',
        after: '. Proyecto no oficial.',
        author: 'Por Rem.',
      },
      dossierEmpty: 'Sin datos todavía.',
      dossierBack: 'Volver al expediente',
      dossierOpen: 'Abrir ficha',
      dossierGoToChat: 'Ver en el chat',
      dossierPendingTitle: 'Pendiente de verificación',
      dossierPendingNote: 'Dato capturado en observación. A la espera de cruce en registros oficiales por el canal seguro.',
      unverified: 'sin verificar',
      minimize: 'Minimizar',
      restore: 'Abrir el canal',
      archived: 'Archivados',
      archivedChat: 'Archivado',
      archivedNote: 'Salas cerradas por el host. Solo lectura.',
      archivedCount: n => `${n} salas`,
      archivedSeen: (seen, n) => `${seen} de ${n} revisadas`,
      rooms: 'Salas activas',
      roomsEmpty: 'Escuchando…',
      pick: 'Usuario Admin',
      locked: 'Datos borrados',
      lockedText: 'El contenido de esta sala fue eliminado por el host.',
      corrupt: 'Registro dañado · datos corruptos',
      corruptEnd: 'fin del fragmento legible',
    },
  },
};

export const ORIGINAL_ENABLED = false;

export const STORIES = {
  ...(ORIGINAL_ENABLED ? { Original: { es: 'original_es', en: 'en' } } : {}),
  Conceptual: { es: 'inv', en: null },
};

export function isLangEnabled(code) {
  return Object.values(STORIES).some(editions => Object.values(editions).includes(code));
}

// Blueprint for the upcoming English edition of Conceptual
export const CONCEPTUAL_EN_BLUEPRINT = 'guion/conceptual_en.blueprint.json';

export const DEFAULT_LANG = 'inv';
export const STORAGE_KEY = 'the-difference';
export const WINDOW_KEY = 'the-difference-window';
export const PACE_KEY = 'the-difference-pace';
export const NOTICE_KEY = 'the-difference-notice';

// User-facing reading speeds (capped at 1.5x)
export const USER_SPEEDS = [1, 1.5];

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
