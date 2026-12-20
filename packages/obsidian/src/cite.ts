// Zotero citations: [@key, S. 12] ⇄ a link to the source list, formatted as APA (de-DE).
import { Cite } from '@citation-js/core';
import '@citation-js/plugin-csl';

export type CslItem = { id: string; [k: string]: unknown };

const HEADING = '## [Quellen](#quellen-auto)';
const APA = { template: 'apa', lang: 'de-DE' };
const enc = (s: string) => encodeURIComponent(s).replace(/\(/g, '%28').replace(/\)/g, '%29');

export function cite(body: string, library: CslItem[]) {
  const items = new Map(library.map((i) => [String(i.id), i]));
  const used = new Map<string, CslItem>();
  const unknown = new Set<string>();
  const text = body.replace(/(?<![![])\[(@[^\]\n]+)\](?![(\]])/g, (all, inner: string) => {
    const parts = inner.split(';').map((p) => /^\s*@([^\s,;]+)(?:,\s*(.+?))?\s*$/.exec(p));
    if (parts.some((p) => !p)) return all;
    const missing = parts.filter((p) => !items.has(p![1]));
    if (missing.length) { missing.forEach((p) => unknown.add(p![1])); return all; }
    const shown = parts.map((p) => {
      const item = items.get(p![1])!;
      used.set(p![1], item);
      // ponytail: one render per key, so two works of one author and year get no a/b suffix in the text
      const one = String(new Cite(structuredClone(item)).format('citation', APA)).replace(/^\(|\)$/g, '');
      return p![2] ? `${one}, ${p![2]}` : one;
    });
    return `[(${shown.join('; ')})](#cite-${enc(inner)})`;
  });
  const manualList = /^##+ +(Quellen|Literatur|Literaturverzeichnis|References)\s*$/m.test(body);
  let out = text;
  if (used.size) {
    const list = String(new Cite(structuredClone([...used.values()])).format('bibliography', { ...APA, format: 'text' }))
      .split('\n').map((l) => l.trim()).filter(Boolean).map((l) => `- ${l}`).join('\n');
    if (!manualList) out = `${text.trimEnd()}\n\n${HEADING}\n\n${list}`;
  }
  return { body: out, unknown: [...unknown], manualList: manualList && used.size > 0 };
}

export function uncite(body: string): string {
  return body
    .replace(/\n*## \[Quellen\]\(#quellen-auto\)\n+(?:- .*(?:\n|$))*/g, '')
    .replace(/\[[^\]\n]*\]\(#cite-([^)\s]+)\)/g, (_, src) => `[${decodeURIComponent(src)}]`);
}
