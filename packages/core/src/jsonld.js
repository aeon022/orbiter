// JSON-LD (schema.org) for <script type="application/ld+json">: the field type `jsonld` stores a
// schema.org object; this turns it, or any object the themes build, into script-safe text.

// The schema.org types the editor offers for the `jsonld` field.
export const JSONLD_TYPES = ['Event', 'FAQPage', 'Article', 'Recipe', 'Product'];

// Drop empty strings, empty arrays, empty objects and null/undefined, recursively, so a half-filled
// form yields no `"price": ""` noise (search engines flag empty required-looking properties).
function prune(v) {
  if (Array.isArray(v)) {
    const a = v.map(prune).filter(x => x !== undefined);
    return a.length ? a : undefined;
  }
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      const p = prune(x);
      if (p !== undefined) o[k] = p;
    }
    // an object left with only its @type says nothing
    return Object.keys(o).some(k => k !== '@type') ? o : undefined;
  }
  if (v === '' || v == null) return undefined;
  return typeof v === 'string' ? v.trim() || undefined : v;
}

// jsonLd returns the text for inside <script type="application/ld+json">…</script>, or '' when
// nothing is left. `<` is escaped so a value containing "</script>" or "<!--" cannot end the
// script element (stored XSS on the public site); U+2028/2029 are escaped for old JS parsers.
export function jsonLd(value) {
  const v = prune(value);
  if (!v) return '';
  const doc = Array.isArray(v) || v['@context'] ? v : { '@context': 'https://schema.org', ...v };
  return JSON.stringify(doc)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// validJsonLd is the server-side check for a stored `jsonld` field value.
export function validJsonLd(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'must be an object';
  if (!JSONLD_TYPES.includes(value['@type'])) return `@type must be one of ${JSONLD_TYPES.join(', ')}`;
  if (JSON.stringify(value).length > 20000) return 'too large (max 20 kB)';
  return '';
}
