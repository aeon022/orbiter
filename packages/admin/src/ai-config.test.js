import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiConfig, writeUserAi, userAiKey } from './ai-config.js';

const fakeDb = (meta) => ({ getMeta: (k) => meta[k] ?? null, setMeta: (k, v) => { meta[k] = v; } });

test('own settings win and never borrow the site key', () => {
  const db = fakeDb({ 'ai.provider': 'gemini', 'ai.api_key': 'site-key', 'ai.ollama_url': 'http://o' });
  assert.equal(aiConfig(db, { id: 'a' }).apiKey, 'site-key');
  writeUserAi(db, 'a', { provider: 'openai', model: '', apiKey: '' });
  assert.deepEqual(aiConfig(db, { id: 'a' }), { provider: 'openai', model: 'gpt-4o-mini', apiKey: '', ollamaUrl: 'http://o' });
  assert.equal(aiConfig(db, { id: 'b' }).apiKey, 'site-key');
  writeUserAi(db, 'a', null);
  assert.equal(aiConfig(db, { id: 'a' }).provider, 'gemini');
  assert.match(userAiKey('a'), /^user\./);
});
