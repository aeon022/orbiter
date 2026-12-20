# Obsidian-Plugin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline). Steps use checkbox syntax.

**Goal:** Pull, edit and push Orbiter entries from Obsidian, with images, tables and Zotero citations.

**Architecture:** Pure modules for text conversion and citations, an API client with an injected transport (Obsidian `requestUrl` in the plugin, `fetch` in tests), and a thin `main.ts`. Uses the admin's existing session API.

**Tech Stack:** TypeScript, esbuild, `node --test` (type stripping), `@citation-js/core` + `@citation-js/plugin-csl`.

**Spec:** `docs/superpowers/specs/2026-12-20-obsidian-plugin-design.md`

## Global Constraints
- `packages/obsidian`, `private: true`; desktop only; `https` except localhost.
- Never publish, delete or change status, except draft → `in_review`. New entries are drafts.
- `data` is replaced as a whole by the API: read, overlay, write. Unchanged note → no write.
- Password is never stored.

## Review Focus
- Unchanged round trip over every body of a real pod is byte-identical.
- `data.content` mirrors `data.body` on some sites: keep both in step.
- A note whose entry changed on the server is never written.
- A failed image upload aborts before the entry is written.
- `$`, `_`, footnotes and formulas survive an edit in the admin's block editor (verify in the browser, document what does not).

### Task 1: Text conversion
**Files:** Create `packages/obsidian/{package.json,tsconfig.json}`, `src/convert.ts`, `test/convert.test.ts`
**Produces:** `toNote(body): {body, media: {id, alt}[]}`, `fromNote(body, mediaId: (name) => string|null): string`, `simpleFields(data): Record<string, unknown>`, `mergeData(remote, fields, body): data`, `slugify(title): string`, `warnings(body): string[]`, `fileName(id, ext): string` = `orbiter-<id>.<ext>`
- [ ] Tests: wrapped table ↔ bare `<table` line; bare table in the source stays bare; `![a](/orbiter/media/12)` ↔ `![[orbiter-12.jpg|a]]`, `{.left}` suffix kept; `::file[9|x.pdf]` ↔ link; video/callout untouched; `mergeData` keeps objects, media ids, and mirrors `content`; `slugify('Über Žatec!') === 'ueber-zatec'`; warnings for empty alt and `[[Note]]`
- [ ] Run (fail), implement, run (pass), commit

### Task 2: Citations
**Files:** `src/cite.ts`, `test/cite.test.ts`
**Produces:** `cite(body, library: CslItem[]): {body, unknown: string[], manualList: boolean}`, `uncite(body): string`
- [ ] Tests: `[@k]` → `[(Name, 2010)](#cite-%40k)`; locator `S. 262`; two keys joined with `;`; unknown key left as typed and reported; list `## [Quellen](#quellen-auto)` appended once; manual `## Quellen` → no list; `uncite(cite(x).body) === x`; text without citations unchanged
- [ ] Run (fail), implement with citation-js `apa`/`de-DE`, one render per key, run (pass), commit

### Task 3: API client
**Files:** `src/api.ts`, `test/api.test.ts`
**Produces:** `type Transport = (req: {url, method, headers, body?: string|ArrayBuffer}) => Promise<{status, headers: Record<string,string>, text: string, bytes: ArrayBuffer}>`; `class Orbiter { constructor(base, transport, token?); login(user, password, code?): Promise<string>; logout(); collections(); entries(col); entry(col, slug); create(col, slug, data); update(col, slug, patch); download(id): {bytes, type}; upload(name, type, bytes): {id} }`; errors carry `status` and the server's `error` text; login with `totp: true` throws `NeedsCode`
- [ ] Tests with a fake transport: cookie taken from `set-cookie`, sent as `Cookie`; multipart body; 401 → message «Bitte neu anmelden»; `http://example.org` rejected
- [ ] Run (fail), implement, run (pass)
- [ ] Integration run against a local admin on a copy of a pod (login, pull, create, update, upload); commit

### Task 4: Sync and plugin
**Files:** `src/sync.ts` (pull/push over `Orbiter` and a `Vault` interface), `src/main.ts`, `manifest.json`, `build.mjs`, `test/sync.test.ts`, `README.md`
**Produces:** commands from the spec; settings `url`, `folder` (`Orbiter/`), `collection`, `library`
- [ ] Tests with fake vault: unchanged push writes nothing; stale `orbiter-stand` → no write; upload failure → no write; new note → draft; published entry → confirm asked, «nein» writes nothing; «Alle holen» skips locally changed notes
- [ ] Run (fail), implement, run (pass), `node build.mjs` produces `main.js`, commit

### Task 5: Round trip on real content
- [ ] Every entry of a real pod copy: `fromNote(toNote(body)) === body`; fix what differs
- [ ] Open a pushed test entry in the admin block editor, save, pull again; record what changes

### Task 6: Site rendering
**Files:** the site's `src/utils/markdown.ts` (+ KaTeX CSS), test
- [ ] Test: footnote renders, `$a^2$` renders, `5 $ und 10 $` stays text, tables still render
- [ ] Add `marked-footnote`, `marked-katex-extension`; build; screenshot; commit (deploy only after approval)
