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
const { SAMPLE_STAGES, buildHeader, formatLevelRange, stageForLevel, validateStage } =
  require('../evolution-stages.js');

test('builds headers from stage data', () => {
  assert.equal(buildHeader(SAMPLE_STAGES[0]), 'Embercub | Fire | Starter | Lv 1-15');
  assert.equal(buildHeader(SAMPLE_STAGES[1]), 'Cinderfox | Fire | Skirmisher | Lv 16-31');
  assert.equal(buildHeader(SAMPLE_STAGES[2], ' / '), 'Solflare / Fire / Apex / Lv 32+');
});

test('formats open-ended and bounded level ranges', () => {
  assert.equal(formatLevelRange({ minLv: 5, maxLv: null }), 'Lv 5+');
  assert.equal(formatLevelRange({ minLv: 5, maxLv: 9 }), 'Lv 5-9');
});

test('stageForLevel picks the stage containing the level', () => {
  assert.equal(stageForLevel(SAMPLE_STAGES, 1).name, 'Embercub');
  assert.equal(stageForLevel(SAMPLE_STAGES, 16).name, 'Cinderfox');
  assert.equal(stageForLevel(SAMPLE_STAGES, 99).name, 'Solflare');
  assert.equal(stageForLevel([SAMPLE_STAGES[0]], 20), null);
  assert.throws(() => stageForLevel(SAMPLE_STAGES, 0), /Invalid level/);
});

test('invalid stages throw', () => {
  assert.throws(() => buildHeader({ name: '', type: 'Fire', role: 'x', minLv: 1, maxLv: null }), /name/);
  assert.throws(() => validateStage({ name: 'A', type: 'Fire', role: 'x', minLv: 0, maxLv: null }), /minLv/);
  assert.throws(() => validateStage({ name: 'A', type: 'Fire', role: 'x', minLv: 5, maxLv: 3 }), /maxLv/);
  assert.throws(() => validateStage({ name: 'A', type: 'Fire', minLv: 1, maxLv: null }), /role/);
});
