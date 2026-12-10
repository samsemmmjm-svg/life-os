import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const page = (name) => readFileSync(new URL(`../src/${name}.tsx`, import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

// Pages re-render on their props only. If the memo wrapper disappears, a clock
// tick or a notice costs a full page reconcile again — silently.
test('every page is memoized', () => {
  for (const name of ['Dashboard', 'Tasks', 'Notes', 'Habits', 'Focus', 'Stats']) {
    const source = page(name);
    assert.match(source, new RegExp(`function ${name}View\\(`), `${name} must keep a plain view component`);
    assert.match(source, new RegExp(`export const ${name} = memo\\(${name}View\\);`), `${name} must stay memoized`);
    assert.doesNotMatch(source, new RegExp(`export function ${name}\\(`), `${name} must not be exported unmemoized`);
  }
});

test('the app hands memoized pages stable callbacks', () => {
  for (const prop of ['toggle={toggleTask}', 'track={trackToday}', 'onNewTask={newTask}', 'onNewNote={newNote}',
    'onStartFocus={startFocus}', 'saveNote={noteMutation.save}', 'onEvening={openEvening}', 'onExport={exportNow}', 'onSync={syncNow}']) {
    assert.ok(app.includes(prop), `App must pass ${prop}; an inline arrow re-renders the page on every tick`);
  }
  assert.match(app, /const latest = useRef\(\{data, date, timer, t, locale\}\)/, 'stable callbacks read fresh values through the ref');
});
