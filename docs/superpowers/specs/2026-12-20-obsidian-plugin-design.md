# Obsidian-Plugin für Orbiter (v1)

## Wozu

Autorinnen und Autoren, die ohnehin in Obsidian schreiben, holen Beiträge aus Orbiter, überarbeiten sie und schicken sie zurück. Neue Beiträge entstehen genauso. Texte mit vielen Abbildungen, Tabellen und Quellen müssen die Runde unbeschadet überstehen.

## Ziele

- Anmelden, Beiträge holen, bearbeiten, zurückschicken, neue anlegen.
- Bilder und Dateien in beide Richtungen.
- Ein unveränderter Beitrag, geholt und zurückgeschickt, ändert am Server nichts.
- Kein stilles Überschreiben fremder Änderungen.

## Nicht in v1

- Kein Veröffentlichen, kein Statuswechsel, kein Löschen (bleibt in der Verwaltung).
- Kein automatischer Sync, keine Zusammenführung bei Konflikten.
- Kein Handy (nur Desktop), kein Lander.
- Keine Schema- oder Einstellungsverwaltung.

Gescheitert wäre das Plugin, wenn es Tabellen, Bilder oder Felder verliert, auch wenn alles andere geht.

## Ansätze

1. **Anmeldung wie in der Verwaltung, vorhandene Schnittstellen** (gewählt). Benutzername, Passwort, bei Bedarf 2FA-Code; das Plugin merkt sich nur das Sitzungs-Token (30 Tage). Liste, Lesen, Schreiben, Medien-Upload und -Download gibt es schon. Rollen und Rechte gelten wie im Browser. Kein Server-Umbau, läuft mit bereits installierten Orbiter-Versionen.
2. **API-Key mit eigenem Ingest-Endpunkt** (bisheriger Plan aus `PLUGIN-CONCEPT.md`). Kann nur Entwürfe schreiben, was sicherer ist. Braucht aber neue Endpunkte für Lesen, Schreiben und Medien und ein Release auf jedem Server. Sinnvoll später für den Web-Clipper.
3. **MCP oder Git-Umweg.** Braucht Zugriff auf den Pod bzw. ein Repository. Für Redakteure ungeeignet.

## Ablauf

Befehle in der Befehlspalette:

| Befehl | Wirkung |
|---|---|
| Anmelden / Abmelden | Sitzung holen bzw. beenden |
| Beitrag holen | Collection und Beitrag wählen, Notiz entsteht |
| Beitrag hochschicken | aktive Notiz speichern (neu: als Entwurf) |
| Neu laden | Serverstand holen, nach Rückfrage die Notiz ersetzen |
| Alle Beiträge holen | ganze Collection; Notizen mit eigenen Änderungen bleiben unberührt |
| Zur Prüfung einreichen | Entwurf hochschicken und auf `in_review` setzen |
| In der Verwaltung öffnen | Beitrag im Browser |

Einstellungen: Server-Adresse, Ordner für Notizen (`Orbiter/`), Standard-Collection.

## Notizformat

```markdown
---
orbiter-collection: posts
orbiter-slug: mein-beitrag
orbiter-stand: 2026-12-20 14:13:00
orbiter-status: published
title: Mein Beitrag
excerpt: …
---

Text in Markdown.

![[orbiter-2838.jpg]]
```

- Einfache Felder (Text, Zahl, Datum, Ja/Nein, Liste) stehen als Eigenschaften oben. `body` ist der Notiztext.
- Alles andere (Beziehungen, strukturierte Daten, Beitragsbild als ID) wird nicht angezeigt und beim Hochschicken aus dem Serverstand übernommen.
- Die Schnittstelle ersetzt `data` als Ganzes. Darum gilt immer: Serverstand lesen, Geändertes darüberlegen, schreiben.

## Umwandlung des Texts

- **Tabellen:** `::table[<table>…</table>]` wird zu reinem HTML in der Notiz (Obsidian zeigt es an) und beim Hochschicken wieder verpackt. Neue Markdown-Tabellen bleiben, wie sie sind.
- **Bilder:** `![alt](/orbiter/media/ID)` wird heruntergeladen und als Einbettung `![[orbiter-ID.ext|alt]]` geschrieben; zurück wird daraus wieder die Adresse. Neue lokale Bilder werden beim Hochschicken hochgeladen; dieselbe Datei nur einmal.
- **Dateien** (`::file[ID|Name]`): wie Bilder, als Link.
- `::video[…]`, `::callout[…]` bleiben unverändert.
- Alles, was das Plugin nicht kennt, bleibt Zeichen für Zeichen stehen.

## Prüfung vor dem Hochschicken

Warnung mit Liste, die Autorin entscheidet: Bilder ohne Beschreibung, Links auf andere Notizen (die Website zeigt nur den Text), unbekannte Zitierschlüssel.

## Quellen aus Zotero

- Zotero (mit Better BibTeX) exportiert die Bibliothek laufend als CSL-JSON-Datei in den Vault; die Einstellungen nennen diese Datei. Zotero muss beim Schreiben nicht laufen.
- Zitiert wird wie in Pandoc: `[@basarova2010]`, `[@kunze2016, S. 262]`, mehrere mit `;`.
- Beim Hochschicken entstehen daraus Kurzbelege nach APA (deutsch) und am Ende eine Liste «Quellen», formatiert mit `citation-js`.
- Jeder Beleg wird ein Link, dessen Adresse die ursprüngliche Zitierung enthält: `[(Kunze, 2016, S. 262)](#cite-%40kunze2016%2C%20S.%20262)`. So ergibt «Holen» wieder `[@…]`, und der Orbiter-Editor lässt den Link stehen (einen HTML-Kommentar würde er verlieren).
- Die erzeugte Liste hat die Überschrift `## [Quellen](#quellen-auto)`; nur sie wird beim Holen entfernt. Gibt es schon eine Quellenliste von Hand, wird keine erzeugt, sondern gewarnt.
- Von Hand geschriebene Belege und Quellenlisten in bestehenden Beiträgen bleiben, wie sie sind.

## Darstellung auf der Website

Fußnoten (`[^1]`) und Formeln (`$…$`, `$$…$$`) rendert die Website selbst, mit `marked-footnote` und `marked-katex-extension`. Das ist eine Änderung je Website (zuerst BrauCampus), nicht im Plugin; sie wird in der Orbiter-Doku beschrieben. Ein Betrag wie «5 $» darf nicht als Formel gelten.

## Konflikte und Sicherheit

- Vor dem Schreiben wird der Serverstand gelesen. Weicht `updated_at` von `orbiter-stand` ab, wird nichts geschrieben. Die Autorin kann neu laden oder die Serverfassung als zweite Notiz danebenlegen und selbst zusammenführen.
- Ist der Beitrag veröffentlicht, ist die Änderung sofort öffentlich. Vor dem Schreiben kommt eine Rückfrage. Orbiter behält die letzten 20 Fassungen.
- Neue Beiträge sind immer Entwürfe.
- Das Token liegt in `data.json` des Plugins im Vault und kann mitsynchronisiert werden. Das Passwort wird nie gespeichert. Nur `https` (außer `localhost`).
- Fehler beim Upload eines Bildes brechen das Hochschicken ab, bevor der Beitrag geändert wird.

## Aufbau

`packages/obsidian` im Orbiter-Repo, TypeScript, mit esbuild zu `main.js` gebaut.

- `convert`: Server ↔ Notiz, reine Funktionen ohne Obsidian, mit Tests (inklusive Rundlauf: holen → schicken ergibt denselben Text).
- `cite`: Zitate und Quellenliste, reine Funktionen mit Tests.
- `api`: Anmeldung und Aufrufe über Obsidians `requestUrl`.
- `main`: Befehle, Einstellungen, Dialoge.

Prüfung: Unit-Tests für `convert`; Durchlauf gegen einen lokalen Admin mit einer Kopie eines echten Pods, alle Beiträge holen und ohne Änderung vergleichen.

Verteilung zunächst von Hand (Ordner nach `.obsidian/plugins/orbiter/`). Ein eigenes Repo für BRAT oder das Community-Verzeichnis erst, wenn es sich bewährt.

## Meine Festlegungen (bitte prüfen)

- Anmeldung mit Benutzerkonto statt API-Key.
- Änderungen an veröffentlichten Beiträgen sind nach Rückfrage sofort live.
- Keine eigene Zusammenführung bei Konflikten.
- Nur Desktop, Verteilung von Hand.
