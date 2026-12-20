import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cite, uncite } from '../src/cite.ts';

const lib = [
  { id: 'bas', type: 'article-journal', title: 'Czech beer', author: [{ family: 'Basařová', given: 'G.' }], issued: { 'date-parts': [[2010]] } },
  { id: 'kun', type: 'book', title: 'Technologie', author: [{ family: 'Kunze', given: 'W.' }], issued: { 'date-parts': [[2016]] } },
];

test('citations become links with a source list, and back', () => {
  const src = 'Bier [@bas]. Malz [@kun, S. 262; @bas].';
  const { body, unknown } = cite(src, lib);
  assert.deepEqual(unknown, []);
  assert.match(body, /\[\(Basařová, 2010\)\]\(#cite-%40bas\)/);
  assert.match(body, /\(Kunze, 2016, S\. 262; Basařová, 2010\)/);
  assert.match(body, /## \[Quellen\]\(#quellen-auto\)\n\n- Basařová, G\./);
  assert.equal(body.match(/quellen-auto/g)!.length, 1);
  assert.equal(uncite(body), src);
});

test('unknown keys stay, plain text is untouched, a hand-written list wins', () => {
  assert.deepEqual(cite('[@nix]', lib), { body: '[@nix]', unknown: ['nix'], manualList: false });
  assert.equal(cite('a [MZ] [1] [x](y)', lib).body, 'a [MZ] [1] [x](y)');
  const manual = cite('[@bas]\n\n## Quellen\n\n- von Hand', lib);
  assert.ok(manual.manualList && !manual.body.includes('quellen-auto'));
  assert.equal(uncite('## Quellen\n\n- von Hand'), '## Quellen\n\n- von Hand');
});
