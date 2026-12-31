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

// Move-learning rules: auto-learn while a spirit knows fewer than 4 moves,
// otherwise queue the move in `mon.pendingMoves` (persisted with the save) and
// resolve the queue one entry at a time with learn / replace / skip.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MoveLearn = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const MAX_MOVES = 4;
  const DEFAULT_MAX_PP = 10;

  // Reset the PP of a freshly learned move to its maximum.
  function resetPP(mon, moveId, movesDb) {
    if (!mon.pp) mon.pp = {};
    const def = movesDb && movesDb[moveId];
    mon.pp[moveId] = (def && def.pp) || DEFAULT_MAX_PP;
  }

  // Moves flagged `nonForgettable` in the moves db can never be replaced.
  function forgetLock(moveId, movesDb) {
    const def = movesDb && movesDb[moveId];
    if (def && def.nonForgettable) {
      return { disabled: true, reason: `${moveId} cannot be forgotten.` };
    }
    return { disabled: false, reason: null };
  }

  // Forget choices for the UI: one entry per known move, with a disabled
  // state and explanation for non-forgettable moves.
  function getForgetOptions(mon, movesDb) {
    return mon.moves.map((moveId, index) => ({ index, moveId, ...forgetLock(moveId, movesDb) }));
  }

  // Learn every species move unlocked at mon.lv. Moves that fit are learned
  // immediately; the rest are appended to mon.pendingMoves in unlock order.
  function enqueueNewMoves(mon, species, movesDb) {
    if (!mon.pendingMoves) mon.pendingMoves = [];
    const learned = [];
    const queued = [];
    species.moves.forEach((moveId, i) => {
      if (species.unlockLv[i] > mon.lv) return;
      if (mon.moves.includes(moveId) || mon.pendingMoves.includes(moveId)) return;
      if (mon.moves.length < MAX_MOVES && mon.pendingMoves.length === 0) {
        mon.moves.push(moveId);
        resetPP(mon, moveId, movesDb);
        learned.push(moveId);
      } else {
        mon.pendingMoves.push(moveId);
        queued.push(moveId);
      }
    });
    return { learned, queued };
  }

  // Resolve the head of the pending queue.
  //   action "skip":  drop the entry without learning.
  //   action "learn": learn it; when the move list is full, opts.replaceIndex
  //                   must name the move to forget.
  // Invalid input throws before anything is mutated.
  function resolvePending(mon, action, opts, movesDb) {
    const pending = mon.pendingMoves;
    if (!pending || pending.length === 0) return { status: "empty" };
    const moveId = pending[0];

    if (mon.moves.includes(moveId)) {
      pending.shift();
      return { status: "already-known", moveId };
    }
    if (action === "skip") {
      pending.shift();
      return { status: "skipped", moveId };
    }
    if (action !== "learn") throw new Error(`Unknown move-learn action: ${action}`);

    if (mon.moves.length < MAX_MOVES) {
      mon.moves.push(moveId);
      resetPP(mon, moveId, movesDb);
      pending.shift();
      return { status: "learned", moveId };
    }

    const idx = opts && opts.replaceIndex;
    if (!Number.isInteger(idx) || idx < 0 || idx >= mon.moves.length) {
      throw new Error("Invalid replaceIndex: a move to forget is required when knowing 4 moves");
    }
    const forgotten = mon.moves[idx];
    const lock = forgetLock(forgotten, movesDb);
    if (lock.disabled) {
      return { status: "disabled", moveId, forgotten, reason: lock.reason };
    }
    mon.moves[idx] = moveId;
    if (mon.pp) delete mon.pp[forgotten];
    resetPP(mon, moveId, movesDb);
    pending.shift();
    return { status: "replaced", moveId, forgotten };
  }

  return { MAX_MOVES, DEFAULT_MAX_PP, resetPP, forgetLock, getForgetOptions, enqueueNewMoves, resolvePending };
});
