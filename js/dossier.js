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
  editionProgress,
  saveState,
  state,
  ui,
  version,
} from './state.js';
import { flashLight } from './light.js';

let onNotifyWindow = () => {};
let onFireTrigger = () => {};
let onJumpToEvidence = () => {};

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
  const p = editionProgress();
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
  if (!instant) window.Sound.evidence();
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
  const p = editionProgress();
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
  const p = editionProgress();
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

// The same verification rules select translated variants in every edition.
export function resolveDossierRecord(definition, verified) {
  function choose(value) {
    if (!value || !Object.hasOwn(value, 'default')) return value;
    if (verified.esposa && 'spouseVerified' in value) return value.spouseVerified;
    if (verified.ciudad && 'cityVerified' in value) return value.cityVerified;
    if ((verified.ciudad || verified.esposa) && 'identified' in value) return value.identified;
    return value.default;
  }

  const record = choose(definition.record);
  return {
    title: record.title,
    fields: record.fields.map(([label, value]) => [label, choose(value)]),
    note: choose(record.note),
  };
}

function renderDossierDetail() {
  const key = state.activeDossierKey;
  const p = editionProgress();
  const entry = p.evidence[key];
  if (!entry) return;

  const def = state.story.evidence[key] || {};
  const check = state.verified[key] || { status: ui().unverified, tone: 'pending' };
  const recordDef = version().dossier[key];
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
    const data = resolveDossierRecord(recordDef, state.verified);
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
  } else if (isVerified) {
    card.append(
      createSpan('dossier-file-code', `${def.label || key} · ${check.status}`),
      createSpan('dossier-file-title', entry.value),
    );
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
