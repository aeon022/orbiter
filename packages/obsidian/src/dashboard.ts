// The dashboard's notes and to-dos (one shared value each) ⇄ two notes in the vault.
import type { Ctx } from './sync.ts';

export type Todo = { text: string; done: boolean; [k: string]: unknown };

const TASK = /^\s*[-*] \[([ xX])\]\s+(.*\S)\s*$/;

export const parseTodos = (text: string): Todo[] =>
  text.split('\n').flatMap((l) => { const m = TASK.exec(l); return m ? [{ text: m[2], done: m[1] !== ' ' }] : []; });

/** Task lines are rewritten; anything else the author put into the note stays, above the tasks. */
export function formatTodos(todos: Todo[], old = ''): string {
  const other = old.split('\n').filter((l) => !TASK.test(l)).join('\n').replace(/\n+$/, '');
  const tasks = todos.map((t) => `- [${t.done ? 'x' : ' '}] ${t.text}`).join('\n');
  return [other, tasks].filter(Boolean).join('\n\n') + '\n';
}

/** Three-way merge by task text. ponytail: two tasks with the same text count as one; a reworded task is delete + add. */
export function mergeTodos(base: Todo[], local: Todo[], remote: Todo[]): Todo[] {
  const by = (list: Todo[]) => new Map(list.map((t) => [t.text, t]));
  const b = by(base), l = by(local), r = by(remote);
  return [...new Set([...l.keys(), ...r.keys()])].flatMap((text) => {
    const was = b.get(text), mine = l.get(text), theirs = r.get(text);
    if (was && !mine && theirs!.done === was.done) return []; // deleted here
    if (was && !theirs && mine!.done === was.done) return []; // deleted there
    const done = mine && (!was || !theirs || mine.done !== was.done) ? mine.done : theirs!.done;
    return [{ ...theirs, ...mine, text, done }];
  });
}

const trim = (s: string) => s.replace(/\r\n/g, '\n').trim();

/** Returns what happened, for the message to the author. */
export async function syncDashboard(ctx: Ctx): Promise<string[]> {
  const dir = ctx.folder.replace(/\/+$/, '');
  const base = (ctx.state.dashboard ??= {});
  const meta = await ctx.api.meta();
  const patch: Record<string, string> = {};
  const report: string[] = [];

  // Notes: one text. Whoever changed it wins; if both did, the author decides.
  const notesPath = `${dir}/Notizen.md`;
  const remote = trim(meta['dashboard.notes'] ?? '');
  const file = await ctx.vault.read(notesPath);
  const local = file === null ? null : trim(file);
  let agreed = remote;
  if (local === null || local === base.notes) {
    if (local !== remote) { await ctx.vault.write(notesPath, remote + '\n'); report.push('Notizen geholt'); }
  } else if (local !== remote && remote === base.notes) {
    patch['dashboard.notes'] = agreed = local;
    report.push('Notizen hochgeschickt');
  } else if (local !== remote) {
    await ctx.vault.write(`${dir}/Notizen (Server).md`, remote + '\n');
    report.push('Notizen auf beiden Seiten geändert: Serverfassung liegt daneben. Zusammenführen und erneut abgleichen.');
  }

  // To-dos: merged task by task.
  const todosPath = `${dir}/To-dos.md`;
  let theirs: Todo[] = [];
  try { theirs = JSON.parse(meta['dashboard.todos'] || '[]'); } catch { throw new Error('Die To-dos am Server sind nicht lesbar.'); }
  const todoFile = await ctx.vault.read(todosPath);
  const before = base.todos ?? [];
  const merged = todoFile === null ? theirs : mergeTodos(before, parseTodos(todoFile), theirs);
  const same = (x: Todo[], y: Todo[]) => formatTodos(x) === formatTodos(y);
  if (todoFile === null || !same(merged, parseTodos(todoFile))) { await ctx.vault.write(todosPath, formatTodos(merged, todoFile ?? '')); report.push('To-dos aktualisiert'); }
  if (!same(merged, theirs)) { patch['dashboard.todos'] = JSON.stringify(merged); report.push('To-dos hochgeschickt'); }

  if (Object.keys(patch).length) await ctx.api.setMeta(patch);
  ctx.state.dashboard = { notes: agreed, todos: merged };
  return report;
}
