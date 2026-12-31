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

test('keyboard: arrows move focus, Enter selects then confirms, Esc skips', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.match(ctl.render(), /data-focused="true"/);
  assert.equal(ctl.handleKey('ArrowUp').index, 0);
  ctl.handleKey('ArrowDown');
  ctl.handleKey('ArrowRight');
  assert.equal(ctl.model.focusIndex, 2);
  assert.equal(ctl.handleKey('Enter').status, 'selected');
  assert.equal(ctl.handleKey('x').status, 'ignored');
  ctl.handleKey('ArrowDown');
  ctl.handleKey('ArrowDown');
  assert.equal(ctl.model.focusIndex, 4);
  assert.equal(ctl.handleKey('Enter').status, 'confirm-replace');
  assert.deepEqual(mon.moves, ['a', 'b', 'c', 'd']);
  ctl.handleKey('ArrowLeft'); // dialog focus: Yes
  assert.equal(ctl.handleKey('Enter').status, 'replaced');
  assert.deepEqual(mon.moves, ['a', 'b', 'e', 'd']);

  const mon2 = makeMon();
  const ctl2 = MoveLearnScreen.createController(mon2, movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl2.handleKey('Escape').status, 'confirm-skip');
  assert.equal(ctl2.handleKey('Escape').status, 'cancelled');
  assert.deepEqual(mon2.pendingMoves, ['e']);
});

test('keyboard: Replace without a selection and Enter on a locked move do not mutate', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  ctl.click('confirm');
  assert.deepEqual(mon.moves, ['a', 'b', 'c', 'd']);
  assert.equal(ctl.click('confirm').status, 'needs-selection');
  ctl.hover(1);
  assert.equal(ctl.handleKey('Enter').status, 'disabled');
});

test('mouse/touch: hover focuses, click selects; invalid target throws', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl.hover(3).index, 3);
  assert.equal(ctl.model.selectedIndex, null);
  assert.equal(ctl.click(3).status, 'selected');
  assert.equal(ctl.click('confirm').status, 'confirm-replace');
  assert.equal(ctl.click('dialog-confirm').status, 'replaced');
  assert.throws(() => ctl.hover(9), /Invalid target/);
  const ctl2 = MoveLearnScreen.createController(makeMon(), movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl2.click('skip').status, 'confirm-skip');
  assert.equal(ctl2.click('dialog-confirm').status, 'skipped');
});

test('gamepad: d-pad navigates, A activates, B skips', () => {
  const { PAD } = MoveLearnScreen;
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  ctl.handleGamepad(PAD.DOWN);
  ctl.handleGamepad(PAD.DOWN);
  assert.equal(ctl.handleGamepad(PAD.A).status, 'selected');
  assert.equal(ctl.handleGamepad(PAD.LEFT).index, 1);
  assert.equal(ctl.handleGamepad(99).status, 'ignored');
  assert.equal(ctl.handleGamepad(PAD.B).status, 'confirm-skip');
  assert.equal(ctl.handleGamepad(PAD.B).status, 'cancelled');
});

test('replace confirmation: prompt names both moves, cancel keeps state, yes replaces', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl.requestReplace().status, 'needs-selection');
  assert.equal(ctl.model.dialog, null);
  ctl.select(2);
  assert.equal(ctl.requestReplace().status, 'confirm-replace');
  const html = ctl.render();
  assert.match(html, /role="alertdialog"/);
  assert.match(html, /Forget Growl and learn Flare Blitz\?/);
  assert.equal(ctl.select(0).status, 'dialog-open');
  assert.equal(ctl.click('skip').status, 'dialog-open');
  assert.equal(ctl.cancelDialog().status, 'cancelled');
  assert.deepEqual(mon.moves, ['a', 'b', 'c', 'd']);
  assert.deepEqual(mon.pendingMoves, ['e']);
  assert.doesNotMatch(ctl.render(), /alertdialog/);
  ctl.requestReplace();
  assert.equal(ctl.acceptDialog().status, 'replaced');
  assert.deepEqual(mon.moves, ['a', 'b', 'e', 'd']);
  assert.throws(() => ctl.acceptDialog(), /No confirmation dialog/);
});

test('skip confirmation: defaults to cancel, yes skips and leaves moves unchanged', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl.requestSkip().status, 'confirm-skip');
  assert.match(ctl.render(), /Skip learning Flare Blitz\?/);
  assert.equal(ctl.handleKey('Enter').status, 'cancelled');
  assert.deepEqual(mon.pendingMoves, ['e']);
  ctl.requestSkip();
  assert.equal(ctl.handleKey('ArrowLeft').index, 0);
  assert.equal(ctl.handleKey('Enter').status, 'skipped');
  assert.deepEqual(mon.moves, ['a', 'b', 'c', 'd']);
  assert.deepEqual(mon.pendingMoves, []);
});

test('accessibility: roles, labels, tabindex and focus style are rendered', () => {
  const ctl = MoveLearnScreen.createController(makeMon(), movesDb, SAMPLE_STAGES[0]);
  ctl.handleKey('ArrowDown');
  const html = ctl.render();
  assert.match(html, /role="group" aria-label="Learn Flare Blitz"/);
  assert.equal((html.match(/role="button"/g) || []).length, 6);
  assert.equal((html.match(/tabindex="0"/g) || []).length, 1);
  assert.match(html, /aria-label="Forget Ember, Fire Special/);
  assert.match(html, /aria-disabled="true"/);
  assert.match(html, /Locked:/);
  assert.match(html, /aria-label="Skip learning Flare Blitz"/);
  assert.match(MoveLearnScreen.FOCUS_CSS, /data-focused/);
});

test('skip leaves moves unchanged; no pending move throws', () => {
  const mon = makeMon();
  const ctl = MoveLearnScreen.createController(mon, movesDb, SAMPLE_STAGES[0]);
  assert.equal(ctl.skip().status, 'skipped');
  assert.deepEqual(mon.moves, ['a', 'b', 'c', 'd']);
  assert.throws(() => MoveLearnScreen.buildModel(mon, movesDb, SAMPLE_STAGES[0]), /No pending/);
});
