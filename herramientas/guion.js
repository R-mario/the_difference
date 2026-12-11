#!/usr/bin/env node
// Convierte el guion de la versión de investigación entre texto y JSON.
//
//   node herramientas/guion.js a-json   guion/investigacion_es.txt → investigacion_es.json
//   node herramientas/guion.js a-guion  investigacion_es.json → guion/investigacion_es.txt
//
// Opciones: --lang IDIOMA, --entrada RUTA, --salida RUTA. El formato está descrito en
// guion/FORMATO.md. Las notas (líneas que empiezan por «>») solo viven en el
// texto: al pasar de JSON a guion se pierden, así que el guion es la fuente.

'use strict';
const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('node:util');

const RAIZ = path.join(__dirname, '..');
const DIRECTORIO_GUION = path.join(RAIZ, 'guion');
const DIRECTORIO_AGENTES = path.join(DIRECTORIO_GUION, 'agentes');

// --- Vocabulario -----------------------------------------------------------

const SENDERS = { agent: 'agente', partner: 'compañera' };
const SENDERS_INV = invert(SENDERS);

const TONOS = { pending: 'pendiente', ok: 'bien', warn: 'aviso', bad: 'mal' };
const TONOS_INV = invert(TONOS);

const CASO = [ // [clave en el guion, ruta en el JSON, tipo]
  ['expediente', 'file'],
  ['agente', 'agent'],
  ['código agente', 'agentId'],
  ['nombre en el chat', 'chatName'],
  ['compañera', 'partner'],
  ['código compañera', 'partnerId'],
  ['empieza bloqueado', 'startLocked', 'bool'],
  ['hora de inicio', 'introStart'],
  ['terminal usuario', 'terminal.user'],
  ['terminal máquina', 'terminal.host'],
  ['terminal carpeta', 'terminal.home'],
  ['final', 'ending', 'list'],
  ['cierre', 'closing', 'list'],
];

const ESCENAS = { shutdown: 'apagar', terminal: 'terminal', relay: 'canal', cli: 'cli', restart: 'reinicio' };
const ESCENAS_INV = invert(ESCENAS);
const ESCENAS_OK = [...Object.keys(ESCENAS), 'retract', 'chat', 'map'];

// Fases del mapa que i enseña en la CLI (mapa.js), en orden
const FASES_MAPA = { territory: 'territorio', compression: 'compresión', word: 'palabra', number: 'número',
  detach: 'espacio', loop: 'bucle', alien: 'alien', cell: 'morant', mind: 'mente',
  dimension: 'dimensión', memories: 'recuerdos', scream: 'grito', off: 'fin' };
const sinTildes = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FASES_MAPA_INV = Object.fromEntries(Object.entries(FASES_MAPA).map(([a, b]) => [sinTildes(b), a]));
Object.keys(FASES_MAPA).filter(f => f !== 'off').forEach((f, i) => { FASES_MAPA_INV[String(i + 1)] = f; });
FASES_MAPA_INV.celda = 'cell';

function invert(o) { return Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a])); }
const senderOut = s => SENDERS[s] || s;
// Sin distinguir mayúsculas en palabras reservadas; conserva mayúsculas en nombres de usuario
const senderIn = s => {
  const l = s.toLowerCase();
  return SENDERS_INV[l] || (/^(admin|z|i)$/.test(l) ? l : s);
};

// --- Utilidades ------------------------------------------------------------

function segundos(ms) {
  return `${+(ms / 1000).toFixed(3)}s`;
}
const LUCES = { verde: 'green', amarillo: 'yellow', rojo: 'red' };
const LUCES_INV = Object.fromEntries(Object.entries(LUCES).map(([k, v]) => [v, k]));

function aMs(txt) {
  const m = /^(\d+(?:[.,]\d+)?)\s*(ms|s)?$/.exec(txt.trim());
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.'));
  if (m[2] === 'ms') return Math.round(n);
  if (m[2] === 's') return Math.round(n * 1000);
  return n >= 100 ? Math.round(n) : Math.round(n * 1000); // sin unidad: s salvo números grandes
}
// «2s 3s; 1s 4s x2» → [[2000, 3000], [1000, 4000], [1000, 4000]]: ciclos
// [silencio, escribiendo]. Un solo tiempo es escribiendo, sin silencio.
function aCiclos(txt) {
  const ciclos = [];
  for (const grupo of txt.split(/\s*;\s*|,\s+/)) {
    const partes = grupo.trim().split(/\s+/);
    let veces = 1;
    const x = /^[x×](\d+)$/i.exec(partes[partes.length - 1]);
    if (x) { veces = +x[1]; partes.pop(); }
    const ms = partes.map(aMs);
    if (!veces || !ms.length || ms.length > 2 || ms.some(v => v == null)) return null;
    const ciclo = ms.length === 1 ? [0, ms[0]] : ms;
    if (ciclo[1] <= 0) return null;
    for (let i = 0; i < veces; i++) ciclos.push([...ciclo]);
  }
  return ciclos;
}
function deCiclos(ciclos) {
  const grupos = [];
  for (const c of ciclos) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.c[0] === c[0] && ultimo.c[1] === c[1]) ultimo.veces++;
    else grupos.push({ c, veces: 1 });
  }
  return grupos.map(({ c, veces }) =>
    `${c[0] ? segundos(c[0]) + ' ' : ''}${segundos(c[1])}${veces > 1 ? ' x' + veces : ''}`).join('; ');
}
function valorLibre(txt) {
  const t = txt.trim();
  if (t === 'sí' || t === 'si') return true;
  if (t === 'no') return false;
  try { return JSON.parse(t); } catch { return t; }
}
function textoLibre(v) {
  if (v === true) return 'sí';
  if (v === false) return 'no';
  return typeof v === 'string' ? v : JSON.stringify(v);
}
const escapa = t => t.replace(/\n/g, '\\n');
const desescapa = t => t.replace(/\\n/g, '\n');
const comillas = t => t.replace(/[“”«»]/g, '"');

// =========================================================================
// JSON → guion
// =========================================================================

function aGuion(d, { idioma = 'es' } = {}) {
  const out = [];
  const L = s => out.push(s);
  const chats = d.chats || [];
  const nombreChat = i => (chats[i] && chats[i].user && chats.filter(c => c.user === chats[i].user).length === 1)
    ? chats[i].user : `#${i}`;
  const ref = i => (Number.isInteger(i) ? nombreChat(i) : String(i));

  const unDisparador = t => {
    if (t.startsWith('!')) return `sin ${unDisparador(t.slice(1))}`;
    let m;
    if (t === 'start') return 'al empezar';
    if ((m = /^chat:(\d+):(start|end)$/.exec(t))) return `${m[2] === 'start' ? 'inicio' : 'fin'} chat ${nombreChat(+m[1])}`;
    if ((m = /^evidence:(.+)$/.exec(t))) return `evidencia ${m[1]}`;
    if ((m = /^cue:(.+)$/.exec(t))) return `señal ${m[1]}`;
    if ((m = /^archive:(\d+)$/.exec(t))) return `archivos abiertos ${m[1]}`;
    if ((m = /^archive:(.+)$/.exec(t))) return `archivo ${m[1]}`;
    if ((m = /^action:(.+)$/.exec(t))) return `acción ${m[1]}`;
    return t;
  };
  const disparador = on => {
    if (on && typeof on === 'object' && !Array.isArray(on) && Array.isArray(on.any)) {
      return on.any.map(rama => [].concat(rama).map(unDisparador).join(' + ')).join(' o ');
    }
    return [].concat(on).map(unDisparador).join(' + ');
  };

  const opciones = (m, usadas) => {
    const o = [];
    const resto = { ...m };
    for (const k of usadas) delete resto[k];
    if ('cue' in resto) { o.push(`señal ${resto.cue}`); delete resto.cue; }
    if (resto.light && typeof resto.light === 'object') {
      const l = resto.light;
      o.push(`luz ${LUCES_INV[l.color] || 'verde'}${Number.isFinite(l.ms) ? ' ' + segundos(l.ms) : ''}`);
      delete resto.light;
    }
    if (resto.erase === true) { o.push('borrar'); delete resto.erase; }
    if (Number.isFinite(resto.vanishAfter)) { o.push(`borrar_otros ${segundos(resto.vanishAfter)}`); delete resto.vanishAfter; }
    if (resto.overlap === true) { o.push('a la vez'); delete resto.overlap; }
    if (Array.isArray(resto.typing)) { o.push(`escribiendo ${deCiclos(resto.typing)}`); delete resto.typing; }
    if (typeof resto.interrupts === 'string') { o.push(`mientras ${senderOut(resto.interrupts)} está escribiendo`); delete resto.interrupts; }
    if (Number.isInteger(resto.unlock)) { o.push(`desbloquea ${ref(resto.unlock)}`); delete resto.unlock; }
    if (resto.action === 'open' && Number.isInteger(resto.chat)) { o.push(`abre ${ref(resto.chat)}`); delete resto.action; delete resto.chat; }
    if (resto.action === 'intervene') { o.push('intervenir'); delete resto.action; }
    if (resto.verify && typeof resto.verify === 'object') {
      const v = resto.verify;
      o.push(`verifica ${v.key} "${v.status || ''}"${v.tone ? ' ' + (TONOS[v.tone] || v.tone) : ''}`);
      delete resto.verify;
    }
    if (resto.pager === true) { o.push('pager'); delete resto.pager; }
    if (Number.isFinite(resto.read)) { o.push(`lectura ${segundos(resto.read)}`); delete resto.read; }
    if (Number.isFinite(resto.delay)) { o.push(`espera ${segundos(resto.delay)}`); delete resto.delay; }
    for (const [k, v] of Object.entries(resto)) o.push(`${k}: ${JSON.stringify(v)}`);
    return o.length ? '  ' + o.map(x => `[${x}]`).join(' ') : '';
  };

  const conDolar = m => typeof m.keep === 'string'
    ? `${m.keep}$${String(m.message ?? '').slice(m.keep.length)}` : String(m.message ?? '');
  const linea = m => `${senderOut(m.sender)}: ${escapa(conDolar(m).trim())}${opciones(m, ['sender', 'message', 'keep'])}`;

  const bloque = t => {
    L('');
    L(`=== CANAL · ${disparador(t.on)} ===`);
    t.messages.forEach(m => L(linea(m)));
    const extra = Object.keys(t).filter(k => k !== 'on' && k !== 'messages');
    if (extra.length) throw new Error(`Bloque del canal con campos desconocidos: ${extra.join(', ')}`);
    L('=== fin canal ===');
    L('');
  };

  L(`> Guion de «La diferencia · investigación». Se convierte a investigacion_${idioma}.json`);
  L(`> con: node herramientas/guion.js a-json${idioma === 'es' ? '' : ' --lang ' + idioma}  (formato en guion/FORMATO.md).`);
  L('> Las líneas que empiezan por «>» son notas: no aparecen en el juego.');
  if (d._borrador) L(`> ${d._borrador}`);
  L('');

  L('# CASO');
  const caso = { ...(d.case || {}) };
  const terminal = { ...(caso.terminal || {}) };
  for (const [nombre, ruta, tipo] of CASO) {
    const [a, b] = ruta.split('.');
    const v = b ? terminal[b] : caso[a];
    if (v === undefined) continue;
    if (b) delete terminal[b]; else delete caso[a];
    if (tipo === 'list') v.forEach(x => L(`${nombre}: ${x}`));
    else L(`${nombre}: ${textoLibre(v)}`);
  }
  if (Object.keys(terminal).length) caso.terminal = terminal; else delete caso.terminal;
  for (const [k, v] of Object.entries(caso)) L(`${k}: ${textoLibre(v)}`);
  L('');

  L('# EVIDENCIAS');
  for (const [k, v] of Object.entries(d.evidence || {})) {
    const { label, ...resto } = v;
    L(`${k}: ${label ?? ''}${Object.entries(resto).map(([a, b]) => `  [${a}: ${JSON.stringify(b)}]`).join('')}`);
  }
  L('');

  L('# ARCHIVADOS');
  for (const a of d.archived || []) {
    const { user, date, messages, ...resto } = a;
    const o = [];
    if (resto.corrupt === true) { o.push('corrupto'); delete resto.corrupt; }
    if (resto.start) { o.push(`inicio ${resto.start}`); delete resto.start; }
    if (resto.note) { o.push(`nota "${resto.note}"`); delete resto.note; }
    for (const [k, v] of Object.entries(resto)) o.push(`${k}: ${JSON.stringify(v)}`);
    L(`## ${user}${date ? ' · ' + date : ''}${o.length ? '  ' + o.map(x => `[${x}]`).join(' ') : ''}`);
    (messages || []).forEach(m => L(linea(m)));
  }
  L('');

  L('# CANAL');
  L('> Bloques del canal en el orden del JSON.');
  (d.team || []).forEach(bloque);
  L('');

  chats.forEach((c, i) => {
    const extra = Object.keys(c).filter(k => !['user', 'messages', 'finale', 'vanishes', 'autoNext'].includes(k));
    if (extra.length) throw new Error(`Chat ${i} con campos desconocidos: ${extra.join(', ')}`);
    const ops = [c.vanishes ? '[desaparece]' : '', Number.isFinite(c.autoNext) ? `[sigue ${segundos(c.autoNext)}]` : '']
      .filter(Boolean).join(' ');
    L(`# CHAT ${c.user == null ? '(sin usuario)' : c.user}${ops ? '  ' + ops : ''}`);
    c.messages.forEach(m => L(linea(m)));
    if (c.finale) {
      L('');
      L('## FINAL');
      let enCanal = false;
      for (const p of c.finale) {
        const canal = p.in === 'relay';
        if (canal !== enCanal) { L(canal ? '=== CANAL ===' : '=== fin canal ==='); enCanal = canal; }
        if (canal) { const { in: _, ...m } = p; L(linea(m)); continue; }
        if (p.do) L(escena(p, opciones));
        else L(linea(p));
      }
      if (enCanal) L('=== fin canal ===');
    }
    L('');
  });

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

function escena(p, opciones) {
  if (p.do === 'cmd') {
    const lineas = [`$ ${p.message || ''}${opciones(p, ['do', 'message', 'output'])}`];
    (p.output || []).forEach(o => lineas.push(o === '' ? '|' : `| ${o}`));
    if (Array.isArray(p.output) && !p.output.length) lineas.push('|-');
    return lineas.join('\n');
  }
  if (p.do === 'retract') return `ESCENA: retirar${p.sender ? ' ' + senderOut(p.sender) : ''}${opciones(p, ['do', 'sender'])}`;
  if (p.do === 'chat') return `ESCENA: sala nueva${p.message ? ': ' + p.message : ''}${opciones(p, ['do', 'message'])}`;
  if (p.do === 'map') return `ESCENA: mapa ${FASES_MAPA[p.phase] || p.phase}${p.words ? ': ' + p.words.join(', ') : ''}${opciones(p, ['do', 'phase', 'words'])}`;
  return `ESCENA: ${ESCENAS[p.do] || p.do}${opciones(p, ['do'])}`;
}

// =========================================================================
// Guion → JSON
// =========================================================================

function aJson(texto, { idioma = 'es', directorioAgentes = DIRECTORIO_AGENTES } = {}) {
  const lineas = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ').split('\n');
  const d = { case: {}, evidence: {}, chats: [], team: [], archived: [] };
  const errores = [];
  const avisos = [];
  const pendientes = []; // referencias a chats por nombre, se resuelven al final

  let seccion = null;   // CASO | EVIDENCIAS | ARCHIVADOS | CANAL | CHAT
  let chat = null, archivo = null, enFinal = false;
  let bloque = null;    // { team } | { relay: true }
  let ultimoCmd = null;

  const err = (n, msg) => errores.push(`línea ${n + 1}: ${msg}`);

  const leeOpciones = (texto, n) => {
    const o = [];
    let t = texto;
    let m;
    while ((m = /\s*\[([^\[\]]*)\]\s*$/.exec(t))) {
      o.unshift(m[1].trim());
      t = t.slice(0, m.index);
    }
    return { texto: t.replace(/\s+$/, ''), opciones: o };
  };

  const aplicaOpciones = (obj, opciones, n) => {
    for (const op of opciones) {
      let m;
      if ((m = /^espera\s+(?:de\s+)?(.+)$/i.exec(op))) {
        const ms = aMs(m[1]);
        if (ms == null) err(n, `espera no válida: [${op}]`); else obj.delay = ms;
      } else if ((m = /^lectura\s+(.+)$/i.exec(op))) {
        const ms = aMs(m[1]);
        if (ms == null) err(n, `lectura no válida: [${op}]`); else obj.read = ms;
      } else if ((m = /^señal\s+(\S+)$/i.exec(op))) obj.cue = m[1];
      else if ((m = /^luz(?:\s+(?:a\s+)?(verde|amarillo|rojo))?(?:\s+(\S+))?$/i.exec(op))) {
        const ms = m[2] === undefined ? null : aMs(m[2]);
        if (m[2] !== undefined && ms == null) err(n, `duración de la luz no válida: [${op}]`);
        else obj.light = { color: LUCES[(m[1] || 'verde').toLowerCase()], ...(ms == null ? {} : { ms }) };
      }
      else if (/^borrar$/i.test(op)) obj.erase = true;
      else if ((m = /^borrar_otros\s+(.+)$/i.exec(op))) {
        const ms = aMs(m[1]);
        if (ms == null || ms <= 0) err(n, `tiempo no válido: [${op}]`); else obj.vanishAfter = ms;
      }
      else if (/^a la vez$/i.test(op)) obj.overlap = true;
      else if ((m = /^mientras\s+(\S+)\s+(?:está|esta)\s+escribiendo$/i.exec(op))) obj.interrupts = senderIn(m[1]);
      else if ((m = /^escribiendo\s+(.+)$/i.exec(op))) {
        const ciclos = aCiclos(m[1]);
        if (!ciclos) err(n, `escribiendo no válido: [${op}] (usa [escribiendo 2s 3s], [escribiendo 2s 3s x2] o [escribiendo 2s 3s; 1s 4s])`);
        else obj.typing = ciclos;
      }
      else if (/^pager$/i.test(op)) obj.pager = true;
      else if (/^intervenir$/i.test(op)) obj.action = 'intervene';
      else if ((m = /^desbloquea\s+(.+)$/i.exec(op))) pendientes.push({ obj, campo: 'unlock', nombre: m[1].trim(), n });
      else if ((m = /^abre\s+(.+)$/i.exec(op))) { obj.action = 'open'; pendientes.push({ obj, campo: 'chat', nombre: m[1].trim(), n }); }
      else if ((m = /^verifica\s+(\S+)\s+"([^"]*)"\s*(\S+)?$/i.exec(comillas(op)))) {
        obj.verify = { key: m[1], status: m[2] };
        if (m[3]) {
          if (!(m[3] in TONOS_INV) && !(m[3] in TONOS)) err(n, `tono desconocido «${m[3]}» (usa: ${Object.values(TONOS).join(', ')})`);
          obj.verify.tone = TONOS_INV[m[3]] || m[3];
        }
      } else if ((m = /^([A-Za-z_]\w*):\s*(.*)$/.exec(op))) obj[m[1]] = valorLibre(comillas(m[2]));
      else err(n, `opción desconocida: [${op}]`);
    }
    if (obj.typing) {
      if ('delay' in obj) err(n, '[escribiendo] ya fija la espera: quita [espera]');
      if (obj.sender === 'agent' || obj.sender === 'admin') err(n, `[escribiendo] no vale para ${senderOut(obj.sender)} (no tiene «escribiendo»; usa [espera])`);
    }
    return obj;
  };

  const leeMensaje = (raw, n) => {
    const m = /^([^\s:\[\]]+):\s?(.*)$/.exec(raw);
    if (!m) { err(n, `no entiendo esta línea (¿falta «nombre: »?): ${raw}`); return null; }
    const { texto, opciones } = leeOpciones(m[2], n);
    const obj = aplicaOpciones({ sender: senderIn(m[1]), message: desescapa(texto) }, opciones, n);
    // «hola$ qué tal [borrar]»: borra solo hasta el $ y lo que queda lo sigue la línea siguiente
    const dolar = obj.message.indexOf('$');
    if (obj.erase && (obj.sender === 'agent' || obj.sender === 'admin') && dolar !== -1) {
      obj.keep = obj.message.slice(0, dolar);
      obj.message = obj.keep + obj.message.slice(dolar + 1);
    }
    return obj;
  };

  const leeAtomoDisparador = (p, n) => {
    p = p.trim();
    let m;
    if ((m = /^sin\s+(.+)$/i.exec(p))) {
      const inner = leeAtomoDisparador(m[1], n);
      if (typeof inner === 'string') return `!${inner}`;
      if (inner && typeof inner === 'object') {
        const last = pendientes[pendientes.length - 1];
        if (last && last.obj === inner) {
          const prev = last.molde;
          last.molde = i => `!${prev(i)}`;
        }
        return inner;
      }
    }
    if (/^al empezar$/i.test(p)) return 'start';
    if ((m = /^(inicio|fin) chat (.+)$/i.exec(p))) {
      const r = { on: null };
      pendientes.push({ obj: r, campo: 'on', nombre: m[2].trim(), n, molde: i => `chat:${i}:${m[1].toLowerCase() === 'inicio' ? 'start' : 'end'}` });
      return r;
    }
    if ((m = /^evidencia (\S+)$/i.exec(p))) return `evidence:${m[1]}`;
    if ((m = /^señal (\S+)$/i.exec(p))) return `cue:${m[1]}`;
    if ((m = /^archivos abiertos (\d+)$/i.exec(p))) return `archive:${m[1]}`;
    // otra forma de decir lo mismo: «entrar a 1 chat de sala archivada»
    if ((m = /^entrar a (\d+) chats? de (?:una )?salas? archivadas?$/i.exec(p))) return `archive:${m[1]}`;
    if ((m = /^archivo (\S+)$/i.exec(p))) return `archive:${m[1]}`;
    if ((m = /^acci[oó]n (\S+)$/i.exec(p))) return `action:${m[1]}`;
    if (/^[\w:]+$/.test(p)) return p;
    err(n, `disparador desconocido: «${p}»`);
    return p;
  };

  const leeDisparador = (txt, n) => {
    const ramas = txt.split(/\s+o\s+/i).map(rama =>
      rama.split(/\s+\+\s+/).map(p => leeAtomoDisparador(p, n))
    );
    return ramas.length > 1 ? { any: ramas } : ramas[0];
  };

  for (let n = 0; n < lineas.length; n++) {
    const raw = lineas[n].replace(/\s+$/, '');
    const t = raw.trim();
    if (!t || t.startsWith('>')) continue;
    let m;

    // Bloques del canal
    if ((m = /^===\s*(.*?)\s*===$/.exec(t))) {
      const dentro = m[1];
      if (/^fin( canal)?$/i.test(dentro)) {
        if (!bloque) err(n, '«fin canal» sin bloque abierto');
        bloque = null;
        continue;
      }
      const c = /^CANAL(?:\s*·\s*(.+))?$/i.exec(dentro);
      if (!c) { err(n, `separador desconocido: ${t}`); continue; }
      if (bloque) err(n, 'bloque del canal sin cerrar antes de abrir otro');
      if (c[1]) {
        const entry = { on: leeDisparador(c[1], n), messages: [] };
        d.team.push(entry);
        bloque = { team: entry };
      } else {
        if (!enFinal) err(n, 'un bloque «=== CANAL ===» sin disparador solo puede ir dentro de ## FINAL');
        bloque = { relay: true };
      }
      ultimoCmd = null;
      continue;
    }

    if (bloque) {
      const msg = leeMensaje(t, n);
      if (!msg) continue;
      if (bloque.team) bloque.team.messages.push(msg);
      else if (chat) chat.finale.push({ in: 'relay', ...msg });
      continue;
    }

    // Secciones
    if ((m = /^#\s+(.+)$/.exec(t)) && !t.startsWith('##')) {
      const titulo = m[1].trim();
      chat = archivo = null; enFinal = false; ultimoCmd = null;
      if ((m = /^CHAT\s*(.*)$/i.exec(titulo))) {
        seccion = 'CHAT';
        const { texto: u, opciones } = leeOpciones(m[1].trim(), n);
        chat = { user: !u || /^\(sin usuario\)$/i.test(u) ? null : u, messages: [] };
        for (const op of opciones) {
          let s;
          if (/^desaparece$/i.test(op)) chat.vanishes = true;
          else if ((s = /^sigue\s+(.+)$/i.exec(op)) && aMs(s[1]) !== null) chat.autoNext = aMs(s[1]);
          else err(n, `opción desconocida en el chat: [${op}]`);
        }
        d.chats.push(chat);
      } else if (/^(CASO|EVIDENCIAS|ARCHIVADOS|CANAL)$/i.test(titulo)) seccion = titulo.toUpperCase();
      else err(n, `sección desconocida: ${titulo}`);
      continue;
    }
    if ((m = /^##\s+(.+)$/.exec(t))) {
      const titulo = m[1].trim();
      ultimoCmd = null;
      if (seccion === 'CHAT' && /^FINAL$/i.test(titulo)) { enFinal = true; chat.finale = []; continue; }
      if (seccion === 'ARCHIVADOS') {
        const { texto, opciones } = leeOpciones(titulo, n);
        const [user, date] = texto.split(/\s+·\s+/);
        archivo = { user: user.trim() };
        if (date) archivo.date = date.trim();
        for (const op of opciones) {
          let x;
          if (/^corrupto$/i.test(op)) archivo.corrupt = true;
          else if ((x = /^inicio\s+(\S+)$/i.exec(op))) archivo.start = x[1];
          else if ((x = /^nota\s+"(.*)"$/i.exec(comillas(op)))) archivo.note = x[1];
          else aplicaOpciones(archivo, [op], n);
        }
        d.archived.push(archivo);
        continue;
      }
      err(n, `subsección inesperada: ${t}`);
      continue;
    }

    switch (seccion) {
      case 'CASO': {
        const x = /^([^:]+):\s?(.*)$/.exec(t);
        if (!x) { err(n, `esperaba «clave: valor»: ${t}`); break; }
        const clave = x[1].trim(), valor = x[2].trim();
        const def = CASO.find(c => c[0] === clave.toLowerCase());
        if (!def) { d.case[clave] = valorLibre(valor); break; }
        const [, ruta, tipo] = def;
        const [a, b] = ruta.split('.');
        const v = tipo === 'bool' ? valorLibre(valor) : valor;
        if (b) (d.case[a] = d.case[a] || {})[b] = v;
        else if (tipo === 'list') (d.case[a] = d.case[a] || []).push(v);
        else d.case[a] = v;
        break;
      }
      case 'EVIDENCIAS': {
        const x = /^(\S+):\s?(.*)$/.exec(t);
        if (!x) { err(n, `esperaba «clave: Etiqueta»: ${t}`); break; }
        const { texto, opciones } = leeOpciones(x[2], n);
        d.evidence[x[1]] = aplicaOpciones({ label: texto }, opciones, n);
        break;
      }
      case 'ARCHIVADOS': {
        if (!archivo) { err(n, `mensaje fuera de un archivado (falta «## usuario · fecha»): ${t}`); break; }
        const msg = leeMensaje(t, n);
        if (msg) (archivo.messages = archivo.messages || []).push(msg);
        break;
      }
      case 'CHAT': {
        if (enFinal && (m = /^ESCENA:\s*(.+)$/i.exec(t))) {
          const { texto, opciones } = leeOpciones(m[1], n);
          let paso, x;
          if ((x = /^retirar(?:\s+(\S+))?$/i.exec(texto))) { paso = { do: 'retract' }; if (x[1]) paso.sender = senderIn(x[1]); }
          else if ((x = /^sala nueva(?::\s*(.*))?$/i.exec(texto))) { paso = { do: 'chat' }; if (x[1]) paso.message = x[1]; }
          else if ((x = /^mapa\s+([^:]+?)\s*(?::\s*(.*))?$/i.exec(texto))) {
            const fase = FASES_MAPA_INV[sinTildes(x[1])];
            if (!fase) { err(n, `fase del mapa desconocida «${x[1]}» (valen: ${Object.values(FASES_MAPA).join(', ')})`); break; }
            paso = { do: 'map', phase: fase };
            if (x[2]) paso.words = x[2].split(',').map(p => p.trim()).filter(Boolean);
          }
          else paso = { do: ESCENAS_INV[texto.toLowerCase()] || texto };
          if (!ESCENAS_OK.includes(paso.do))
            avisos.push(`línea ${n + 1}: escena desconocida «${texto}»`);
          chat.finale.push(aplicaOpciones(paso, opciones, n));
          ultimoCmd = null;
          break;
        }
        if (enFinal && t.startsWith('$')) {
          const { texto, opciones } = leeOpciones(t.slice(1).trim(), n);
          ultimoCmd = aplicaOpciones({ do: 'cmd', message: texto }, opciones, n);
          chat.finale.push(ultimoCmd);
          break;
        }
        if (enFinal && (m = /^\[cargar\s+(\S+)\s+(agente|compañera)\]$/i.exec(t))) {
          // La salida viene del documento de la misma edición.
          const codigo = String(d.case[m[2].toLowerCase() === 'agente' ? 'agentId' : 'partnerId'] || '').split('-')[0].toLowerCase();
          if (!/^[a-z0-9_]+$/.test(codigo)) { err(n, `código de instancia inválido para ${m[2]}`); break; }
          const sufijo = idioma === 'es' ? '' : `_${idioma}`;
          const ruta = path.join(directorioAgentes, `AGENTS_${codigo}${sufijo}.md`);
          let salida;
          try { salida = fs.readFileSync(ruta, 'utf8'); }
          catch (error) { err(n, `no puedo leer ${path.relative(RAIZ, ruta)} (${error.code})`); break; }
          ultimoCmd = { do: 'cmd', message: `less ${m[1]}`, pager: true,
            output: salida.replace(/\s+$/, '').split(/\r?\n/) };
          chat.finale.push(ultimoCmd);
          ultimoCmd = null;
          break;
        }
        if (enFinal && t.startsWith('|')) {
          if (!ultimoCmd) { err(n, 'línea de salida «|» sin un comando «$» antes'); break; }
          ultimoCmd.output = ultimoCmd.output || [];
          if (t === '|-') break;
          ultimoCmd.output.push(raw.replace(/^\s*\|\s?/, ''));
          break;
        }
        ultimoCmd = null;
        const msg = leeMensaje(t, n);
        if (msg) (enFinal ? chat.finale : chat.messages).push(msg);
        break;
      }
      default:
        err(n, `texto fuera de una sección: ${t}`);
    }
  }
  if (bloque) errores.push('falta un «=== fin canal ===» al final');

  // Referencias a chats por nombre de usuario o por número (#3)
  for (const p of pendientes) {
    let i;
    const num = /^#?(\d+)$/.exec(p.nombre);
    if (num) i = +num[1];
    else {
      const idx = d.chats.map((c, k) => (c.user === p.nombre ? k : -1)).filter(k => k >= 0);
      if (idx.length !== 1) { errores.push(`línea ${p.n + 1}: ${idx.length ? 'hay varios chats' : 'no hay ningún chat'} de «${p.nombre}» (usa #número)`); continue; }
      i = idx[0];
    }
    if (i >= d.chats.length) errores.push(`línea ${p.n + 1}: no existe el chat #${i}`);
    p.obj[p.campo] = p.molde ? p.molde(i) : i;
  }
  const resuelveRama = rama => {
    const lista = rama.map(x => (typeof x === 'object' ? x.on : x));
    return lista.length === 1 ? lista[0] : lista;
  };
  for (const t of d.team) {
    t.on = Array.isArray(t.on) ? resuelveRama(t.on) : { any: t.on.any.map(resuelveRama) };
  }

  // Claves de evidencia sin distinguir tildes ni mayúsculas: {{teléfono|…}} vale por «telefono»
  const llana = k => k.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const porLlana = new Map(Object.keys(d.evidence).map(k => [llana(k), k]));
  const canonica = k => (k in d.evidence ? k : porLlana.get(llana(k)) || k);
  for (const m of [
    ...d.chats.flatMap(c => [...c.messages, ...(c.finale || [])]),
    ...d.team.flatMap(t => t.messages),
    ...d.archived.flatMap(a => a.messages || []),
  ]) {
    if (typeof m.message === 'string')
      m.message = m.message.replace(/\{\{([^|}]+)\|/g, (_, k) => `{{${canonica(k)}|`);
    if (m.verify) m.verify.key = canonica(m.verify.key);
  }
  const canonOn = on => {
    if (on && typeof on === 'object' && !Array.isArray(on) && Array.isArray(on.any)) {
      return { any: on.any.map(canonOn) };
    }
    if (Array.isArray(on)) return on.map(canonOn);
    if (typeof on === 'string' && on.startsWith('!')) return `!${canonOn(on.slice(1))}`;
    return typeof on === 'string' && on.startsWith('evidence:') ? `evidence:${canonica(on.slice(9))}` : on;
  };
  for (const t of d.team) t.on = canonOn(t.on);

  // Comprobaciones de coherencia
  const claves = new Set(Object.keys(d.evidence));
  const cuesUsadas = new Set();
  const todos = [
    ...d.chats.flatMap(c => [...c.messages, ...(c.finale || [])]),
    ...d.team.flatMap(t => t.messages),
    ...d.archived.flatMap(a => a.messages || []),
  ];
  for (const m of todos) {
    for (const x of String(m.message || '').matchAll(/\{\{([^|}]+)\|/g))
      if (!claves.has(x[1])) avisos.push(`evidencia «${x[1]}» usada pero no definida en # EVIDENCIAS`);
    if (m.verify && !claves.has(m.verify.key)) avisos.push(`verifica «${m.verify.key}», que no está en # EVIDENCIAS`);
    if (m.cue) cuesUsadas.add(m.cue);
  }
  const listaOn = on => {
    if (on && typeof on === 'object' && !Array.isArray(on) && Array.isArray(on.any)) {
      return on.any.flatMap(listaOn);
    }
    return [].concat(on);
  };
  for (const t of d.team) for (const rawOn of listaOn(t.on)) {
    if (typeof rawOn !== 'string') continue;
    const on = rawOn.startsWith('!') ? rawOn.slice(1) : rawOn;
    const c = /^cue:(.+)$/.exec(on);
    if (c && !cuesUsadas.has(c[1])) avisos.push(`el canal espera la señal «${c[1]}», pero ningún mensaje la lanza`);
    const e = /^evidence:(.+)$/.exec(on);
    if (e && !claves.has(e[1])) avisos.push(`el canal espera la evidencia «${e[1]}», que no está en # EVIDENCIAS`);
  }

  // Mismo orden de claves que el JSON escrito a mano
  const salida = { case: d.case, evidence: d.evidence, chats: d.chats, team: d.team, archived: d.archived };
  return { json: salida, errores, avisos: [...new Set(avisos)] };
}

// JSON con objetos de mensaje en una línea, como el archivo original
function formatea(d) {
  const ind = n => '  '.repeat(n);
  const corto = (v, margen = ' ') => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return JSON.stringify(v);
    const campos = Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${corto(x, '')}`);
    return campos.length ? `{${margen}${campos.join(', ')}${margen}}` : '{}';
  };
  const f = (v, n) => {
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every(x => typeof x === 'string')) return `[${v.map(x => JSON.stringify(x)).join(', ')}]`.length < 100
        ? `[${v.map(x => JSON.stringify(x)).join(', ')}]`
        : `[\n${v.map(x => ind(n + 1) + JSON.stringify(x)).join(',\n')}\n${ind(n)}]`;
      return `[\n${v.map(x => ind(n + 1) + f(x, n + 1)).join(',\n')}\n${ind(n)}]`;
    }
    if (v && typeof v === 'object') {
      const plano = Object.values(v).every(x => !x || typeof x !== 'object' || (!Array.isArray(x) && Object.values(x).every(y => typeof y !== 'object')));
      if (plano && 'sender' in v || plano && 'user' in v && !('messages' in v) || (plano && corto(v).length < 100)) return corto(v);
      return `{\n${Object.entries(v).map(([k, x]) => `${ind(n + 1)}${JSON.stringify(k)}: ${f(x, n + 1)}`).join(',\n')}\n${ind(n)}}`;
    }
    return JSON.stringify(v);
  };
  return f(d, 0) + '\n';
}

// --- CLI -------------------------------------------------------------------

function main([modo, ...args]) {
  if (!modo || modo === '--help' || modo === '-h') {
    console.log([
      'Uso: node herramientas/guion.js a-json | a-guion [--lang IDIOMA] [--entrada RUTA] [--salida RUTA]',
      '     node herramientas/guion.js roundtrip [--lang IDIOMA] [--entrada RUTA]',
      '     node herramientas/guion.js importar ARCHIVO.txt [--lang IDIOMA]',
    ].join('\n'));
    return;
  }
  if (!['a-json', 'a-guion', 'roundtrip', 'importar'].includes(modo)) throw new Error(`Modo desconocido: ${modo}`);

  const opciones = {};
  const posicionales = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('-')) {
      posicionales.push(arg);
      continue;
    }
    const nombre = { '--lang': 'idioma', '--idioma': 'idioma', '-l': 'idioma', '--entrada': 'entrada', '--salida': 'salida' }[arg];
    if (!nombre) throw new Error(`Opción desconocida: ${arg}`);
    const valor = args[++i];
    if (!valor || valor.startsWith('-')) throw new Error(`Falta el valor para ${arg}`);
    opciones[nombre] = valor;
  }
  const { idioma = 'es' } = opciones;
  if (!/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(idioma)) {
    throw new Error(`Etiqueta de idioma inválida: ${idioma} (por ejemplo, es, en o pt-BR)`);
  }
  const guion = path.join(DIRECTORIO_GUION, `investigacion_${idioma}.txt`);
  const jsonFile = path.join(RAIZ, `investigacion_${idioma}.json`);

  if (modo === 'importar') {
    if (posicionales.length !== 1 || opciones.entrada || opciones.salida) {
      throw new Error('Uso: node herramientas/guion.js importar ARCHIVO.txt [--lang IDIOMA]');
    }
  } else if (posicionales.length || (modo === 'roundtrip' && opciones.salida)) {
    throw new Error(`Argumentos inesperados para ${modo}`);
  }
  if (modo === 'a-guion') {
    const entrada = opciones.entrada || jsonFile;
    const salida = opciones.salida || guion;
    fs.mkdirSync(path.dirname(salida), { recursive: true });
    fs.writeFileSync(salida, aGuion(JSON.parse(fs.readFileSync(entrada, 'utf8')), { idioma }));
    console.log(`${path.relative(process.cwd(), salida)} escrito.`);
    return;
  }

  const entrada = posicionales[0] || opciones.entrada || guion;
  let texto = fs.readFileSync(entrada, 'utf8');
  if (modo === 'importar') {
    texto = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ')
      .replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
    fs.writeFileSync(guion, texto);
    console.log(`${path.relative(process.cwd(), guion)} actualizado desde ${entrada}.`);
  }
  const salida = opciones.salida || jsonFile;
  const { json, errores, avisos } = aJson(texto, { idioma });
  avisos.forEach(a => console.warn(`aviso: ${a}`));
  if (errores.length) {
    errores.forEach(e => console.error(`error: ${e}`));
    const mensaje = modo === 'roundtrip' ? '' : ` No se ha escrito ${path.relative(process.cwd(), salida)}.`;
    throw new Error(`${errores.length} error(es).${mensaje}`);
  }
  if (modo === 'roundtrip') {
    const vuelta = aJson(aGuion(JSON.parse(formatea(json)), { idioma }), { idioma });
    if (vuelta.errores.length) throw new Error(vuelta.errores.join('\n'));
    if (!isDeepStrictEqual(vuelta.json, json)) throw new Error('La ida y vuelta ha cambiado el JSON.');
    console.log(`${path.relative(process.cwd(), entrada)}: ida y vuelta correcta.`);
    return;
  }
  fs.writeFileSync(salida, formatea(json));
  const msgs = json.chats.reduce((a, c) => a + c.messages.length + (c.finale || []).length, 0);
  console.log(`${path.relative(process.cwd(), salida)}: ${json.chats.length} chats, ${msgs} líneas de chat, ${json.team.length} bloques del canal, ${json.archived.length} archivados.`);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error(`error: ${error.message}`);
    process.exitCode = 1;
  }
}
module.exports = { aGuion, aJson, formatea };
