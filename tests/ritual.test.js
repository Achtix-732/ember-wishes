import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/state.js';

const filled = () => Array.from({ length: 13 }, (_, i) => `คำขอ ${i + 1}`).reduce(R.add, R.blank());
const day = (n) => new Date(Date.UTC(2026, 11, 25 + n)).toISOString().slice(0, 10);

test('thirteen wishes fill the jar and no more fit', () => {
  const s = filled();
  assert.equal(s.wishes.length, 13);
  assert.equal(R.add(s, 'อีกใบ'), s);
  assert.deepEqual([...s.order].sort((a, b) => a - b), s.wishes.map((_, i) => i));
  assert.equal(R.add(R.blank(), '  \n ').wishes.length, 0);
  assert.equal(R.undo(s), s, 'a full jar is sealed');
});

test('undo hands the latest wish back as a draft', () => {
  const s = R.undo(R.add(R.add(R.blank(), 'หนึ่ง'), 'สอง'));
  assert.deepEqual([s.wishes, s.draft], [['หนึ่ง'], 'สอง']);
});

test('one letter a night, twelve nights, then the last is kept', () => {
  let s = filled();
  for (let n = 0; n < 12; n++) {
    const r = R.burnOne(s, day(n));
    assert.ok(r.i >= 0);
    s = r.state;
    assert.equal(R.burnOne(s, day(n)).i, -1, 'never twice in one night');
  }
  assert.equal(R.phase(s), 'reveal');
  assert.equal(R.last(s), s.order[12]);
  assert.equal(R.burnOne(s, day(12)).i, -1);
});

test('nothing burns before the jar is full', () => assert.equal(R.burnOne(R.add(R.blank(), 'หนึ่ง'), day(0)).i, -1));

test('the night turns at midnight in Thailand', () => {
  assert.equal(R.today(new Date('2026-12-25T16:59:59Z')), '2026-12-25');
  assert.equal(R.today(new Date('2026-12-25T17:00:00Z')), '2026-12-26');
});

test('storage round-trips, and damage is refused rather than guessed', () => {
  const s = R.burnOne(filled(), day(0)).state;
  assert.deepEqual(R.parse(JSON.stringify(s)), s);
  for (const bad of ['', '{', 'null', '{"v":9}', JSON.stringify({ ...s, burned: [s.burned[0], s.burned[0]] }), JSON.stringify({ ...s, wishes: ['x'] })]) assert.equal(R.parse(bad), null);
  assert.equal(R.parse(JSON.stringify({ ...s, order: [1] })).order.length, 13);
});

test('a real shake counts, a single bump or a slow tilt does not', () => {
  const run = (list) => { const f = R.shaker(); return list.some(([v, t]) => f(v, 0, 0, t)); };
  assert.equal(run([[9.8, 0], [30, 100], [9, 200], [32, 300], [8, 400]]), true);
  assert.equal(run([[20, 0], [-20, 100], [20, 200], [-20, 300], [20, 400]]), true);
  assert.equal(run([[9.8, 0], [30, 100], [10, 200], [10, 300]]), false);
  assert.equal(run([[9.8, 0], [30, 1000], [9, 2000], [31, 3000], [9, 4000]]), false);
});
