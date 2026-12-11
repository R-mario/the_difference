import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { EDITIONS, isEditionEnabled } from '../js/config.js';
import guion from '../herramientas/guion.js';

const root = new URL('../', import.meta.url);

function publishedAgentEditions() {
  return Object.entries(EDITIONS).filter(([id, e]) => isEditionEnabled(id) && e.agent);
}

test('el JSON publicado coincide con el guion fuente y pasa la ida y vuelta', async () => {
  for (const [id, edition] of publishedAgentEditions()) {
    const lang = edition.htmlLang;
    const txtPath = new URL(`guion/investigacion_${lang}.txt`, root);
    const jsonPath = new URL(edition.file, root);
    const txt = await readFile(txtPath, 'utf8');
    const disk = JSON.parse(await readFile(jsonPath, 'utf8'));

    const compiled = guion.aJson(txt, { idioma: lang });
    assert.deepEqual(compiled.errores, [], `${id}: errores al compilar`);
    assert.deepEqual(compiled.avisos, [], `${id}: avisos al compilar`);
    assert.deepEqual(disk, compiled.json, `${id}: el JSON en disco está desincronizado del guion`);

    const back = guion.aJson(guion.aGuion(compiled.json, { idioma: lang }), { idioma: lang });
    assert.deepEqual(back.errores, [], `${id}: errores en ida y vuelta`);
    assert.deepEqual(back.json, compiled.json, `${id}: fallo en ida y vuelta`);
  }
});

test('los remitentes, fichas verificadas y palabras del mapa son coherentes', async () => {
  for (const [id, edition] of publishedAgentEditions()) {
    const data = JSON.parse(await readFile(new URL(edition.file, root), 'utf8'));

    for (let ci = 0; ci < data.chats.length; ci++) {
      const chat = data.chats[ci];
      const allowed = new Set([chat.user, 'z', 'admin', 'agent', 'partner', 'i']);
      for (const m of chat.messages || []) {
        assert.ok(allowed.has(m.sender), `${id}: remitente inesperado «${m.sender}» en chat ${ci} (${chat.user})`);
      }
    }

    const verifiedKeys = new Set();
    for (const block of data.team || []) {
      for (const m of block.messages || []) {
        if (m.verify && m.verify.key) verifiedKeys.add(m.verify.key);
      }
    }
    for (const key of verifiedKeys) {
      assert.ok(edition.dossier[key], `${id}: falta la ficha «${key}» en el expediente visual`);
    }

    const words = edition.map.words || [];
    const seen = new Set();
    for (const word of words) {
      assert.ok(!seen.has(word), `${id}: palabra duplicada en map.words: «${word}»`);
      seen.add(word);
    }
  }
});

test('las salidas de terminal (grep, awk, diff) coinciden línea por línea con AGENTS_*.md', async () => {
  const data = JSON.parse(await readFile(new URL('investigacion_es.json', root), 'utf8'));
  const noa = (await readFile(new URL('guion/agentes/AGENTS_noa.md', root), 'utf8')).split(/\r?\n/);
  const iris = (await readFile(new URL('guion/agentes/AGENTS_iris.md', root), 'utf8')).split(/\r?\n/);
  const finale = data.chats[data.chats.length - 1].finale || [];

  let checkedNoaLines = 0;
  let checkedIrisHunks = 0;

  for (const step of finale) {
    if (step.do !== 'cmd' || !Array.isArray(step.output)) continue;
    const cmd = step.message || '';

    if (/^(grep|awk)\b/.test(cmd) && cmd.includes('AGENTS.md')) {
      for (const line of step.output) {
        const m = /^(\d+)[:\-](?:\s)?(.*)$/.exec(line);
        if (!m) continue;
        const lineNo = Number(m[1]);
        const expected = noa[lineNo - 1];
        const actual = line.slice(m[1].length + 1).replace(/^\s(?= - |   )/, '');
        assert.equal(
          actual.trimStart(),
          (expected || '').trimStart(),
          `AGENTS_noa.md:${lineNo} no coincide con la salida de «${cmd}»`,
        );
        checkedNoaLines++;
      }
    }

    if (cmd.includes('diff') && cmd.includes('AGENTS.md')) {
      let lineNo = null;
      for (const line of step.output) {
        const hunk = /^@@ -(\d+),(\d+) \+\d+,\d+ @@/.exec(line);
        if (hunk) {
          lineNo = Number(hunk[1]);
          checkedIrisHunks++;
          continue;
        }
        if (lineNo === null || line.startsWith('+')) continue;
        if (line.startsWith(' ') || line.startsWith('-')) {
          assert.equal(
            line.slice(1),
            iris[lineNo - 1],
            `AGENTS_iris.md:${lineNo} no coincide con el diff de «${cmd}»`,
          );
          lineNo++;
        }
      }
    }
  }

  assert.ok(checkedNoaLines > 0, 'no se comprobaron líneas de AGENTS_noa.md');
  assert.ok(checkedIrisHunks > 0, 'no se comprobaron hunks de AGENTS_iris.md');
});
