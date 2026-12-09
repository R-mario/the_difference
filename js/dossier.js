// ---------------------------------------------------------------------------
// Evidence recording, navigable dossier, and fictional registry files
// ---------------------------------------------------------------------------

import {
  createSpan,
  createTime,
  dom,
  parseText,
} from './dom.js';
import {
  isAgent,
  langProgress,
  saveState,
  state,
  ui,
} from './state.js';
import { flashLight } from './light.js';

let onNotifyWindow = () => {};
let onFireTrigger = () => {};
let onJumpToEvidence = () => {};

// Fictional police / civil-registry files unlocked once Rea verifies each item.
// Designed to stay 100% consistent with investigacion_es.json while deepening the
// investigation atmosphere (and planting subtle inconsistencies).
const DOSSIER_RECORDS = {
  nombre: {
    code: 'GRO-UK · ID-44109',
    source: 'Registro Civil Reino Unido (GRO)',
    build(evidence, verified) {
      const hasCity = Boolean(verified.ciudad);
      const hasWife = Boolean(verified.esposa);
      if (hasCity || hasWife) {
        return {
          title: 'Andrew Thomas Layton',
          fields: [
            ['Nacimiento', '14/03/1989 · Basingstoke, Hampshire'],
            ['Nacionalidad', 'Británica (UK)'],
            ['Último domicilio', '14B Alexandra Rd, Farnborough GU14 6BU'],
            ['Estado civil', hasWife ? 'Casado (Rebecca Claire Layton)' : 'Consta vínculo en revisión'],
            ['Denuncias', 'Ninguna denuncia de desaparición activa'],
            ['Actividad registral', 'Última actualización hace 24 meses'],
          ],
          note: 'Cruce positivo con padrón de Farnborough. Sin antecedentes penales ni alertas fronterizas en los últimos 2 años.',
        };
      }
      return {
        title: 'Búsqueda: Andrew Layton',
        fields: [
          ['Coincidencias', '120 registros activos en Reino Unido'],
          ['Rango de edad', '24–68 años (sin filtrar)'],
          ['Estado', 'Se requieren datos de domicilio o núcleo familiar'],
        ],
        note: 'Volumen demasiado amplio para acotar identidad. Pendiente de cruce por localidad o teléfono.',
      };
    },
  },
  apellido: {
    code: 'GRO-UK · IDX-LAY',
    source: 'Índice Nominal Reino Unido',
    build(evidence, verified) {
      const narrowed = Boolean(verified.ciudad);
      return {
        title: 'Índice nominal · Layton',
        fields: [
          ['Coincidencias «Andrew Layton»', '120 registros en UK'],
          ['En condado de Hampshire', narrowed ? '2 coincidencias (Farnborough)' : 'Pendiente de acotación'],
          ['Alertas PNC', '0 coincidencias por secuestro o desaparición'],
        ],
        note: narrowed
          ? 'Tras filtrar por Farnborough quedan dos perfiles; solo uno coincide con la franja de edad y composición familiar.'
          : 'Sin otros identificadores no es posible aislar un único ciudadano.',
      };
    },
  },
  ciudad: {
    code: 'RUSHMOOR · PAD-14B',
    source: 'Padrón Municipal Rushmoor · Hampshire',
    build(evidence, verified) {
      const hasWife = Boolean(verified.esposa);
      return {
        title: 'Farnborough · Hampshire (GU14)',
        fields: [
          ['Registros «Layton»', '2 domicilios en el municipio'],
          ['Domicilio coincidente', '14B Alexandra Rd, Farnborough GU14 6BU'],
          ['Titulares previos', hasWife ? 'Andrew T. Layton · Rebecca C. Layton' : 'Andrew T. Layton (y cotitular)'],
          ['Vigencia en padrón', 'Baja administrativa hace 2 años'],
          ['Situación actual', 'Vivienda con nuevos arrendatarios'],
        ],
        note: 'El sujeto declara haberse acostado anoche en su casa de Farnborough, pero no consta empadronado allí desde hace dos años.',
      };
    },
  },
  telefono: {
    code: 'OFCOM · CDR-0207946',
    source: 'Consulta Operadora / Ofcom UK',
    build() {
      return {
        title: '020 7946 0781',
        fields: [
          ['Prefijo', '+44 20 7946 (Londres · bloque no comercial)'],
          ['Estado de línea', 'SIN SERVICIO · SIN BUZÓN'],
          ['Titularidad', 'No asignada a abonado activo'],
          ['Registros CDR (36 m)', '0 llamadas entrantes / 0 salientes'],
          ['Última celda / IMEI', 'Sin datos en red'],
        ],
        note: 'La operadora confirma ausencia total de señal e historial. El bloque 020 7946 no figura asignado a líneas residenciales activas.',
      };
    },
  },
  esposa: {
    code: 'GRO-UK · MAR-19204',
    source: 'Registro Civil · Vínculos Familiares',
    build() {
      return {
        title: 'Rebecca Claire Layton',
        fields: [
          ['Nacimiento', '22/08/1990 · Guildford, Surrey'],
          ['Vínculo', 'Cónyuge de Andrew Thomas Layton'],
          ['Domicilio anterior', '14B Alexandra Rd, Farnborough GU14 6BU'],
          ['Último movimiento', 'Baja del domicilio compartido hace 2 años'],
          ['Contacto', 'Sin teléfono vinculado al registro municipal'],
        ],
        note: 'Coincide el vínculo matrimonial y el domicilio previo en Farnborough. No consta denuncia por desaparición de su cónyuge.',
      };
    },
  },
  hermano: {
    code: 'GRO-UK · DEF-01088',
    source: 'Registro de Defunciones UK',
    build() {
      return {
        title: 'Defunción de menor · Apellido Layton',
        fields: [
          ['Condado', 'Hampshire'],
          ['Parentesco', 'Hermano de Andrew Thomas Layton'],
          ['Franja temporal', 'Coincidente (~12 años de edad del sujeto)'],
          ['Verificación', 'Coincidencia confirmada al 99%'],
          ['Denuncias recientes', 'Ninguna en el núcleo familiar'],
        ],
        note: 'El dato privado coincide con el archivo histórico. Sigue sin explicarse la ausencia de denuncias de desaparición.',
      };
    },
  },
  padres: {
    code: 'GRO-UK · DEF-21044',
    source: 'Registro de Defunciones UK',
    build() {
      return {
        title: 'Erik y Jolene Layton',
        fields: [
          ['Filiación', 'Progenitores de Andrew Thomas Layton'],
          ['Estado registral', 'Ambos fallecidos hace 5 años'],
          ['Última residencia', 'Hampshire, Reino Unido'],
          ['Familiares directos', 'Sin otros contactos activos en el expediente'],
        ],
        note: 'Confirmada la existencia y el fallecimiento de ambos progenitores hace cinco años.',
      };
    },
  },
};

export function initDossier({ notifyWindow, fireTrigger, jumpToEvidence }) {
  onNotifyWindow = notifyWindow;
  onFireTrigger = fireTrigger;
  onJumpToEvidence = jumpToEvidence;

  dom.dossierList.addEventListener('click', event => {
    const btn = event.target.closest('.dossier-open');
    if (!btn) return;
    openDossierRecord(btn.dataset.evidence);
  });

  dom.dossierDetail.addEventListener('click', event => {
    if (event.target.closest('.dossier-back')) {
      closeDossierRecord(true);
      return;
    }
    const jumpBtn = event.target.closest('.dossier-jump');
    if (jumpBtn) {
      onJumpToEvidence(jumpBtn.dataset.evidence);
    }
  });
}

// A chat message has just been shown: record its evidence and fire its cue
export function onMessageShown(message, time, bubble, instant, chatIndex = state.run && state.run.chatIndex) {
  if (!isAgent()) return;
  parseText(message.message).forEach(part => {
    if (part.key) recordEvidence(part.key, part.text, time, bubble, instant, chatIndex);
  });
  if (message.cue) onFireTrigger(`cue:${message.cue}`, time, instant);
  if (message.light && !instant) flashLight(message.light);
}

// The first mention of each key goes to the dossier; later ones are only highlighted
export function recordEvidence(key, value, time, bubble, instant, chatIndex = state.run && state.run.chatIndex) {
  const p = langProgress();
  if (p.evidence[key]) return;
  const chat = Number.isInteger(chatIndex) && state.story.chats[chatIndex];
  p.evidence[key] = {
    value,
    chat: chat ? chat.user : null,
    chatIndex: Number.isInteger(chatIndex) ? chatIndex : null,
    time,
  };
  saveState();
  renderDossier(key);
  onNotifyWindow('dossier');
  if (!instant && bubble) stampEvidence(bubble, key);
  onFireTrigger(`evidence:${key}`, time, instant);
}

// A brief selection highlight, as if the agent copied the fragment
export function stampEvidence(bubble, key) {
  if (!bubble) return;
  bubble.querySelectorAll(`.evidence[data-evidence="${key}"]`).forEach(mark => {
    mark.classList.add('flash');
    mark.addEventListener('animationend', () => mark.classList.remove('flash'), { once: true });
  });
}

export function openDossierRecord(key) {
  const p = langProgress();
  if (!p.evidence[key]) return;
  state.activeDossierKey = key;
  renderDossierDetail();
  dom.dossierList.hidden = true;
  dom.dossierDetail.hidden = false;
  const back = dom.dossierDetail.querySelector('.dossier-back');
  if (back) back.focus({ preventScroll: true });
}

export function closeDossierRecord(restoreFocus = false) {
  const prevKey = state.activeDossierKey;
  state.activeDossierKey = null;
  dom.dossierDetail.hidden = true;
  dom.dossierList.hidden = false;
  if (restoreFocus && prevKey) {
    const btn = dom.dossierList.querySelector(`.dossier-open[data-evidence="${prevKey}"]`);
    if (btn) btn.focus({ preventScroll: true });
  }
}

export function renderDossier(freshKey) {
  const p = langProgress();
  const keys = Object.keys(p.evidence);
  if (!keys.length) {
    const empty = document.createElement('li');
    empty.className = 'dossier-empty';
    empty.textContent = ui().dossierEmpty;
    dom.dossierList.replaceChildren(empty);
    closeDossierRecord(false);
    return;
  }
  dom.dossierList.replaceChildren(...keys.map(key => {
    const entry = p.evidence[key];
    const def = state.story.evidence[key] || {};
    const check = state.verified[key] || { status: ui().unverified, tone: 'pending' };

    const item = document.createElement('li');
    item.className = 'dossier-entry';
    item.dataset.evidence = key;
    if (key === freshKey) item.classList.add('fresh');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dossier-open';
    btn.dataset.evidence = key;
    btn.setAttribute('aria-label', `${def.label || key}: ${entry.value} — ${ui().dossierOpen}`);

    const head = document.createElement('div');
    head.className = 'dossier-head';
    head.append(createSpan('dossier-label', def.label || key),
                createSpan(`dossier-status ${check.tone || 'pending'}`, check.status));

    const meta = document.createElement('div');
    meta.className = 'dossier-meta';
    meta.append(`${entry.chat || '?'} · `, createTime('', entry.time), createSpan('dossier-chev', '›'));

    btn.append(head, createSpan('dossier-value', entry.value), meta);
    item.appendChild(btn);
    return item;
  }));

  if (state.activeDossierKey) {
    if (p.evidence[state.activeDossierKey]) renderDossierDetail();
    else closeDossierRecord(false);
  }
}

function renderDossierDetail() {
  const key = state.activeDossierKey;
  const p = langProgress();
  const entry = p.evidence[key];
  if (!entry) return;

  const def = state.story.evidence[key] || {};
  const check = state.verified[key] || { status: ui().unverified, tone: 'pending' };
  const recordDef = DOSSIER_RECORDS[key];
  const isVerified = Boolean(state.verified[key]);

  const frag = document.createDocumentFragment();

  const bar = document.createElement('div');
  bar.className = 'dossier-detail-bar';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'dossier-back';
  back.textContent = `← ${ui().dossierBack}`;
  bar.append(back, createSpan(`dossier-status ${check.tone || 'pending'}`, check.status));
  frag.appendChild(bar);

  const card = document.createElement('div');
  card.className = 'dossier-file-card';

  if (recordDef && isVerified) {
    const data = recordDef.build(p.evidence, state.verified);
    card.append(
      createSpan('dossier-file-code', `${recordDef.code} · ${recordDef.source}`),
      createSpan('dossier-file-title', data.title),
    );
    const dl = document.createElement('dl');
    dl.className = 'dossier-fields';
    data.fields.forEach(([k, v]) => {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      dl.append(dt, dd);
    });
    card.appendChild(dl);
    if (data.note) {
      const note = document.createElement('p');
      note.className = 'dossier-file-note';
      note.textContent = data.note;
      card.appendChild(note);
    }
  } else {
    card.append(
      createSpan('dossier-file-code', `${def.label || key} · ${ui().dossierPendingTitle}`),
      createSpan('dossier-file-title', entry.value),
    );
    const note = document.createElement('p');
    note.className = 'dossier-file-note';
    note.textContent = ui().dossierPendingNote;
    card.appendChild(note);
  }

  const foot = document.createElement('div');
  foot.className = 'dossier-file-foot';
  const origin = document.createElement('span');
  origin.className = 'dossier-meta';
  origin.append(`${entry.chat || '?'} · `, createTime('', entry.time));
  foot.appendChild(origin);

  const inFinale = document.body.classList.contains('finale');
  if (!inFinale && entry.chat) {
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'dossier-jump';
    jump.dataset.evidence = key;
    jump.textContent = ui().dossierGoToChat;
    foot.appendChild(jump);
  }

  card.appendChild(foot);
  frag.appendChild(card);
  dom.dossierDetail.replaceChildren(frag);
}
