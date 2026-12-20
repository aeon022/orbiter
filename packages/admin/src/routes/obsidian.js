// The Obsidian plugin as a download: the plugin alone, or a ready-made vault with it set up for this server.
import { Hono } from 'hono';
import { readFileSync } from 'node:fs';
import ZipStream from 'zip-stream';
import { openPod } from '@a83/orbiter-core';

export const obsidianRoutes = new Hono();

const plugin = (file) => readFileSync(new URL(`../../obsidian/${file}`, import.meta.url));
const PLUGIN_FILES = ['main.js', 'manifest.json', 'LICENSE'];

async function zip(files) {
  const archive = new ZipStream({ zlib: { level: 6 } });
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    archive.on('data', (c) => chunks.push(c));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);
  });
  for (const [name, data] of files) {
    await new Promise((res, rej) => archive.entry(Buffer.from(data), { name }, (e) => (e ? rej(e) : res())));
  }
  archive.finish();
  return done;
}

const send = (c, name, body) => c.body(body, 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${name}"` });

// The address the browser used; behind a TLS proxy the request itself looks like plain http.
const serverUrl = (c) => {
  const host = c.req.header('host') ?? new URL(c.req.url).host;
  return `${/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https'}://${host}`;
};

/** The guide with this server's address filled in. */
export const guide = (c) => readFileSync(new URL('../../guides/obsidian.md', import.meta.url), 'utf8').replace('{{server}}', serverUrl(c));
export const obsidianEnabled = (db) => db.getMeta('obsidian.enabled') !== '0';

obsidianRoutes.use('*', async (c, next) => {
  const db = openPod(c.get('podPath'));
  const on = obsidianEnabled(db);
  db.close();
  return on ? next() : c.json({ error: 'Obsidian is turned off in the settings' }, 404);
});

// GET /api/obsidian/plugin.zip → unzip into <vault>/.obsidian/plugins/ (also the way to update)
obsidianRoutes.get('/plugin.zip', async (c) => send(c, 'orbiter-obsidian-plugin.zip', await zip(PLUGIN_FILES.map((f) => [`orbiter/${f}`, plugin(f)]))));

// GET /api/obsidian/vault.zip
obsidianRoutes.get('/vault.zip', async (c) => {
  const server = serverUrl(c);
  const db = openPod(c.get('podPath'));
  const collections = db.getCollections().map((col) => col.id);
  db.close();
  const settings = { url: server, folder: 'Orbiter', collection: collections.includes('posts') ? 'posts' : collections[0] ?? 'posts', library: 'Literatur.json' };
  const dir = 'Orbiter-Vault';
  return send(c, 'orbiter-vault.zip', await zip([
    ...PLUGIN_FILES.map((f) => [`${dir}/.obsidian/plugins/orbiter/${f}`, plugin(f)]),
    [`${dir}/.obsidian/plugins/orbiter/data.json`, JSON.stringify(settings, null, 2)],
    [`${dir}/.obsidian/community-plugins.json`, '["orbiter"]'],
    [`${dir}/Anleitung.md`, `# Orbiter in Obsidian\n\n${guide(c).replace(/^ *!\[.*\n\n/gm, '')}`],
    [`${dir}/Literatur.json`, '[]'],
  ]));
});
