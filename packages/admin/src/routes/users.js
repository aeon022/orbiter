import { Hono } from 'hono';
import { openPod, hashPassword } from '@a83/orbiter-core';
import { writeUserAi } from '../ai-config.js';
import { randomUUID } from 'node:crypto';
import { getCookie } from 'hono/cookie';
import { requireAdmin } from '../middleware/auth.js';

export const userRoutes = new Hono();

// Usernames are shown in the admin UI and mails: letters, digits and . _ - @ + only
export const USERNAME_RE  = /^[\p{L}\p{N}._@+-]{2,64}$/u;
export const USERNAME_MSG = 'Username: 2–64 characters, letters, digits and . _ - @ + only';

// All user management requires admin role
userRoutes.use('*', requireAdmin);

// GET /api/users
userRoutes.get('/', (c) => {
  const db    = openPod(c.get('podPath'));
  const users = db.getUsers();
  db.close();
  return c.json(users);
});

// POST /api/users
userRoutes.post('/', async (c) => {
  const { username, password, role = 'editor' } = await c.req.json();
  if (!username || !password) return c.json({ error: 'username and password are required' }, 400);
  if (!USERNAME_RE.test(username)) return c.json({ error: USERNAME_MSG }, 400);
  if (String(password).length < 8) return c.json({ error: 'Password must be at least 8 characters' }, 400);
  if (!['admin', 'reviewer', 'editor'].includes(role)) return c.json({ error: 'Invalid role' }, 400);

  const db       = openPod(c.get('podPath'));
  const existing = db.getUserByUsername(username);
  if (existing) { db.close(); return c.json({ error: `User "${username}" already exists` }, 409); }

  const hashed = await hashPassword(password);
  const id     = randomUUID();
  db.insertUser(id, username, hashed, role);
  db.close();
  return c.json({ ok: true, id, username, role }, 201);
});

// PUT /api/users/:id — update role and/or password
userRoutes.put('/:id', async (c) => {
  const currentUser = c.get('user');
  const id = c.req.param('id');
  const { role, password } = await c.req.json();

  const db = openPod(c.get('podPath'));
  const users = db.getUsers();
  const target = users.find(u => u.id === id);
  if (!target) { db.close(); return c.json({ error: 'User not found' }, 404); }

  if (role && ['admin', 'reviewer', 'editor'].includes(role)) {
    if (id === currentUser.id) { db.close(); return c.json({ error: 'Cannot change your own role' }, 400); }
    db.db.prepare('UPDATE _users SET role = ? WHERE id = ?').run(role, id);
  }

  if (password) {
    if (password.length < 8) { db.close(); return c.json({ error: 'Password must be at least 8 characters' }, 400); }
    const hashed = await hashPassword(password);
    db.db.prepare('UPDATE _users SET password = ? WHERE id = ?').run(hashed, id);
    db.deleteUserSessions(id, id === currentUser.id ? getCookie(c, 'orb_sess') ?? null : null);
  }

  db.close();
  return c.json({ ok: true });
});

// DELETE /api/users/:id
// GET /api/users/:id/permissions
userRoutes.get('/:id/permissions', (c) => {
  const db  = openPod(c.get('podPath'));
  const raw = db.getMeta(`user.${c.req.param('id')}.allowed_collections`);
  db.close();
  let allowed = null;
  try { if (raw) allowed = JSON.parse(raw); } catch {}
  return c.json({ allowed }); // null = unrestricted
});

// PUT /api/users/:id/permissions
// Body: { allowed: ['posts','pages'] }  or  { allowed: null }  (unrestricted)
userRoutes.put('/:id/permissions', async (c) => {
  const { allowed } = await c.req.json();
  const db = openPod(c.get('podPath'));
  if (allowed === null || allowed === undefined) {
    db.setMeta(`user.${c.req.param('id')}.allowed_collections`, '');
  } else {
    db.setMeta(`user.${c.req.param('id')}.allowed_collections`, JSON.stringify(allowed));
  }
  db.close();
  return c.json({ ok: true });
});

// DELETE /api/users/:id/2fa — admin reset for a user who lost their device and recovery codes
userRoutes.delete('/:id/2fa', (c) => {
  const db = openPod(c.get('podPath'));
  db.disableTotp(c.req.param('id'));
  db.deleteUserSessions(c.req.param('id'));
  db.close();
  return c.json({ ok: true });
});

userRoutes.delete('/:id', (c) => {
  const currentUser = c.get('user');
  if (currentUser.id === c.req.param('id')) {
    return c.json({ error: 'Cannot delete your own account' }, 400);
  }
  const db = openPod(c.get('podPath'));
  db.deleteUser(c.req.param('id'));
  writeUserAi(db, c.req.param('id'), null);
  db.close();
  return c.json({ ok: true });
});
