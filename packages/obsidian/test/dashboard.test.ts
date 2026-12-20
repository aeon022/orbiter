import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncDashboard, mergeTodos, parseTodos, formatTodos } from '../src/dashboard.ts';
import { notePath } from '../src/sync.ts';

const t = (text: string, done = false) => ({ text, done });

test('to-dos merge both sides', () => {
  const base = [t('a'), t('b'), t('c')];
  const out = mergeTodos(base, [t('a', true), t('c'), t('neu hier')], [t('a'), t('b'), t('c', true), t('neu dort')]);
  assert.deepEqual(out, [t('a', true), t('c', true), t('neu hier'), t('neu dort')]);
  assert.deepEqual(parseTodos(formatTodos(out, '# Liste\n- [ ] weg')), out);
});

test('notes: pull, push, conflict, then the merged text goes up', async () => {
  const files = new Map<string, string>(), meta: Record<string, string> = { 'dashboard.notes': 'eins', 'dashboard.todos': '[{"text":"a","done":false}]' };
  const ctx: any = { folder: 'O', state: {}, vault: { read: async (p: string) => files.get(p) ?? null, write: async (p: string, s: string) => void files.set(p, s) },
    api: { meta: async () => ({ ...meta }), setMeta: async (p: object) => Object.assign(meta, p) } };
  await syncDashboard(ctx);
  assert.equal(files.get('O/Notizen.md'), 'eins\n');
  assert.deepEqual(await syncDashboard(ctx), []);
  files.set('O/Notizen.md', 'zwei\n'); await syncDashboard(ctx); assert.equal(meta['dashboard.notes'], 'zwei');
  files.set('O/Notizen.md', 'meins'); meta['dashboard.notes'] = 'deins'; await syncDashboard(ctx);
  assert.equal(meta['dashboard.notes'], 'deins'); assert.equal(files.get('O/Notizen (Server).md'), 'deins\n');
  files.set('O/Notizen.md', 'beides'); await syncDashboard(ctx); assert.equal(meta['dashboard.notes'], 'beides');
  files.set('O/To-dos.md', '- [x] a\n- [ ] b\n'); await syncDashboard(ctx);
  assert.equal(meta['dashboard.todos'], '[{"text":"a","done":true},{"text":"b","done":false}]');
});

test('server names cannot leave the folder', () => {
  assert.equal(notePath('O/', 'posts', 'a..b'), 'O/posts/a..b.md');
  for (const bad of ['..', '.', '', 'a/b', '..\\x']) {
    assert.throws(() => notePath('O', 'posts', bad));
    assert.throws(() => notePath('O', bad, 'a'));
  }
});
