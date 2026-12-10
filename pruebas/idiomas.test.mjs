import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_EDITION, EDITIONS, STORIES, isEditionEnabled } from '../js/config.js';
import guion from '../herramientas/guion.js';

const root = new URL('../', import.meta.url);

test('el selector y los archivos publicados corresponden al registro', async () => {
  assert.ok(isEditionEnabled(DEFAULT_EDITION));
  for (const id of [null, undefined, 'edición inexistente']) assert.equal(isEditionEnabled(id), false);
  for (const [story, locales] of Object.entries(STORIES)) {
    for (const [lang, id] of Object.entries(locales)) {
      if (id === null) continue;
      const edition = EDITIONS[id];
      assert.ok(isEditionEnabled(id));
      assert.equal(edition.story, story);
      assert.equal(edition.htmlLang, lang);
      const data = JSON.parse(await readFile(new URL(edition.file, root), 'utf8'));
      assert.ok((edition.agent ? data.chats : data).length > 1);
    }
  }
});

test('cada paquete tiene las claves de su historia y las etiquetas que declara el HTML', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const bindings = [...html.matchAll(/data-i18n(?:-label|-title)?="([^"]+)"/g)].map(m => m[1]);

  function check(reference, value, key) {
    assert.equal(typeof value, typeof reference, key);
    if (typeof reference === 'string') {
      if (reference) assert.ok(value.trim(), key);
    } else if (Array.isArray(reference)) {
      assert.ok(Array.isArray(value), key);
      assert.equal(value.length, reference.length, key);
      reference.forEach((v, i) => check(v, value[i], `${key}[${i}]`));
    } else if (typeof reference === 'object') {
      for (const [k, v] of Object.entries(reference)) check(v, value[k], `${key}.${k}`);
    }
  }

  for (const [id, edition] of Object.entries(EDITIONS)) {
    const reference = Object.values(EDITIONS).find(e => e.story === edition.story && e.htmlLang === 'es');
    check(reference.ui, edition.ui, id);
    for (const key of bindings) assert.ok(edition.ui[key], `${id}.${key}`);
    if (edition.agent) check(reference.map.tokens, edition.map.tokens, `${id}.map.tokens`);
    const manifest = JSON.parse(await readFile(new URL(edition.manifest, root), 'utf8'));
    assert.equal(manifest.lang, edition.htmlLang);
  }
});

test('los documentos del caso se cargan por idioma sin recurrir al español', async t => {
  const directorioAgentes = await mkdtemp(join(tmpdir(), 'freeme-idiomas-'));
  t.after(() => rm(directorioAgentes, { recursive: true, force: true }));
  const script = [
    '# CASO', 'código agente: QA-1', '# CHAT (sin usuario)', 'z: ???',
    '# CHAT test', 'z: :)', '## FINAL', '[cargar AGENTS.md agente]',
  ].join('\n');
  for (const [lang, suffix] of [['es', ''], ['pt-BR', '_pt-BR']]) {
    const line = `QA (${lang})`;
    await writeFile(join(directorioAgentes, `AGENTS_qa${suffix}.md`), line);
    const options = { idioma: lang, directorioAgentes };
    const compiled = guion.aJson(script, options);
    assert.deepEqual(compiled.errores, []);
    const data = JSON.parse(guion.formatea(compiled.json));
    assert.deepEqual(data.chats[1].finale[0].output, [line]);
    assert.equal(data.chats[1].messages[0].message, ':)');
    assert.deepEqual(guion.aJson(guion.aGuion(data, options), options).json, data);
  }
  const missing = guion.aJson(script, { idioma: 'en', directorioAgentes });
  assert.match(missing.errores.join('\n'), /AGENTS_qa_en\.md/);
});
