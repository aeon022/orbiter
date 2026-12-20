import { App, FuzzySuggestModal, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, requestUrl, parseYaml, stringifyYaml, getFrontMatterInfo } from 'obsidian';
import { Orbiter, NeedsCode, type Transport } from './api.ts';
import { pull, pullAll, push, changedLocally, notePath, type Ctx, type State, type Vault } from './sync.ts';
import type { CslItem } from './cite.ts';
import { syncDashboard } from './dashboard.ts';

type Settings = { url: string; folder: string; collection: string; library: string; token: string; state: State };
const DEFAULTS: Settings = { url: '', folder: 'Orbiter', collection: 'posts', library: '', token: '', state: { media: {}, uploads: {}, synced: {} } };

const transport: Transport = async (req) => {
  const r = await requestUrl({ url: req.url, method: req.method, headers: req.headers, body: req.body, throw: false });
  const bytes = r.arrayBuffer;
  return { status: r.status, headers: r.headers, bytes, get text() { return new TextDecoder().decode(bytes); } };
};

export default class OrbiterPlugin extends Plugin {
  settings: Settings = DEFAULTS;

  async onload() {
    this.settings = { ...DEFAULTS, ...(await this.loadData()) };
    this.settings.state = { ...DEFAULTS.state, ...this.settings.state };
    this.addSettingTab(new SettingsTab(this.app, this));

    this.command('login', 'Anmelden', () => this.login());
    this.command('logout', 'Abmelden', async () => {
      await this.api().logout().catch(() => {});
      this.settings.token = '';
      new Notice('Abgemeldet.');
    });
    this.command('pull', 'Beitrag holen', async () => {
      const ctx = await this.ctx();
      const col = await this.chooseCollection(ctx.api);
      if (!col) return;
      const entries = (await ctx.api.entries(col)) as { slug: string; status: string; data: { title?: string } }[];
      const chosen = await choose(this.app, entries, (e) => `${e.data.title ?? e.slug}  (${e.status})`);
      if (!chosen) return;
      const path = notePath(ctx.folder, col, chosen.slug);
      if ((await changedLocally(ctx, path)) && !(await confirm(this.app, 'Die Notiz hat eigene Änderungen. Durch den Serverstand ersetzen?'))) return this.open(path);
      this.open(await pull(ctx, col, chosen.slug));
    });
    this.command('pull-all', 'Alle Beiträge holen', async () => {
      const ctx = await this.ctx();
      const col = await this.chooseCollection(ctx.api);
      if (!col) return;
      new Notice('Hole alle Beiträge …');
      const { done, kept } = await pullAll(ctx, col);
      new Notice(`${done.length} geholt.` + (kept.length ? ` Unberührt (eigene Änderungen): ${kept.join(', ')}` : ''), 10000);
    });
    this.command('push', 'Beitrag hochschicken', () => this.send(false));
    this.command('submit', 'Zur Prüfung einreichen', () => this.send(true));
    this.command('reload', 'Neu laden (Serverstand)', async () => {
      const { ctx, col, slug, file } = await this.current();
      if (await confirm(this.app, 'Die Notiz durch den Serverstand ersetzen?')) await pull(ctx, col, slug, undefined, file.path);
    });
    this.command('beside', 'Serverfassung daneben holen', async () => {
      const { ctx, col, slug, file } = await this.current();
      this.open(await pull(ctx, col, slug, undefined, file.path.replace(/\.md$/, ' (Server).md')));
    });
    this.command('dashboard', 'Notizen und To-dos abgleichen', async () => {
      await (this.app.workspace.activeEditor as { save?: () => Promise<void> } | null)?.save?.();
      const report = await syncDashboard(await this.ctx());
      new Notice(report.join('\n') || 'Alles auf gleichem Stand.', 10000);
    });
    this.command('admin', 'In der Verwaltung öffnen', async () => {
      const { col, slug } = await this.current();
      window.open(`${this.api().base}/editor.html?collection=${encodeURIComponent(col)}&slug=${encodeURIComponent(slug)}`);
    });
  }

  /** Every command saves the plugin data afterwards and shows errors as a notice. */
  command(id: string, name: string, run: () => Promise<unknown>) {
    this.addCommand({
      id, name,
      callback: async () => {
        try { await run(); } catch (e) { new Notice((e as Error).message, 10000); } finally { await this.saveData(this.settings); }
      },
    });
  }

  api() {
    if (!this.settings.url) throw new Error('Bitte zuerst die Server-Adresse in den Einstellungen eintragen.');
    return new Orbiter(this.settings.url, transport, this.settings.token);
  }

  async ctx(): Promise<Ctx> {
    if (!this.settings.token) await this.login();
    if (!this.settings.token) throw new Error('Nicht angemeldet.');
    let library: CslItem[] = [];
    if (this.settings.library) {
      try { library = JSON.parse(await this.app.vault.adapter.read(this.settings.library)); }
      catch { new Notice(`Literaturdatei nicht lesbar: ${this.settings.library}`); }
    }
    return { api: this.api(), vault: this.vaultAccess(), state: this.settings.state, folder: this.settings.folder, library, confirm: (q) => confirm(this.app, q) };
  }

  vaultAccess(): Vault {
    const { vault, metadataCache } = this.app;
    const ensure = async (path: string) => {
      const parts = path.split('/').slice(0, -1);
      for (let i = 1; i <= parts.length; i++) {
        const dir = parts.slice(0, i).join('/');
        if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir);
      }
    };
    const file = (path: string) => { const f = vault.getAbstractFileByPath(path); return f instanceof TFile ? f : null; };
    return {
      read: async (p) => (file(p) ? vault.read(file(p)!) : null),
      write: async (p, text) => { await ensure(p); const f = file(p); if (f) await vault.modify(f, text); else await vault.create(p, text); },
      writeBinary: async (p, bytes) => { await ensure(p); const f = file(p); if (f) await vault.modifyBinary(f, bytes); else await vault.createBinary(p, bytes); },
      readBinary: (p) => vault.readBinary(file(p)!),
      resolve: (name, from) => (metadataCache.getFirstLinkpathDest(name, from) ?? file(`${this.settings.folder}/Medien/${name}`)
        ?? vault.getFiles().find((f) => f.name === name))?.path ?? null,
      parse: (text) => {
        const info = getFrontMatterInfo(text);
        return { props: (info.exists && parseYaml(info.frontmatter)) || {}, body: text.slice(info.contentStart).replace(/^\n+/, '') };
      },
      format: (props, body) => `---\n${stringifyYaml(props)}---\n\n${body.replace(/\n*$/, '\n')}`,
    };
  }

  async login() {
    const api = this.api();
    const cred = await ask(this.app, 'Bei Orbiter anmelden', ['Benutzername', 'Passwort']);
    if (!cred) return;
    try {
      this.settings.token = await api.login(cred[0], cred[1]);
    } catch (e) {
      if (!(e instanceof NeedsCode)) throw e;
      const code = await ask(this.app, 'Zwei-Faktor-Code', ['Code']);
      if (!code) return;
      this.settings.token = await api.login(cred[0], cred[1], code[0]);
    }
    await this.saveData(this.settings);
    new Notice('Angemeldet.');
  }

  async chooseCollection(api: Orbiter) {
    const cols = (await api.collections()) as { id: string; label: string }[];
    cols.sort((a, b) => Number(b.id === this.settings.collection) - Number(a.id === this.settings.collection));
    return (await choose(this.app, cols, (c) => c.label))?.id;
  }

  async current() {
    const file = this.app.workspace.getActiveFile();
    if (!file) throw new Error('Keine Notiz offen.');
    const props = this.vaultAccess().parse(await this.app.vault.read(file)).props;
    if (!props['orbiter-slug']) throw new Error('Diese Notiz ist noch nicht mit Orbiter verbunden.');
    return { ctx: await this.ctx(), col: String(props['orbiter-collection']), slug: String(props['orbiter-slug']), file };
  }

  async send(submit: boolean) {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') throw new Error('Keine Notiz offen.');
    // save what is still only in the editor
    await (this.app.workspace.activeEditor as { save?: () => Promise<void> } | null)?.save?.();
    const result = await push(await this.ctx(), file.path, { collection: this.settings.collection, submit });
    new Notice({ created: 'Als Entwurf angelegt.', updated: 'Hochgeschickt.', unchanged: 'Keine Änderung.', cancelled: 'Abgebrochen.', submitted: 'Zur Prüfung eingereicht.' }[result]);
  }

  open(path: string) { return this.app.workspace.openLinkText(path, '', false); }
}

class SettingsTab extends PluginSettingTab {
  plugin: OrbiterPlugin;
  constructor(app: App, plugin: OrbiterPlugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    this.containerEl.empty();
    const field = (name: string, desc: string, key: 'url' | 'folder' | 'collection' | 'library') =>
      new Setting(this.containerEl).setName(name).setDesc(desc).addText((t) => t.setValue(this.plugin.settings[key]).onChange(async (v) => {
        if (key === 'url' && v.trim() !== this.plugin.settings.url) this.plugin.settings.token = ''; // never send a session elsewhere
        this.plugin.settings[key] = v.trim();
        await this.plugin.saveData(this.plugin.settings);
      }));
    field('Server-Adresse', 'Adresse der Orbiter-Verwaltung, z. B. https://api.example.org', 'url');
    field('Ordner', 'Hier landen geholte Beiträge und Bilder.', 'folder');
    field('Standard-Collection', 'Für neue Notizen, z. B. posts', 'collection');
    field('Literaturdatei', 'CSL-JSON aus Zotero (Better BibTeX), Pfad im Vault. Leer = keine Zitate.', 'library');
  }
}

function choose<T>(app: App, items: T[], label: (item: T) => string): Promise<T | null> {
  return new Promise((done) => {
    let picked: T | null = null;
    new (class extends FuzzySuggestModal<T> {
      getItems() { return items; }
      getItemText(item: T) { return label(item); }
      onChooseItem(item: T) { picked = item; }
      onClose() { setTimeout(() => done(picked), 0); } // Obsidian closes before it reports the choice
    })(app).open();
  });
}

function ask(app: App, title: string, fields: string[]): Promise<string[] | null> {
  return new Promise((done) => {
    const values = fields.map(() => '');
    let ok = false;
    const modal = new (class extends Modal {
      onClose() { done(ok ? values : null); }
    })(app);
    modal.setTitle(title);
    const submit = () => { ok = true; modal.close(); };
    fields.forEach((name, i) => new Setting(modal.contentEl).setName(name).addText((t) => {
      if (name === 'Passwort') t.inputEl.type = 'password';
      t.onChange((v) => { values[i] = v; });
      t.inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    }));
    new Setting(modal.contentEl).addButton((b) => b.setButtonText('OK').setCta().onClick(submit));
    modal.open();
  });
}

function confirm(app: App, question: string): Promise<boolean> {
  return new Promise((done) => {
    let yes = false;
    const modal = new (class extends Modal {
      onClose() { done(yes); }
    })(app);
    modal.setTitle('Orbiter');
    modal.contentEl.createEl('p', { text: question, attr: { style: 'white-space: pre-line' } });
    new Setting(modal.contentEl)
      .addButton((b) => b.setButtonText('Abbrechen').onClick(() => modal.close()))
      .addButton((b) => b.setButtonText('Ja').setCta().onClick(() => { yes = true; modal.close(); }));
    modal.open();
  });
}
