import { Hono } from 'hono';
import { openPod } from '@a83/orbiter-core';
import { guide, obsidianEnabled } from './obsidian.js';

export const helpRoutes = new Hono();

// GET /api/help — the entries of the "anleitungen" collection for every signed-in user (also editors restricted to other
// collections): the read-only help view (hilfe.html) shows them. Drafts included (help texts stay unpublished on purpose).
helpRoutes.get('/', (c) => {
  const db = openPod(c.get('podPath'));
  if (db.getMeta('help.enabled') === '0') { db.close(); return c.json([]); }
  const entries = db.getCollection('anleitungen') ? db.getEntries('anleitungen') : [];
  const obsidian = obsidianEnabled(db);
  db.close();
  // guides that ship with the admin, so every installation has them after an update
  const builtIn = obsidian ? [{ slug: 'orbiter-obsidian', data: { title: 'Obsidian: schreiben und abgleichen', gruppe: 'Orbiter', body: guide(c) }, updated_at: '' }] : [];
  return c.json([...entries.map(({ slug, data, updated_at }) => ({ slug, data, updated_at })), ...builtIn]);
});
