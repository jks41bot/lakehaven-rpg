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
const MoveLearnScreen = require('../move-learn-screen.js');
const { SAMPLE_STAGES } = require('../evolution-stages.js');

const movesDb = {
  a: { name: 'Ember', type: 'Fire', category: 'Special', power: 40, accuracy: 100, pp: 25, description: 'A small flame.' },
  b: { name: 'Scratch', type: 'Normal', category: 'Physical', power: 40, accuracy: 100, pp: 35, description: 'Claws <attack>.', nonForgettable: true },
  c: { name: 'Growl', type: 'Normal', category: 'Status', accuracy: 100, pp: 40, description: 'Lowers attack.' },
  d: { name: 'Smoke', type: 'Fire', category: 'Status', accuracy: 100, pp: 20, description: 'Hides.' },
  e: { name: 'Flare Blitz', type: 'Fire', category: 'Physical', power: 120, accuracy: 100, pp: 15, description: 'A charge.' }
};

function makeMon() {
  return { lv: 7, moves: ['a', 'b', 'c', 'd'], pp: { a: 20, b: 35, c: 40, d: 20 }, pendingMoves: ['e'] };
}

test('renders header, 4 current moves and the new move with all fields', () => {
  const ctl = MoveLearnScreen.createController(makeMon(), movesDb, SAMPLE_STAGES[0]);
  const html = ctl.render();
  assert.match(html, /Embercub \| Fire \| Starter \| Lv 1-15/);
  assert.equal((html.match(/data-slot="\d"/g) || []).length, 4);
  assert.match(html, /data-slot="new"/);
  for (const text of ['Flare Blitz', 'Fire', 'Physical', 'Power 120', 'Acc 100', 'PP 15/15', 'A charge.']) {
    assert.ok(html.includes(text), `missing ${text}`);
  }
  assert.match(html, /PP 20\/25/);
  assert.match(html, /Power -/);
  assert.match(html, /Claws &lt;attack&gt;\./);
});

test('replace flow: select, confirm replaces the move', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.throws(() => ctl.confirm(), /replaceIndex/);
  assert.equal(ctl.select(2).status, 'selected');
  assert.match(ctl.render(), /data-slot="2" data-selected="true"/);
  const res = ctl.confirm();
  assert.equal(res.status, 'replaced');
  assert.equal(res.forgotten, 'c');
  assert.deepEqual(mon.moves, ['a', 'b', 'e', 'd']);
  assert.deepEqual(mon.pendingMoves, []);
});

test('non-forgettable moves are disabled and cannot be selected', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.match(ctl.render(), /data-slot="1" data-disabled="true"/);
  assert.equal(ctl.select(1).status, 'disabled');
  assert.equal(ctl.model.selectedIndex, null);
  assert.throws(() => ctl.select(9), /Invalid move slot/);
});

test('skip leaves moves unchanged; no pending move throws', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl.skip().status, 'skipped');
  assert.deepEqual(mon.moves, ['a', 'b', 'c', 'd']);
  assert.throws(() => MoveLearnScreen.buildModel(mon, movesDb, SAMPLE_STAGES[0]), /No pending/);
});
