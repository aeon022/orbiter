import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Orbiter, NeedsCode } from '../src/api.ts';

const res = (status: number, body: unknown, headers = {}) => ({ status, headers, text: JSON.stringify(body), bytes: new ArrayBuffer(0) });

test('session cookie is taken and sent; multipart upload', async () => {
  const seen: any[] = [];
  const api = new Orbiter('https://x.example/', async (r) => { seen.push(r); return r.url.endsWith('/login') ? res(200, { ok: true }, { 'set-cookie': 'orb_sess=abc; Path=/' }) : res(201, { id: 'm1' }); });
  assert.equal(await api.login('u', 'p'), 'abc');
  assert.deepEqual(await api.upload('a.png', 'image/png', new TextEncoder().encode('PNG').buffer), { id: 'm1' });
  assert.equal(seen[1].headers.Cookie, 'orb_sess=abc');
  assert.match(new TextDecoder().decode(seen[1].body), /filename="a\.png"\r\nContent-Type: image\/png\r\n\r\nPNG\r\n--/);
});

test('errors, 2FA and plain http', async () => {
  await assert.rejects(new Orbiter('https://x.example', async () => res(401, {})).collections(), /neu anmelden/);
  await assert.rejects(new Orbiter('https://x.example', async () => res(401, { totp: true })).login('u', 'p'), NeedsCode);
  assert.throws(() => new Orbiter('http://example.org', async () => res(200, {})), /https/);
  new Orbiter('http://localhost:4488', async () => res(200, {}));
});
