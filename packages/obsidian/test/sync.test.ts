import { test } from 'node:test';
import assert from 'node:assert/strict';
import { push, pull, pullAll, notePath, type Ctx, type Vault } from '../src/sync.ts';

function world(status = 'draft', answer = true) {
  const files = new Map<string, string>(), writes: unknown[] = [], asked: string[] = [];
  const entry = { slug: 'a', status, updated_at: '1', data: { title: 'A', body: 'Hallo' } as Record<string, unknown> };
  const api: any = {
    download: async () => { throw new Error('fehlt'); },
    entry: async () => structuredClone(entry),
    entries: async () => [{ slug: 'a' }],
    collections: async () => [{ id: 'posts', schema: {} }],
    create: async (...a: unknown[]) => writes.push(a),
    update: async (_c: string, _s: string, p: any) => { writes.push(p); Object.assign(entry, { updated_at: '2', status: p.status ?? entry.status, data: p.data }); },
    media: async () => [{ id: '1', filename: 'Mein Foto.JPG' }],
    upload: async () => { throw new Error('upload kaputt'); },
  };
  const vault: Vault = {
    read: async (p) => files.get(p) ?? null, write: async (p, t) => void files.set(p, t),
    writeBinary: async () => {}, readBinary: async () => new ArrayBuffer(3), resolve: (n) => n,
    parse: (t) => { const [props, ...body] = t.split('\n---\n'); return { props: JSON.parse(props), body: body.join('\n---\n') }; },
    format: (props, body) => `${JSON.stringify(props)}\n---\n${body}`,
  };
  const ctx: Ctx = { api, vault, folder: 'Orbiter', library: [], state: { media: {}, uploads: {}, synced: {} }, confirm: async (q) => (asked.push(q), answer) };
  const path = notePath('Orbiter', 'posts', 'a');
  const edit = (from: string, to: string) => files.set(path, files.get(path)!.replace(from, to));
  return { ctx, files, writes, asked, entry, path, edit };
}
const opts = { collection: 'posts' };

test('an unchanged note writes nothing', async () => {
  const w = world('published'); w.entry.data.body = 'Hallo ![](/x.png)\n\n![](/orbiter/media/1)'; await pull(w.ctx, 'posts', 'a');
  assert.equal(await push(w.ctx, w.path, opts), 'unchanged');
  assert.deepEqual([w.writes, w.asked], [[], []]);
});

test('a changed server entry is never overwritten', async () => {
  const w = world(); await pull(w.ctx, 'posts', 'a'); w.edit('Hallo', 'Neu'); w.entry.updated_at = '9';
  await assert.rejects(push(w.ctx, w.path, opts), /inzwischen/);
  assert.deepEqual(w.writes, []);
});

test('published entries ask first', async () => {
  const w = world('published', false); await pull(w.ctx, 'posts', 'a'); w.edit('Hallo', 'Neu');
  assert.equal(await push(w.ctx, w.path, opts), 'cancelled');
  assert.deepEqual(w.writes, []);
});

test('a failed upload leaves the entry alone', async () => {
  const w = world(); await pull(w.ctx, 'posts', 'a'); w.edit('Hallo', '![[neu.png|x]]');
  await assert.rejects(push(w.ctx, w.path, opts), /upload kaputt/);
  assert.deepEqual(w.writes, []);
});

test('a new note becomes a draft; submit asks for review', async () => {
  const w = world(); w.files.set('x/Mein Text.md', '{}\n---\nText');
  assert.equal(await push(w.ctx, 'x/Mein Text.md', opts), 'created');
  assert.deepEqual(w.writes[0], ['posts', 'mein-text', { body: 'Text', title: 'Mein Text' }]);
  const d = world(); await pull(d.ctx, 'posts', 'a');
  assert.equal(await push(d.ctx, d.path, { ...opts, submit: true }), 'submitted');
});

test('pull all keeps notes with local edits', async () => {
  const w = world(); await pull(w.ctx, 'posts', 'a'); w.edit('Hallo', 'Meins');
  assert.deepEqual(await pullAll(w.ctx, 'posts'), { done: [], kept: ['a'] });
  assert.match(w.files.get(w.path)!, /Meins/);
});

test('pulled files carry their Orbiter name, per entry, and are not uploaded again', async () => {
  const w = world(); w.entry.data.body = '![x](/orbiter/media/1)'; w.ctx.api.download = async () => ({ bytes: new ArrayBuffer(1), type: 'image/jpeg' });
  await pull(w.ctx, 'posts', 'a');
  assert.equal(w.ctx.state.media['1'], 'a/Mein_Foto.jpg');
  assert.match(w.files.get(w.path)!, /!\[\[Mein_Foto\.jpg\|x\]\]/);
  assert.equal(await push(w.ctx, w.path, opts), 'unchanged');
});

test('an unchanged note with a bare image id (Lander) writes nothing', async () => {
  const w = world(); w.entry.data.body = '![](1b4e28ba-2fa1-41d2-883f-0016d3cca427)';
  w.ctx.api.media = async () => [{ id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427', filename: 'a.png' }];
  w.ctx.api.download = async () => ({ bytes: new ArrayBuffer(1), type: 'image/png' });
  await pull(w.ctx, 'posts', 'a');
  assert.equal(await push(w.ctx, w.path, opts), 'unchanged');
});
