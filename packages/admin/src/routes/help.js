import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import { openPod } from '@a83/orbiter-core';
import { guide as obsidianGuide, obsidianEnabled } from './obsidian.js';

export const helpRoutes = new Hono();

// Guides that ship with the admin (guides/*.md, pictures in public/guides/), so every installation has them after an update.
const EVERYONE = [
  ['erste-schritte', 'Erste Schritte'], ['beitraege', 'Beiträge schreiben und veröffentlichen'], ['medien', 'Bilder und Dateien'],
  ['kalender', 'Kalender'], ['notizen', 'Notizen und To-dos'], ['eingang', 'Eingang und Formulare'],
  ['werkzeuge', 'Statistik, Graph und Snippets'], ['konto', 'Konto und Sicherheit'],
];
const ADMINS = [
  ['sammlungen', 'Sammlungen und Felder'], ['benutzer', 'Benutzer und Rollen'], ['website', 'Die Website aktualisieren'], ['ki', 'KI-Assistent und eigenes Ollama'],
  ['import', 'Inhalte importieren'], ['einstellungen', 'Einstellungen und Sicherung'],
];
const read = (name) => readFileSync(new URL(`../../guides/${name}.md`, import.meta.url), 'utf8');
const entry = (slug, title, gruppe, reihenfolge, body) => ({ slug: `orbiter-${slug}`, data: { title, gruppe, reihenfolge, body }, updated_at: '' });

// GET /api/help — the built-in guides plus the entries of the "anleitungen" collection, for every signed-in user (also editors
// restricted to other collections): the read-only help view (hilfe.html) shows them. Drafts included (help texts stay unpublished on purpose).
helpRoutes.get('/', (c) => {
  const db = openPod(c.get('podPath'));
  if (db.getMeta('help.enabled') === '0') { db.close(); return c.json([]); }
  const entries = db.getCollection('anleitungen') ? db.getEntries('anleitungen') : [];
  const obsidian = obsidianEnabled(db);
  db.close();
  const builtIn = EVERYONE.map(([slug, title], i) => entry(slug, title, 'Orbiter', i, read(slug)));
  if (obsidian) builtIn.push(entry('obsidian', 'Obsidian: schreiben und abgleichen', 'Orbiter', EVERYONE.length, obsidianGuide(c)));
  if (c.get('user')?.role === 'admin') builtIn.push(...ADMINS.map(([slug, title], i) => entry(slug, title, 'Orbiter: Verwaltung', i, read(slug))));
  return c.json([...entries.map(({ slug, data, updated_at }) => ({ slug, data, updated_at })), ...builtIn]);
});
