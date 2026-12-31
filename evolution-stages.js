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

// Evolution-stage config and data-driven creature header builder.
// A stage is { name, type, role, minLv, maxLv }; maxLv may be null (open-ended).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.EvolutionStages = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Illustrative fixtures; real species data should supply its own chain.
  const SAMPLE_STAGES = [
    { name: "Embercub", type: "Fire", role: "Starter", minLv: 1, maxLv: 15 },
    { name: "Cinderfox", type: "Fire", role: "Skirmisher", minLv: 16, maxLv: 31 },
    { name: "Solflare", type: "Fire", role: "Apex", minLv: 32, maxLv: null }
  ];

  function validateStage(stage) {
    if (!stage || typeof stage.name !== "string" || !stage.name) throw new Error("Invalid stage: name is required");
    if (typeof stage.type !== "string" || !stage.type) throw new Error(`Invalid stage ${stage.name}: type is required`);
    if (typeof stage.role !== "string" || !stage.role) throw new Error(`Invalid stage ${stage.name}: role is required`);
    if (!Number.isInteger(stage.minLv) || stage.minLv < 1) throw new Error(`Invalid stage ${stage.name}: minLv must be an integer >= 1`);
    if (stage.maxLv !== null && (!Number.isInteger(stage.maxLv) || stage.maxLv < stage.minLv)) {
      throw new Error(`Invalid stage ${stage.name}: maxLv must be null or an integer >= minLv`);
    }
    return stage;
  }

  function formatLevelRange(stage) {
    return stage.maxLv === null ? `Lv ${stage.minLv}+` : `Lv ${stage.minLv}-${stage.maxLv}`;
  }

  // Returns "Name | Type | Role | Lv a-b". Throws on an invalid stage.
  function buildHeader(stage, separator) {
    validateStage(stage);
    const sep = separator === undefined ? " | " : separator;
    return [stage.name, stage.type, stage.role, formatLevelRange(stage)].join(sep);
  }

  // Find the stage whose level range contains lv.
  function stageForLevel(stages, lv) {
    if (!Number.isInteger(lv) || lv < 1) throw new Error(`Invalid level: ${lv}`);
    return stages.find((s) => lv >= s.minLv && (s.maxLv === null || lv <= s.maxLv)) || null;
  }

  return { SAMPLE_STAGES, validateStage, formatLevelRange, buildHeader, stageForLevel };
});
