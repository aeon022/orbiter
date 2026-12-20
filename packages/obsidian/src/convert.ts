// Orbiter body ⇄ Obsidian note. Pure functions, no Obsidian imports.

export type Data = Record<string, unknown>;
export type Schema = Record<string, { type?: string }>;

const EMBED = /!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;
const LOCAL_IMG = /!\[([^\]]*)\]\((?!\/|#|[a-z]+:)([^)\s]+)\)/gi;
const FILE_LINE = /^\[\[([^\]|]+\.\w{1,5})(?:\|([^\]]*))?\]\]$/gm;
const ORBITER_NAME = /^orbiter-([\w-]+)\.\w+$/;

/** Vault name of a media item: its original name; `taken` names get a piece of the id to stay unique. */
export function fileName(original: string, id: string, ext: string, taken: Set<string>): string {
  const stem = original.replace(/\.\w{1,5}$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^[._]+|_+$/g, '').slice(0, 80) || 'datei';
  const name = `${stem}.${ext}`;
  return taken.has(name.toLowerCase()) ? `${stem}-${id.slice(0, 8)}.${ext}` : name;
}

// Lander stores an image in the text as its bare id, Orbiter as /orbiter/media/<id>
export const canon = (body: string) => body.replace(/\]\(([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\)/g, '](/orbiter/media/$1)');

export function mediaIds(body: string): string[] {
  const ids = [...canon(body).matchAll(/!\[[^\]]*\]\(\/orbiter\/media\/([\w-]+)\)|^::file\[([^|\]]+)\|/gm)].map((m) => m[1] ?? m[2]);
  return [...new Set(ids)];
}

/** name(id) returns the vault file name for a media item, or null to leave the reference as it is. */
export function toNote(body: string, name: (id: string) => string | null, linked: (file: string) => string = (f) => `../Medien/${f}`): string {
  return canon(body)
    .replace(/\r\n/g, '\n')
    .replace(/^<table\b/gm, '<table data-bare')
    .replace(/^::table\[(<table[^\n]*<\/table>)\]$/gm, '$1')
    // Obsidian cannot show ![[…]] inside a link, so a linked image stays Markdown, with the path from the note
    .replace(/\[!\[([^\]]*)\]\(\/orbiter\/media\/([\w-]+)\)\]/g, (all, alt, id) => (name(id) ? `[![${alt}](${linked(name(id)!)})]` : all))
    .replace(/!\[([^\]|]*)\]\(\/orbiter\/media\/([\w-]+)\)/g, (all, alt, id) => {
      const file = name(id);
      if (!file || /^\d+$/.test(alt)) return all; // a purely numeric alias would mean "width" in Obsidian
      return alt ? `![[${file}|${alt}]]` : `![[${file}]]`;
    })
    .replace(/^::file\[([^|\]]+)\|([^\]]+)\]$/gm, (all, id, label) => {
      const file = name(id);
      return file ? `[[${file}|${label}]]` : all;
    });
}

/** mediaId(name) returns the Orbiter id for a file in the vault (orbiter-<id>.<ext> or an uploaded one). */
export function fromNote(body: string, mediaId: (name: string) => string | null): string {
  const id = (name: string) => ORBITER_NAME.exec(name.split('/').pop()!)?.[1] ?? mediaId(name);
  return body
    .replace(/\r\n/g, '\n')
    .replace(/^(<table(?![^>]*\sdata-bare)[^\n]*<\/table>)$/gm, '::table[$1]')
    .replace(/<table data-bare/g, '<table')
    .replace(EMBED, (all, name, alt) => (id(name) ? `![${alt ?? ''}](/orbiter/media/${id(name)})` : all))
    .replace(LOCAL_IMG, (all, alt, path) => {
      const found = id(decodeURIComponent(path));
      return found ? `![${alt}](/orbiter/media/${found})` : all;
    })
    .replace(FILE_LINE, (all, name, label) => (id(name) ? `::file[${id(name)}|${label || name}]` : all));
}

/** Files of the vault the note refers to that Orbiter does not have yet (by name). */
export function localFiles(body: string): string[] {
  const names = [
    ...[...body.matchAll(EMBED)].map((m) => m[1]),
    ...[...body.matchAll(LOCAL_IMG)].map((m) => decodeURIComponent(m[2])),
    ...[...body.matchAll(FILE_LINE)].map((m) => m[1]),
  ];
  return [...new Set(names)].filter((n) => !ORBITER_NAME.test(n.split('/').pop()!) && !/\.md$/i.test(n));
}

const scalar = (v: unknown) => ['string', 'number', 'boolean'].includes(typeof v);
const HIDDEN = new Set(['media', 'relation', 'richtext', 'jsonld']);
const editable = (key: string, v: unknown, schema: Schema) =>
  key !== 'body' && key !== 'content' && !HIDDEN.has(schema[key]?.type ?? '') &&
  (scalar(v) || (Array.isArray(v) && v.every(scalar)));

/** The fields shown as note properties. */
export function simpleFields(data: Data, schema: Schema = {}): Data {
  return Object.fromEntries(Object.entries(data).filter(([k, v]) => editable(k, v, schema)));
}

/** Server data with the note's changes on top. Fields the note does not show stay as they are. */
export function mergeData(remote: Data, props: Data, body: string, schema: Schema = {}): Data {
  const out: Data = { ...remote };
  for (const [key, raw] of Object.entries(props)) {
    if (key.startsWith('orbiter-') || !(key in remote || key in schema)) continue;
    const value = raw ?? '';
    const old = remote[key];
    if (key in remote ? !editable(key, old, schema) : !editable(key, value, schema)) continue;
    if (String(value) !== String(old ?? '') || Array.isArray(value) !== Array.isArray(old)) out[key] = value;
  }
  const oldBody = String(remote.body ?? '');
  if (body.trim() !== oldBody.replace(/\r\n/g, '\n').trim()) {
    out.body = body;
    if ('content' in remote && remote.content === remote.body) out.content = body; // some sites mirror it
  }
  return out;
}

export function slugify(title: string): string {
  return title.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

export function warnings(body: string): string[] {
  const out: string[] = [];
  const noAlt = [...body.matchAll(EMBED)].filter((m) => !m[2] && /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(m[1])).length
    + [...body.matchAll(/!\[\]\(/g)].length;
  if (noAlt) out.push(`${noAlt} Bild(er) ohne Beschreibung`);
  const links = [...body.replace(EMBED, '').replace(FILE_LINE, '').matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]);
  if (links.length) out.push(`Links auf andere Notizen, die Website zeigt nur den Text: ${[...new Set(links)].join(', ')}`);
  return out;
}
