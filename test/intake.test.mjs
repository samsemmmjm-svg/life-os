import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const skip = process.features.typescript ? false : 'Node without TypeScript type stripping';

const query = (params) => `?${new URLSearchParams(params).toString()}`;

test('a shared note keeps the sentence, the body and the link', {skip}, async () => {
  const {readIntake} = await import('../src/intake.ts');

  const intake = readIntake(query({quick: 'note', title: 'فكرة', text: 'سطر أول\nسطر ثانٍ', url: 'https://example.com/a'}));
  assert.equal(intake.kind, 'note');
  assert.equal(intake.title, 'فكرة');
  assert.equal(intake.body, 'سطر أول\nسطر ثانٍ\n\nhttps://example.com/a');
});

test('a shared note with no title still arrives with its text', {skip}, async () => {
  const {readIntake} = await import('../src/intake.ts');

  const intake = readIntake(query({quick: 'note', text: '  اقتطاع من متصفح  '}));
  assert.equal(intake.kind, 'note');
  assert.equal(intake.title, '');
  assert.equal(intake.body, 'اقتطاع من متصفح', 'surrounding space is trimmed, the content stays');
});

test('a shared task becomes one title line, never a paragraph', {skip}, async () => {
  const {readIntake} = await import('../src/intake.ts');

  const intake = readIntake(query({quick: 'task', text: '\n  اتصل بالبنك\nثم راجع الفاتورة'}));
  assert.equal(intake.kind, 'task');
  assert.equal(intake.title, 'اتصل بالبنك');
  assert.equal(intake.body, '');
});

test('shared text is clamped to the limits the editor and the API enforce', {skip}, async () => {
  const {intakeLimits, readIntake} = await import('../src/intake.ts');

  const long = readIntake(query({quick: 'note', title: 'x'.repeat(400), text: 'y'.repeat(20_000)}));
  assert.equal(long.title.length, intakeLimits.title);
  assert.equal(long.body.length, intakeLimits.body);

  const task = readIntake(query({quick: 'task', text: 'z'.repeat(500)}));
  assert.equal(task.title.length, intakeLimits.title);
});

test('the shortcut names land on the right screen', {skip}, async () => {
  const {readIntake} = await import('../src/intake.ts');

  assert.equal(readIntake('?quick=focus').kind, 'focus');
  assert.equal(readIntake('?quick=note').kind, 'note');
  assert.equal(readIntake('?quick=task').kind, 'task');
  assert.equal(readIntake('?quick=TASK').kind, 'task', 'the value is matched case-insensitively');
});

test('a link that is not an intake opens nothing', {skip}, async () => {
  const {readIntake} = await import('../src/intake.ts');

  for (const search of ['', '?', '?quick=', '?quick=unknown', '?title=سلام', '?utm_source=x']) {
    assert.deepEqual(readIntake(search), {kind: null, title: '', body: ''}, `"${search}" must not open an editor`);
  }
});

test('the address bar is cleaned so a reload does not reopen the editor', {skip}, async () => {
  const {stripIntake} = await import('../src/intake.ts');

  assert.equal(stripIntake('https://masar.local/?quick=note&title=x&text=y&url=z'), '/');
  assert.equal(stripIntake('https://masar.local/?quick=focus#focus'), '/#focus', 'the page hash survives');
  assert.equal(stripIntake('https://masar.local/?quick=note&ref=abc'), '/?ref=abc', 'unrelated parameters survive');
  assert.equal(stripIntake('https://masar.local/'), '/');
  assert.equal(stripIntake('not a url'), 'not a url', 'a broken address is returned untouched');
});

test('the manifest advertises a share target and shortcuts the app can open', {skip}, async () => {
  const {readIntake} = await import('../src/intake.ts');
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));

  assert.equal(manifest.share_target.action, '/', 'the share target must land on the app, not a sub-path');
  assert.equal(manifest.share_target.method, 'GET', 'GET keeps the share working with no server round trip');
  assert.deepEqual(Object.keys(manifest.share_target.params).sort(), ['text', 'title', 'url']);

  assert.ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length > 0, 'at least one shortcut');
  assert.ok(manifest.shortcuts.length <= 4, 'launchers show at most four shortcuts');
  const kinds = manifest.shortcuts.map((shortcut) => readIntake(new URL(shortcut.url, 'https://masar.local').search).kind);
  assert.deepEqual(kinds, ['note', 'task', 'focus'], 'every shortcut opens a screen the app understands');
  for (const shortcut of manifest.shortcuts) {
    assert.ok(shortcut.name && shortcut.short_name && shortcut.url);
    assert.ok(shortcut.icons?.length > 0, `${shortcut.name} needs an icon list for the launcher`);
  }
});
