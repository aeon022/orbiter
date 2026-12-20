import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mediaIds, toNote, fromNote, mergeData, slugify, warnings, simpleFields, localFiles, fileName } from '../src/convert.ts';

const name = (id: string) => `orbiter-${id}.jpg`;
const none = () => null;
const round = (s: string) => fromNote(toNote(s, name), none);

test('wrapped table becomes HTML and back; a bare one stays bare', () => {
  const s = '::table[<table><tr><td>a</td></tr></table>]\n\n<table><tr><td>b</td></tr></table>';
  assert.ok(toNote(s, name).startsWith('<table><tr>'));
  assert.equal(round(s), s);
  assert.equal(fromNote('<table><tr><td>neu</td></tr></table>', none), '::table[<table><tr><td>neu</td></tr></table>]');
});

test('images, linked images, alignment, files, video and callout survive', () => {
  assert.equal(toNote('![a](/orbiter/media/12){.left}', name), '![[orbiter-12.jpg|a]]{.left}');
  assert.equal(toNote('[![](/orbiter/media/3)](/orbiter/media/3)', name), '[![](../Medien/orbiter-3.jpg)](/orbiter/media/3)');
  for (const s of ['![a](/orbiter/media/12){.left}', '[![](/orbiter/media/3)](/orbiter/media/3)', '![2017](/orbiter/media/4)', '::file[9|x.pdf]', '::video[https://youtu.be/x]\n\n::callout[<b>x</b>]', 'Text $a_1$ [^1]\n\n[^1]: Fuß']) assert.equal(round(s), s);
});

test('local files are listed and mapped to ids', () => {
  const s = '![[foto.png|Alt]] ![x](bild%20a.jpg) ![[orbiter-1.jpg]] ![w](https://x/y.png)\n\n[[plan.pdf|Plan]]';
  assert.deepEqual(localFiles(s), ['foto.png', 'bild a.jpg', 'plan.pdf']);
  assert.equal(fromNote('![[foto.png|Alt]]\n\n[[plan.pdf|Plan]]', () => 'u-1'), '![Alt](/orbiter/media/u-1)\n\n::file[u-1|Plan]');
});

test('merge keeps what the note does not show and mirrors content', () => {
  const remote = { title: 'T', n: 2017, image: '5', rel: { a: 1 }, body: 'alt', content: 'alt' };
  const schema = { image: { type: 'media' }, title: { type: 'string' } };
  assert.deepEqual(Object.keys(simpleFields(remote, schema)), ['title', 'n']);
  assert.deepEqual(mergeData(remote, { title: 'T', n: '2017', image: '9', 'orbiter-slug': 'x' }, 'alt', schema), remote);
  const changed = mergeData(remote, { title: 'Neu' }, 'neu', schema);
  assert.deepEqual([changed.title, changed.body, changed.content, changed.image], ['Neu', 'neu', 'neu', '5']);
});

test('slug and warnings', () => {
  assert.equal(slugify('Über Žatec!'), 'ueber-zatec');
  assert.equal(warnings('![[a.png]] [[Andere Notiz]]').length, 2);
  assert.deepEqual(warnings('![[a.png|Alt]] [[orbiter-1.pdf|x]]\n\n[[orbiter-2.pdf|y]]').filter((w) => w.startsWith('Bild')), []);
});

test('vault names come from the original file name and stay unique', () => {
  assert.equal(fileName('Ceske Pivo (1).jpeg', '2838', 'jpg', new Set()), 'Ceske_Pivo_1.jpg');
  assert.equal(fileName('a.png', '2838', 'png', new Set(['a.png'])), 'a-2838.png');
});

test('a bare media id (Lander) is an image reference too', () => {
  const id = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
  assert.deepEqual(mediaIds(`![A](${id})`), [id]);
  assert.equal(toNote(`![A](${id})`, () => 'a.png'), '![[a.png|A]]');
});
