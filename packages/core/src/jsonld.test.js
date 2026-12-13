// Run: node --test packages/core/src/jsonld.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonLd, validJsonLd } from './jsonld.js';

test('jsonLd adds @context, prunes empty values, escapes script breakouts', () => {
  const out = jsonLd({
    '@type': 'Event', name: 'Konzert </script><script>alert(1)</script>', description: '',
    location: { '@type': 'Place', name: '', address: '' },
    offers: { '@type': 'Offer', price: '12', priceCurrency: 'EUR' },
  });
  assert.ok(!out.includes('<'), 'no raw < may reach the script element');
  const doc = JSON.parse(out);
  assert.equal(doc['@context'], 'https://schema.org');
  assert.equal(doc.name, 'Konzert </script><script>alert(1)</script>', 'escaping is lossless');
  assert.equal(doc.description, undefined);
  assert.equal(doc.location, undefined, 'object with only @type is dropped');
  assert.deepEqual(doc.offers, { '@type': 'Offer', price: '12', priceCurrency: 'EUR' });
  assert.equal(jsonLd({ '@type': 'Event', name: ' ' }), '');
  assert.equal(jsonLd(null), '');
});

test('validJsonLd accepts known types only, bounded size', () => {
  assert.equal(validJsonLd({ '@type': 'FAQPage', mainEntity: [] }), '');
  assert.match(validJsonLd({ '@type': 'Person' }), /@type/);
  assert.match(validJsonLd('x'), /object/);
  assert.match(validJsonLd({ '@type': 'Article', x: 'a'.repeat(20001) }), /large/);
});
