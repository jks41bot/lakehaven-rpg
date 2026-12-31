/**
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { enqueueNewMoves, resolvePending, getForgetOptions, DEFAULT_MAX_PP } = require('../move-learn.js');

const species = {
  moves: ['a', 'b', 'c', 'd', 'e', 'f'],
  unlockLv: [1, 1, 3, 5, 7, 9]
};
const movesDb = { e: { pp: 7 } };

function mon(lv, moves) {
  return { lv, moves: [...moves] };
}

test('auto-learns when fewer than 4 moves and resets PP', () => {
  const m = mon(3, ['a', 'b']);
  m.pp = { a: 1 };
  const res = enqueueNewMoves(m, species, movesDb);
  assert.deepEqual(res.learned, ['c']);
  assert.deepEqual(res.queued, []);
  assert.deepEqual(m.moves, ['a', 'b', 'c']);
  assert.equal(m.pp.c, DEFAULT_MAX_PP);
  assert.deepEqual(m.pendingMoves, []);
});

test('queues moves in order when the move list is full', () => {
  const m = mon(9, ['a', 'b', 'c', 'd']);
  const res = enqueueNewMoves(m, species, movesDb);
  assert.deepEqual(res.queued, ['e', 'f']);
  assert.deepEqual(m.pendingMoves, ['e', 'f']);
  // Re-running does not duplicate entries.
  enqueueNewMoves(m, species, movesDb);
  assert.deepEqual(m.pendingMoves, ['e', 'f']);
});

test('replace forgets the chosen move, resets PP, and removes the head entry', () => {
  const m = mon(7, ['a', 'b', 'c', 'd']);
  m.pp = { b: 3 };
  enqueueNewMoves(m, species, movesDb);
  const res = resolvePending(m, 'learn', { replaceIndex: 1 }, movesDb);
  assert.equal(res.status, 'replaced');
  assert.equal(res.forgotten, 'b');
  assert.deepEqual(m.moves, ['a', 'e', 'c', 'd']);
  assert.equal(m.pp.e, 7);
  assert.equal('b' in m.pp, false);
  assert.deepEqual(m.pendingMoves, []);
});

test('replace without a valid index throws and keeps the queue intact', () => {
  const m = mon(7, ['a', 'b', 'c', 'd']);
  enqueueNewMoves(m, species, movesDb);
  assert.throws(() => resolvePending(m, 'learn', {}, movesDb), /replaceIndex/);
  assert.throws(() => resolvePending(m, 'learn', { replaceIndex: 4 }, movesDb), /replaceIndex/);
  assert.deepEqual(m.pendingMoves, ['e']);
  assert.deepEqual(m.moves, ['a', 'b', 'c', 'd']);
});

test('skip removes the entry without changing moves', () => {
  const m = mon(7, ['a', 'b', 'c', 'd']);
  enqueueNewMoves(m, species, movesDb);
  assert.equal(resolvePending(m, 'skip', null, movesDb).status, 'skipped');
  assert.deepEqual(m.moves, ['a', 'b', 'c', 'd']);
  assert.deepEqual(m.pendingMoves, []);
});

test('queue resolves sequentially and survives a JSON save round-trip', () => {
  const m = mon(9, ['a', 'b', 'c', 'd']);
  enqueueNewMoves(m, species, movesDb);
  assert.deepEqual(m.pendingMoves, ['e', 'f']);

  resolvePending(m, 'learn', { replaceIndex: 0 }, movesDb);
  const reloaded = JSON.parse(JSON.stringify(m));
  assert.deepEqual(reloaded.pendingMoves, ['f']);

  assert.equal(resolvePending(reloaded, 'skip', null, movesDb).status, 'skipped');
  assert.deepEqual(reloaded.pendingMoves, []);
  assert.equal(resolvePending(reloaded, 'skip', null, movesDb).status, 'empty');
});

test('non-forgettable moves are disabled and cannot be replaced', () => {
  const db = { ...movesDb, b: { nonForgettable: true } };
  const m = mon(7, ['a', 'b', 'c', 'd']);
  m.pp = { b: 3 };
  enqueueNewMoves(m, species, db);

  const opts = getForgetOptions(m, db);
  assert.equal(opts[1].disabled, true);
  assert.match(opts[1].reason, /cannot be forgotten/);
  assert.equal(opts[0].disabled, false);

  const res = resolvePending(m, 'learn', { replaceIndex: 1 }, db);
  assert.equal(res.status, 'disabled');
  assert.match(res.reason, /cannot be forgotten/);
  assert.deepEqual(m.moves, ['a', 'b', 'c', 'd']);
  assert.deepEqual(m.pendingMoves, ['e']);
  assert.equal(m.pp.b, 3);

  assert.equal(resolvePending(m, 'learn', { replaceIndex: 0 }, db).status, 'replaced');
});

test('learn with a free slot appends; unknown action throws', () => {
  const m = mon(7, ['a', 'b', 'c', 'd']);
  enqueueNewMoves(m, species, movesDb);
  m.moves.pop();
  assert.equal(resolvePending(m, 'learn', null, movesDb).status, 'learned');
  assert.deepEqual(m.moves, ['a', 'b', 'c', 'e']);

  const n = mon(9, ['a', 'b', 'c', 'd']);
  enqueueNewMoves(n, species, movesDb);
  assert.throws(() => resolvePending(n, 'bogus', null, movesDb), /Unknown/);
});
