import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';

const skillFile = new URL('../.agents/skills/find-skills/SKILL.md', import.meta.url);
// نسخة مختبَرة ومقروءة مرة واحدة. أي تغيير هنا يعني تحديثًا مقصودًا للمهارة،
// ويجب أن يمرّ بمراجعة لا أن ينزلق مع `npx skills update`.
const PINNED = 'c00eeea0e13e74fe4a9d84ba0a8542205a1b736d65f13134fe1a6647eb14976f';

test('the vendored find-skills file is exactly the version we reviewed', () => {
  const digest = createHash('sha256').update(readFileSync(skillFile)).digest('hex');
  assert.equal(digest, PINNED, 'the skill changed: review it, then update PINNED deliberately');
});

test('the lock still pins the reviewed source', () => {
  const lock = JSON.parse(readFileSync(new URL('../skills-lock.json', import.meta.url), 'utf8'));

  assert.equal(lock.skills['find-skills'].source, 'vercel-labs/skills');
  assert.equal(lock.skills['find-skills'].commit, '2e23a462e251c5a93cb136196e6b01be07e3e748');
});

test('no second copy of the skill is left to drift', () => {
  for (const path of ['../agent/skills/find-skills/SKILL.md', '../.claude/skills/find-skills']) {
    assert.equal(existsSync(new URL(path, import.meta.url)), false, `${path}: the installer's extra copy must stay out of the tree`);
  }
});

test('agents are told when to read the skill, and that installs need consent', () => {
  const guide = readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8');

  assert.match(guide, /\.agents\/skills\/<name>\/SKILL\.md/, 'the agent needs the exact path to read');
  assert.match(guide, /لا يوجد في بيئة Arena تحميل تلقائي/, 'no discovery is promised where none exists');
  assert.match(guide, /لا تثبيت مهارة جديدة دون موافقة صريحة/, 'installing without consent must be forbidden');
});
