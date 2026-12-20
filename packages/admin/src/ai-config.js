// Which AI service answers: the signed-in user's own choice (Account page), else the site's setting.
import { SECRET_META_KEYS } from '@a83/orbiter-core';

export const PROVIDERS = ['gemini', 'ollama', 'anthropic', 'openai'];
const DEFAULT_MODELS = { ollama: 'llama3.2', anthropic: 'claude-sonnet-4-20250514', openai: 'gpt-4o-mini', gemini: 'gemini-2.5-flash' };

// "user." keys are dropped from the pod before a Git push (routes/github.js)
export const userAiKey = (id) => `user.ai.${id}`;

export function readUserAi(db, id) {
  try { return JSON.parse(db.getMeta(userAiKey(id)) || 'null'); } catch { return null; }
}

export function writeUserAi(db, id, value) {
  const key = userAiKey(id);
  SECRET_META_KEYS.add(key); // so setMeta encrypts it when ORBITER_SECRET is set
  db.setMeta(key, value ? JSON.stringify(value) : '');
  SECRET_META_KEYS.delete(key);
}

export function aiConfig(db, user) {
  const own = user && readUserAi(db, user.id);
  const mine = PROVIDERS.includes(own?.provider);
  // never mix: the site's key is only used together with the site's provider
  const provider = mine ? own.provider : db.getMeta('ai.provider') || 'ollama';
  const model = (mine ? own.model : db.getMeta('ai.model')) || DEFAULT_MODELS[provider] || DEFAULT_MODELS.gemini;
  const apiKey = (mine ? own.apiKey : db.getMeta('ai.api_key')) || '';
  // the server calls this address, so only an admin sets it
  const ollamaUrl = db.getMeta('ai.ollama_url') || 'http://localhost:11434';
  return { provider, model, apiKey, ollamaUrl };
}
