import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LocalDraftStore } from '../admin/local-drafts.mjs';
import { update } from '../admin/validation.mjs';

const values = new Map();
const storage = {
  get length() { return values.size; },
  key(index) { return [...values.keys()][index] ?? null; },
  getItem(key) { return values.get(key) ?? null; },
  setItem(key, value) { values.set(key, value); },
  removeItem(key) { values.delete(key); }
};
const original = JSON.parse(fs.readFileSync(new URL('../data/admin-v2.json', import.meta.url)));
const record = original.horses[0];
const draft = {
  id: 'tab-a-draft', collection: 'horses',
  record: { ...record, presentation: 'Osparad text\nmed åäö och radbrytning' },
  baseRecord: structuredClone(record), updatedAt: 1
};
const first = new LocalDraftStore('codex-admin-v2:user-a', storage);
first.write(draft);
const reloaded = new LocalDraftStore('codex-admin-v2:user-a', storage);
assert.deepEqual(reloaded.list()[0], draft);
assert.equal(new LocalDraftStore('main:user-a', storage).list().length, 0);
assert.equal(new LocalDraftStore('codex-admin-v2:user-b', storage).list().length, 0);

const other = original.horses[1];
const changedOther = update(original, {
  collection: 'horses', record: { ...other, presentation: 'En annan post ändrades' }, baseRecord: other
});
const restored = reloaded.list()[0];
const saved = update(changedOther, { ...restored, revision: original.revision });
assert.equal(saved.horses[0].presentation, draft.record.presentation);
assert.equal(saved.horses[1].presentation, 'En annan post ändrades');

assert.throws(() => update(saved, restored), error => error.status === 409);
assert.equal(reloaded.list()[0].record.presentation, draft.record.presentation);

first.write({ ...draft, id: 'tab-b-draft', updatedAt: 2 });
reloaded.remove(draft.id);
assert.equal(first.list().length, 1);
assert.equal(first.list()[0].id, 'tab-b-draft');
storage.setItem(first.prefix + 'broken', '{invalid');
assert.equal(first.list().length, 1);
assert.throws(() => new LocalDraftStore('blocked', null).write(draft));
assert.deepEqual(new LocalDraftStore('blocked', null).list(), []);
console.log('Local drafts survive reload, retain conflict protection and stay isolated by account and branch.');
