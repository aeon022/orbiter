import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { serveStatic } from '@hono/node-server/serve-static';
import { serve } from '@hono/node-server';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ADMIN_ROOT = join(__dirname, '..');
// In standalone mode chdir so other relative-path tooling works.
// In Electron the asar is not a real directory, so we skip it.
if (!process.env.ELECTRON) process.chdir(ADMIN_ROOT);;
import { readFileSync } from 'node:fs';
import { openPod, migrateSecrets } from '@a83/orbiter-core';
import { fireHooks } from './webhooks.js';
import { authRoutes }       from './routes/auth.js';
import { collectionRoutes } from './routes/collections.js';
import { entryRoutes }      from './routes/entries.js';
import { mediaRoutes }      from './routes/media.js';
import { userRoutes }       from './routes/users.js';
import { metaRoutes }       from './routes/meta.js';
import { accountRoutes }    from './routes/account.js';
import { buildRoutes }      from './routes/build.js';
import { searchRoutes }     from './routes/search.js';
import { githubRoutes }     from './routes/github.js';
import { infoRoutes }       from './routes/info.js';
import { helpRoutes }       from './routes/help.js';
import { importRoutes }     from './routes/import.js';
import { commentRoutes }    from './routes/comments.js';
import { lockRoutes }       from './routes/locks.js';
import { terminalRoutes }   from './routes/terminal.js';
import { deployRoutes }     from './routes/deploy.js';
import { formPublicRoutes, formRoutes } from './routes/forms.js';
import { analyticsPublicRoutes, analyticsRoutes } from './routes/analytics.js';
import { aiRoutes } from './routes/ai.js';
import { templateRoutes } from './routes/templates.js';
import { publishRoutes }  from './routes/publish.js';
import { qualityRoutes }       from './routes/quality.js';
import { schemaMigrateRoutes } from './routes/schema_migrate.js';
import { podRoutes }           from './routes/pods.js';
import { backupRoutes, startAutoBackup } from './routes/backup.js';
import { apiKeyRoutes }        from './routes/api-keys.js';
import { securityRoutes }      from './routes/security.js';
import { obsidianRoutes } from './routes/obsidian.js';
import { webhookRoutes }       from './routes/webhooks.js';
import { previewRoutes }       from './routes/preview.js';
import { htmlHandler, cspPublicRoutes, cspAdminRoutes } from './csp.js';
import { requireAuth }      from './middleware/auth.js';
import { csrfMiddleware }  from './middleware/csrf.js';
import { digiidPublicRoutes, digiidAccountRoutes } from './routes/digiid.js';

const { version: adminVersion } = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
);

const POD_PATH = process.env.ORBITER_POD;
if (!POD_PATH) {
  console.error('Error: ORBITER_POD environment variable is required.');
  console.error('Example: ORBITER_POD=/path/to/content.pod npm start');
  process.exit(1);
}

const PORT        = parseInt(process.env.PORT ?? '4322', 10);
const ALLOWED_ORIGINS = process.env.ADMIN_ORIGIN
  ? process.env.ADMIN_ORIGIN.split(',').map(s => s.trim())
  : [...new Set([`http://localhost:${PORT}`, 'http://localhost:4321', 'http://localhost:4322'])];

export function createApp(podPath) {
  const app = new Hono();

  // Baseline security headers. No script-src yet — the admin UI uses inline scripts/styles throughout
  // (a nonce-based CSP is the next step); these cover clickjacking, plugin/object embeds, base-tag and
  // form hijacking, MIME sniffing and referrer leakage.
  app.use('*', async (c, next) => {
    c.header('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'");
    c.header('X-Frame-Options', 'SAMEORIGIN');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'same-origin');
    await next();
  });

  // Inject pod path into every request context
  app.use('*', async (c, next) => {
    c.set('podPath', podPath);
    await next();
  });

  app.use('*', cors({
    origin:      ALLOWED_ORIGINS,
    credentials: true,
  }));

  // Public routes (no CSRF needed — login can't be meaningfully CSRF-attacked)
  app.route('/api/auth', authRoutes);
  // Digi-ID: the wallet posts to /callback without cookies or an Origin header, so it lives outside the CSRF-checked group
  app.route('/api/digiid', digiidPublicRoutes);

  // Public form submission — wide CORS (called from any static site)
  app.use('/api/form/*', cors({ origin: '*', allowMethods: ['POST', 'OPTIONS'] }));
  app.use('/api/form/*', async (c, next) => { c.set('podPath', podPath); await next(); });
  app.route('/api/form', formPublicRoutes);

  // Public analytics hit — wide CORS (called from any static site)
  app.use('/api/hit', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'] }));
  app.use('/api/hit', async (c, next) => { c.set('podPath', podPath); await next(); });
  app.route('/api/hit', analyticsPublicRoutes);

  // Public widget API — wide CORS, read-only, for embeddable widgets
  app.use('/api/widget/*', cors({ origin: '*', allowMethods: ['GET', 'OPTIONS'] }));
  app.use('/api/widget/*', async (c, next) => { c.set('podPath', podPath); await next(); });
  app.get('/api/widget/:collection', (c) => {
    const db = openPod(c.get('podPath'));
    // Deny-by-default, matching packages/integration/routes/api-collection.js's
    // check on the same meta key — this used to check `=== '0'`, which let every
    // collection through unless the toggle was explicitly turned off, the
    // opposite of how "Enable API" reads in Settings.
    const enabled = db.getMeta('api.enabled');
    if (enabled !== '1') { db.close(); return c.json({ error: 'API disabled' }, 403); }
    const colId = c.req.param('collection');
    const col = db.getCollection(colId);
    if (!col) { db.close(); return c.json({ error: 'Not found' }, 404); }
    const limit = Math.min(parseInt(c.req.query('limit') ?? '10'), 50);
    const entries = db.getEntries(colId, { status: 'published' }).slice(0, limit);
    db.close();
    return c.json({
      collection: colId,
      label: col.label,
      entries: entries.map(e => ({ slug: e.slug, data: e.data, created_at: e.created_at, updated_at: e.updated_at })),
    });
  });

  // Protected routes — CSRF + auth
  const api = new Hono();
  // Request size caps (checked on Content-Length and while streaming): uploads/imports get a large cap, everything else a small one.
  const MB = 1024 * 1024;
  const tooBig = (c) => c.json({ error: 'Payload too large' }, 413);
  const bigMax = (parseInt(process.env.ORBITER_MAX_UPLOAD_MB ?? '100', 10) || 100) * MB;
  const limitBig = bodyLimit({ maxSize: bigMax, onError: tooBig });
  const limitSmall = bodyLimit({ maxSize: 5 * MB, onError: tooBig });
  api.use('*', (c, next) => (/^\/api\/(media|import|templates|pods|backup)(\/|$)/.test(c.req.path) ? limitBig : limitSmall)(c, next));
  api.use('*', csrfMiddleware(ALLOWED_ORIGINS));
  api.use('*', requireAuth);
  api.route('/collections',  collectionRoutes);
  api.route('/collections',  entryRoutes);
  api.route('/media',        mediaRoutes);
  api.route('/users',        userRoutes);
  api.route('/meta',         metaRoutes);
  api.route('/account/digiid', digiidAccountRoutes);
  api.route('/account',      accountRoutes);
  api.route('/build',        buildRoutes);
  api.route('/search',       searchRoutes);
  api.route('/github',       githubRoutes);
  api.route('/info',         infoRoutes);
  api.route('/help',         helpRoutes);
  api.route('/import',       importRoutes);
  api.route('/collections',  commentRoutes);
  api.route('/',             commentRoutes);
  api.route('/locks',        lockRoutes);
  api.route('/analytics',    analyticsRoutes);
  api.route('/ai',           aiRoutes);
  api.route('/terminal',     terminalRoutes);
  api.route('/deploy',       deployRoutes);
  api.route('/forms',        formRoutes);
  api.route('/templates',    templateRoutes);
  api.route('/publish',      publishRoutes);
  api.route('/quality',      qualityRoutes);
  api.route('/collections',  schemaMigrateRoutes);
  api.route('/pods',         podRoutes);
  api.route('/backup',       backupRoutes);
  api.route('/api-keys',     apiKeyRoutes);
  api.route('/security-check', securityRoutes);
  api.route('/webhooks',     webhookRoutes);
  api.route('/obsidian',     obsidianRoutes);
  api.route('/preview-token', previewRoutes);
  api.route('/security-check/csp-reports', cspAdminRoutes);

  app.route('/api', api);
  app.route('/csp-report', cspPublicRoutes);

  app.get('/health', (c) => {
    let podOk = false;
    try { const db = openPod(podPath); db.close(); podOk = true; } catch {}
    return c.json({ ok: podOk, version: adminVersion, uptime: Math.floor(process.uptime()) });
  });

  // Redirect root and extensionless URLs to .html files
  app.get('/', (c) => c.redirect('/login.html'));
  app.get('/login', (c) => c.redirect('/login.html'));
  app.get('/dashboard', (c) => c.redirect('/dashboard.html'));
  app.get('/entries', (c) => c.redirect('/entries.html'));
  app.get('/editor', (c) => c.redirect('/editor.html'));
  app.get('/schema', (c) => c.redirect('/schema.html'));
  app.get('/media', (c) => c.redirect('/media.html'));
  app.get('/settings', (c) => c.redirect('/settings.html'));
  app.get('/users', (c) => c.redirect('/users.html'));

  // HTML pages: per-request script nonce + (report-only) CSP; everything else is plain static below
  app.use('/*', htmlHandler(join(ADMIN_ROOT, 'public')));

  // Serve static frontend files from public/
  // no-cache = always revalidate (Last-Modified), so a package update shows up without a hard refresh
  app.use('/*', serveStatic({ root: join(ADMIN_ROOT, 'public'), onFound: (p, c) => { c.header('Cache-Control', /^[0-9a-f]+$/.test(c.req.query('v') ?? '') && /\.(js|css)$/.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache'); } }));

  return app;
}

// Desktop app: loopback only, so the admin isn't reachable from the LAN. Standalone: HOST overrides.
const HOST = process.env.ELECTRON ? '127.0.0.1' : process.env.HOST;
// Opt-in: with ORBITER_SECRET set, encrypt any credentials still stored in plaintext.
try {
  const sdb = openPod(POD_PATH);
  const n = migrateSecrets(sdb);
  sdb.close();
  if (n) console.log(`[secrets] Encrypted ${n} stored credential${n === 1 ? '' : 's'}`);
} catch (e) { console.warn('[secrets]', e.message); }

serve({ fetch: createApp(POD_PATH).fetch, port: PORT, hostname: HOST }, () => {
  console.log(`Orbiter Admin API  →  http://localhost:${PORT}`);
  console.log(`Pod: ${POD_PATH}`);
});

startAutoBackup(POD_PATH);

// Scheduled publishing — check every 60 s
setInterval(() => {
  try {
    const db  = openPod(POD_PATH);
    const due     = db.getScheduledDue();
    const expired = db.getExpiredDue();
    if (!due.length && !expired.length) { db.close(); return; }
    const now = new Date().toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, '');
    for (const entry of due) {
      db.db.prepare("UPDATE _entries SET status = 'published', publish_at = NULL, updated_at = ? WHERE id = ?").run(now, entry.id);
      db.logAudit(entry.id, 'scheduler', 'publish');
    }
    for (const entry of expired) {
      db.db.prepare("UPDATE _entries SET status = 'draft', unpublish_at = NULL, updated_at = ? WHERE id = ?").run(now, entry.id);
      db.logAudit(entry.id, 'scheduler', 'unpublish');
    }
    const webhookUrl = db.getMeta('build.webhook_url') ?? '';
    if (webhookUrl) db.setMeta('build.last_triggered', new Date().toISOString());
    db.close();
    for (const e of due) fireHooks(POD_PATH, 'publish', { collection: e.collection_id, slug: e.slug, scheduled: true });
    if (due.length)     console.log(`[scheduler] Published ${due.length} scheduled entr${due.length === 1 ? 'y' : 'ies'}`);
    if (expired.length) console.log(`[scheduler] Unpublished ${expired.length} expired entr${expired.length === 1 ? 'y' : 'ies'}`);
    if (webhookUrl) fetch(webhookUrl, { method: 'POST' }).catch(() => {});
  } catch (e) {
    console.warn('[scheduler]', e.message);
  }
}, 60_000);
