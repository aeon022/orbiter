// Pull and push. Everything that touches the vault goes through the Vault interface.
import type { Orbiter } from './api.ts';
import { canon, toNote, fromNote, mediaIds, localFiles, simpleFields, mergeData, slugify, warnings, fileName, type Data, type Schema } from './convert.ts';
import { cite, uncite, type CslItem } from './cite.ts';

export type Vault = {
  read(path: string): Promise<string | null>;
  write(path: string, text: string): Promise<void>;
  writeBinary(path: string, bytes: ArrayBuffer): Promise<void>;
  readBinary(path: string): Promise<ArrayBuffer>;
  /** Path of a linked file, seen from a note. */
  resolve(name: string, from: string): string | null;
  parse(text: string): { props: Data; body: string };
  format(props: Data, body: string): string;
};

/** Persisted by the plugin: what we know about files and notes. */
export type State = {
  media: Record<string, string>; uploads: Record<string, string>; synced: Record<string, string>;
  dashboard?: { notes?: string; todos?: { text: string; done: boolean }[] };
};

export type Ctx = {
  api: Orbiter; vault: Vault; state: State; folder: string; library: CslItem[];
  /** Ask the author. false = stop. */
  confirm(question: string): Promise<boolean>;
};

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'audio/mpeg': 'mp3' };
const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
MIME.jpeg = 'image/jpeg';

// ponytail: 32-bit string hash, only to notice local edits
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return `${s.length}:${h}`; };

const base = (path: string) => path.split('/').pop()!;

export function notePath(folder: string, col: string, slug: string) {
  // both names come from the server or a note: neither may lead out of the folder
  for (const part of [col, slug]) if (!part || /[/\\]|^\.\.?$/.test(part)) throw new Error(`Ungültiger Name: ${part}`);
  return `${folder.replace(/\/+$/, '')}/${col}/${slug}.md`;
}

export async function schemaOf(api: Orbiter, col: string): Promise<Schema> {
  return ((await api.collections()) as { id: string; schema: Schema }[]).find((c) => c.id === col)?.schema ?? {};
}

async function store(ctx: Ctx, path: string, props: Data, body: string) {
  const text = ctx.vault.format(props, body);
  await ctx.vault.write(path, text);
  ctx.state.synced[path] = hash(text);
}

export const changedLocally = async (ctx: Ctx, path: string) => {
  const text = await ctx.vault.read(path);
  return text !== null && hash(text) !== ctx.state.synced[path];
};

export async function pull(ctx: Ctx, col: string, slug: string, schema?: Schema, as?: string): Promise<string> {
  const own = notePath(ctx.folder, col, slug); // checks the names before anything is written
  const entry = await ctx.api.entry(col, slug);
  schema ??= await schemaOf(ctx.api, col);
  const source = String(entry.data.body ?? '');
  const dir = `${ctx.folder.replace(/\/+$/, '')}/Medien`;
  const ids = mediaIds(source);
  const names = ids.length ? new Map((await ctx.api.media()).map((m) => [String(m.id), m.filename])) : new Map<string, string>();
  for (const id of ids) {
    const known = ctx.state.media[id];
    if (known && ctx.vault.resolve(known, '')) continue;
    try {
      const { bytes, type } = await ctx.api.download(id);
      const taken = new Set(Object.entries(ctx.state.media).filter(([k]) => k !== id).map(([, p]) => base(p).toLowerCase()));
      const file = `${slug}/${fileName(names.get(id) ?? id, id, EXT[type] ?? 'bin', taken)}`;
      await ctx.vault.writeBinary(`${dir}/${file}`, bytes);
      ctx.state.media[id] = file;
    } catch (e) {
      if ((e as { status?: number }).status === 401) throw e;
      delete ctx.state.media[id]; // missing on the server: the reference stays a URL
    }
  }
  const path = as ?? own;
  const props = { 'orbiter-collection': col, 'orbiter-slug': slug, 'orbiter-stand': entry.updated_at, 'orbiter-status': entry.status, ...simpleFields(entry.data, schema) };
  await store(ctx, path, props, uncite(toNote(source, (id) => (ctx.state.media[id] ? base(ctx.state.media[id]) : null), (name) => {
    const file = Object.values(ctx.state.media).find((p) => base(p) === name)!;
    return `../Medien/${file}`;
  })));
  return path;
}

export async function pullAll(ctx: Ctx, col: string) {
  const schema = await schemaOf(ctx.api, col);
  const done: string[] = [], kept: string[] = [];
  for (const { slug } of await ctx.api.entries(col)) {
    const path = notePath(ctx.folder, col, slug);
    if (await changedLocally(ctx, path)) kept.push(slug);
    else { await pull(ctx, col, slug, schema); done.push(slug); }
  }
  return { done, kept };
}

export type PushResult = 'created' | 'updated' | 'unchanged' | 'cancelled' | 'submitted';

export async function push(ctx: Ctx, path: string, opts: { collection: string; submit?: boolean }): Promise<PushResult> {
  const text = await ctx.vault.read(path);
  if (text === null) throw new Error('Notiz nicht gefunden.');
  const { props, body } = ctx.vault.parse(text);
  const col = String(props['orbiter-collection'] ?? opts.collection);
  const isNew = !props['orbiter-slug'];
  const title = String(props.title ?? path.split('/').pop()!.replace(/\.md$/, ''));
  const slug = isNew ? slugify(title) : String(props['orbiter-slug']);
  if (!slug) throw new Error('Aus dem Titel lässt sich keine Adresse bilden.');

  const remote = isNew ? null : await ctx.api.entry(col, slug);
  if (typeof remote?.data.body === 'string') remote.data.body = canon(remote.data.body);
  if (remote && remote.updated_at !== String(props['orbiter-stand'])) {
    throw new Error('Der Beitrag wurde inzwischen am Server geändert. Nichts geschrieben. Bitte neu laden oder die Serverfassung daneben holen.');
  }

  const ids = new Map<string, string>();
  // files that came from Orbiter are known by their name; only the others are uploaded
  const byName = new Map(Object.entries(ctx.state.media).map(([id, p]) => [base(p), id]));
  const found = localFiles(body);
  found.forEach((name) => { const id = byName.get(base(name)); if (id) ids.set(name, id); });
  const files = found.filter((name) => !ids.has(name)).map((name) => {
    const file = ctx.vault.resolve(name, path);
    if (!file) throw new Error(`Datei nicht gefunden: ${name}`);
    return { name, file };
  });
  const pending: { name: string; file: string; key: string; bytes: ArrayBuffer }[] = [];
  for (const { name, file } of files) {
    const bytes = await ctx.vault.readBinary(file);
    const key = `${file}|${bytes.byteLength}|${hash(String.fromCharCode(...new Uint8Array(bytes.slice(0, 4096))))}`;
    if (ctx.state.uploads[key]) ids.set(name, ctx.state.uploads[key]);
    else pending.push({ name, file, key, bytes });
  }

  const schema = await schemaOf(ctx.api, col);
  const build = () => {
    const merged = mergeData(remote?.data ?? {}, props, cite(fromNote(body, (name) => ids.get(name) ?? null), ctx.library).body.trim(), schema);
    return isNew ? { ...merged, title: merged.title || title } : merged;
  };
  // Nothing to send: no questions, no write.
  if (remote && !opts.submit && !pending.length && JSON.stringify(build()) === JSON.stringify(remote.data)) {
    await store(ctx, path, props, body);
    return 'unchanged';
  }

  const asked = warnings(body);
  const probe = cite(body, ctx.library);
  if (probe.unknown.length) asked.push(`Unbekannte Zitierschlüssel, bleiben als Text stehen: ${probe.unknown.join(', ')}`);
  if (probe.manualList) asked.push('Die Notiz hat eine eigene Quellenliste: Neue Quellen bitte dort ergänzen.');
  if (asked.length && !(await ctx.confirm(asked.join('\n') + '\n\nTrotzdem hochschicken?'))) return 'cancelled';

  const label = ((await ctx.api.collections()) as { id: string; label?: string }[]).find((c) => c.id === col)?.label ?? col;
  // Uploads first: if one fails, the entry is still untouched.
  for (const p of pending) {
    const fname = p.file.split('/').pop()!;
    const { id } = await ctx.api.upload(fname, MIME[fname.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream', p.bytes, label.toLowerCase());
    ctx.state.uploads[p.key] = id;
    ids.set(p.name, id);
  }

  const data = build();

  let result: PushResult;
  if (!remote) {
    await ctx.api.create(col, slug, data);
    result = 'created';
  } else if (JSON.stringify(data) === JSON.stringify(remote.data)) {
    result = 'unchanged';
  } else {
    if (remote.status === 'published' && !(await ctx.confirm('Dieser Beitrag ist veröffentlicht. Die Änderung ist sofort öffentlich. Hochschicken?'))) return 'cancelled';
    await ctx.api.update(col, slug, { data });
    result = 'updated';
  }
  const submit = opts.submit && (remote?.status ?? 'draft') === 'draft';
  if (submit) { await ctx.api.update(col, slug, { data, status: 'in_review' }); result = 'submitted'; }

  const now = await ctx.api.entry(col, slug);
  // The author's text stays exactly as written; only the properties move on.
  await store(ctx, path, { ...props, 'orbiter-collection': col, 'orbiter-slug': slug, 'orbiter-stand': now.updated_at, 'orbiter-status': now.status }, body);
  return result;
}
