// Dependabot once narrowed the published astro peer range to ^7.5.2.
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

test('integration keeps astro >=6 as peer', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../integration/package.json', import.meta.url)));
  assert.equal(pkg.peerDependencies.astro, '>=6.0.0');
});
