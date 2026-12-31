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

// MoveLearnScreen: layout for the move-learn prompt. Shows the creature header,
// the 4 current moves and the new move (name, type, category, power, accuracy,
// PP, description). Rendering is a pure model -> HTML string step so it can be
// tested without a DOM. Load move-learn.js and evolution-stages.js first in the
// browser (`<script src>`).
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./move-learn.js"), require("./evolution-stages.js"));
  } else {
    root.MoveLearnScreen = factory(root.MoveLearn, root.EvolutionStages);
  }
})(typeof self !== "undefined" ? self : this, function (MoveLearn, EvolutionStages) {
  "use strict";

  const DASH = "-";

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function statOrDash(v) {
    return v === undefined || v === null ? DASH : v;
  }

  // Card data for one move. Missing db entries fall back to dashes.
  function moveCard(moveId, movesDb, mon) {
    const def = (movesDb && movesDb[moveId]) || {};
    const maxPp = def.pp || MoveLearn.DEFAULT_MAX_PP;
    const curPp = mon && mon.pp && mon.pp[moveId] !== undefined ? mon.pp[moveId] : maxPp;
    return {
      id: moveId,
      name: def.name || moveId,
      type: statOrDash(def.type),
      category: statOrDash(def.category),
      power: statOrDash(def.power),
      accuracy: statOrDash(def.accuracy),
      pp: `${curPp}/${maxPp}`,
      description: def.description || ""
    };
  }

  // Build the screen model for the head of mon.pendingMoves.
  // `stage` is an evolution stage (see evolution-stages.js) for the header.
  function buildModel(mon, movesDb, stage) {
    if (!mon.pendingMoves || mon.pendingMoves.length === 0) throw new Error("No pending move to learn");
    const forget = MoveLearn.getForgetOptions(mon, movesDb);
    return {
      header: EvolutionStages.buildHeader(stage),
      moves: mon.moves.map((id, i) => ({ ...moveCard(id, movesDb, mon), disabled: forget[i].disabled, reason: forget[i].reason })),
      newMove: moveCard(mon.pendingMoves[0], movesDb, null),
      selectedIndex: null
    };
  }

  function renderCard(card, attrs, extra) {
    return `<div class="move-card" ${attrs}>` +
      `<div class="move-name">${escapeHtml(card.name)}</div>` +
      `<div class="move-meta"><span class="move-type">${escapeHtml(card.type)}</span> ` +
      `<span class="move-category">${escapeHtml(card.category)}</span></div>` +
      `<div class="move-stats">` +
      `<span class="move-power">Power ${escapeHtml(card.power)}</span> ` +
      `<span class="move-accuracy">Acc ${escapeHtml(card.accuracy)}</span> ` +
      `<span class="move-pp">PP ${escapeHtml(card.pp)}</span></div>` +
      `<div class="move-desc">${escapeHtml(card.description)}</div>${extra || ""}</div>`;
  }

  function renderHtml(model) {
    const current = model.moves.map((card, i) => {
      const selected = model.selectedIndex === i;
      const attrs = `data-slot="${i}"${card.disabled ? ' data-disabled="true"' : ""}${selected ? ' data-selected="true"' : ""}`;
      const note = card.disabled ? `<div class="move-lock">${escapeHtml(card.reason)}</div>` : "";
      return renderCard(card, attrs, note);
    }).join("");
    return `<div class="move-learn-screen">` +
      `<div class="creature-header">${escapeHtml(model.header)}</div>` +
      `<div class="move-new"><h3>Learn</h3>${renderCard(model.newMove, 'data-slot="new"')}</div>` +
      `<div class="move-current"><h3>Forget</h3>${current}</div>` +
      `<div class="move-actions"><button data-action="confirm">Replace</button> <button data-action="skip">Skip</button></div>` +
      `</div>`;
  }

  // Interaction controller: select a move to forget, then confirm or skip.
  function createController(mon, movesDb, stage) {
    const model = buildModel(mon, movesDb, stage);
    return {
      model,
      render: () => renderHtml(model),
      select(index) {
        if (!Number.isInteger(index) || index < 0 || index >= model.moves.length) throw new Error("Invalid move slot");
        if (model.moves[index].disabled) return { status: "disabled", reason: model.moves[index].reason };
        model.selectedIndex = index;
        return { status: "selected", index };
      },
      confirm() {
        if (model.selectedIndex === null) throw new Error("Invalid replaceIndex: select a move to forget first");
        return MoveLearn.resolvePending(mon, "learn", { replaceIndex: model.selectedIndex }, movesDb);
      },
      skip() {
        return MoveLearn.resolvePending(mon, "skip", null, movesDb);
      }
    };
  }

  return { buildModel, renderHtml, createController, escapeHtml };
});
