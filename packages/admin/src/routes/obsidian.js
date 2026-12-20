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

const guide = (server) => `# Orbiter in Obsidian

Dieser Vault ist für ${server} eingerichtet.

## Einmalig

1. Obsidian öffnen, unten links auf den Vault-Namen → «Vaults verwalten» → «Ordner als Vault öffnen» → diesen Ordner wählen.
2. Die Frage mit «Dem Autor vertrauen und Plugins aktivieren» bestätigen.
3. Cmd+P (Windows: Strg+P) → «Orbiter: Anmelden», mit demselben Konto wie in der Verwaltung.

## Arbeiten

Alle Befehle über Cmd+P, sie beginnen mit «Orbiter:».

- **Beitrag holen** / **Alle Beiträge holen**: Notizen landen unter \`Orbiter/\`, Bilder unter \`Orbiter/Medien/<Beitrag>/\`.
- **Beitrag hochschicken**: speichert. Ohne Änderung passiert nichts.
- **Neuer Beitrag**: eine Notiz schreiben, oben als Eigenschaft \`title\` setzen, hochschicken. Er wird als Entwurf angelegt.
- **Zur Prüfung einreichen**: veröffentlicht wird in der Verwaltung.
- **Notizen und To-dos abgleichen**: die Notizen und To-dos der Verwaltung, als \`Orbiter/Notizen.md\` und \`Orbiter/To-dos.md\`. Sie sind für alle Benutzer dieselben.
- Wurde ein Beitrag inzwischen am Server geändert, wird nichts überschrieben: **Serverfassung daneben holen** oder **Neu laden**.

Änderungen an veröffentlichten Beiträgen sind nach einer Rückfrage sofort öffentlich.

## Zitieren mit Zotero

1. In Zotero das Add-on «Better BibTeX» installieren.
2. Bibliothek exportieren als «Better CSL JSON», «Keep updated» anhaken, als \`Literatur.json\` in diesen Ordner speichern.
3. Im Text \`[@schluessel]\`, \`[@schluessel, S. 12]\` oder \`[@a; @b]\` schreiben.

Fußnoten (\`[^1]\`) und Formeln (\`$…$\`) können direkt geschrieben werden, wenn die Website sie darstellt.

## Vorsicht

Die Anmeldung wird in diesem Ordner gespeichert. Den Vault nicht weitergeben, solange du angemeldet bist.
`;

// GET /api/obsidian/plugin.zip → unzip into <vault>/.obsidian/plugins/ (also the way to update)
obsidianRoutes.get('/plugin.zip', async (c) => send(c, 'orbiter-obsidian-plugin.zip', await zip(PLUGIN_FILES.map((f) => [`orbiter/${f}`, plugin(f)]))));

// GET /api/obsidian/vault.zip
obsidianRoutes.get('/vault.zip', async (c) => {
  // the address the browser used; behind a TLS proxy the request itself looks like plain http
  const host = c.req.header('host') ?? new URL(c.req.url).host;
  const server = `${/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https'}://${host}`;
  const db = openPod(c.get('podPath'));
  const collections = db.getCollections().map((col) => col.id);
  db.close();
  const settings = { url: server, folder: 'Orbiter', collection: collections.includes('posts') ? 'posts' : collections[0] ?? 'posts', library: 'Literatur.json' };
  const dir = 'Orbiter-Vault';
  return send(c, 'orbiter-vault.zip', await zip([
    ...PLUGIN_FILES.map((f) => [`${dir}/.obsidian/plugins/orbiter/${f}`, plugin(f)]),
    [`${dir}/.obsidian/plugins/orbiter/data.json`, JSON.stringify(settings, null, 2)],
    [`${dir}/.obsidian/community-plugins.json`, '["orbiter"]'],
    [`${dir}/Anleitung.md`, guide(server)],
    [`${dir}/Literatur.json`, '[]'],
  ]));
});
