// The admin's session API. The transport is injected: Obsidian's requestUrl in the plugin, fetch in tests.
export type Response = { status: number; headers: Record<string, string>; text: string; bytes: ArrayBuffer };
export type Transport = (req: { url: string; method: string; headers: Record<string, string>; body?: string | ArrayBuffer }) => Promise<Response>;

export class OrbiterError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export class NeedsCode extends OrbiterError {}

export class Orbiter {
  base: string;
  token: string;
  send: Transport;

  constructor(base: string, send: Transport, token = '') {
    const url = new URL(base);
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Nur https-Adressen sind erlaubt.');
    this.base = base.replace(/\/+$/, '');
    this.send = send;
    this.token = token;
  }

  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
    const raw = body instanceof ArrayBuffer;
    const res = await this.send({
      url: this.base + '/api' + path,
      method,
      headers: {
        ...(this.token ? { Cookie: `orb_sess=${this.token}` } : {}),
        ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    if (res.status < 400) return res;
    let data: { error?: string; errors?: unknown[]; totp?: boolean } = {};
    try { data = JSON.parse(res.text); } catch { /* not JSON */ }
    if (data.totp) throw new NeedsCode(res.status, data.error ?? 'Code nötig');
    if (res.status === 401 && path !== '/auth/login') throw new OrbiterError(401, 'Bitte neu anmelden.');
    const details = data.errors ? `: ${JSON.stringify(data.errors)}` : '';
    throw new OrbiterError(res.status, (data.error ?? `Fehler ${res.status}`) + details);
  }

  async json(method: string, path: string, body?: unknown) { return JSON.parse((await this.call(method, path, body)).text); }

  async login(username: string, password: string, code?: string): Promise<string> {
    this.token = '';
    const res = await this.call('POST', '/auth/login', { username, password, ...(code ? { code } : {}) });
    const cookie = Object.entries(res.headers).find(([k]) => k.toLowerCase() === 'set-cookie')?.[1] ?? '';
    this.token = /orb_sess=([^;,\s]+)/.exec(String(cookie))?.[1] ?? '';
    if (!this.token) throw new OrbiterError(res.status, 'Der Server hat keine Sitzung geschickt.');
    return this.token;
  }

  logout() { return this.call('POST', '/auth/logout'); }
  collections() { return this.json('GET', '/collections'); }
  entries(col: string) { return this.json('GET', `/collections/${encodeURIComponent(col)}/entries`); }
  entry(col: string, slug: string) { return this.json('GET', `/collections/${encodeURIComponent(col)}/entries/${encodeURIComponent(slug)}`); }
  create(col: string, slug: string, data: unknown) { return this.json('POST', `/collections/${encodeURIComponent(col)}/entries`, { slug, data, status: 'draft' }); }
  update(col: string, slug: string, patch: unknown) { return this.json('PUT', `/collections/${encodeURIComponent(col)}/entries/${encodeURIComponent(slug)}`, patch); }

  meta(): Promise<Record<string, string | null>> { return this.json('GET', '/meta'); }
  setMeta(patch: Record<string, string>) { return this.json('PUT', '/meta', patch); }

  media(): Promise<{ id: string; filename: string }[]> { return this.json('GET', '/media'); }

  async download(id: string): Promise<{ bytes: ArrayBuffer; type: string }> {
    const res = await this.call('GET', `/media/${encodeURIComponent(id)}/raw`);
    const type = Object.entries(res.headers).find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
    return { bytes: res.bytes, type: type.split(';')[0] };
  }

  async upload(name: string, type: string, bytes: ArrayBuffer, folder = '', alt = ''): Promise<{ id: string }> {
    const boundary = 'orbiter' + Math.random().toString(16).slice(2);
    const head = new TextEncoder().encode(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name.replace(/["\r\n]/g, '_')}"\r\nContent-Type: ${type}\r\n\r\n`);
    const field = (k: string, v: string) => (v ? `\r\n--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}` : '');
    const tail = new TextEncoder().encode(`${field('folder', folder)}${field('alt', alt)}\r\n--${boundary}--\r\n`);
    const body = new Uint8Array(head.length + bytes.byteLength + tail.length);
    body.set(head, 0); body.set(new Uint8Array(bytes), head.length); body.set(tail, head.length + bytes.byteLength);
    const res = await this.call('POST', '/media', body.buffer, { 'Content-Type': `multipart/form-data; boundary=${boundary}` });
    return JSON.parse(res.text);
  }
}
