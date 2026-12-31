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
      selectedIndex: null,
      focusIndex: 0,
      dialog: null
    };
  }

  // Visible focus style for the screen; include in the page stylesheet.
  const FOCUS_CSS = ".move-learn-screen [data-focused=\"true\"]{outline:3px solid #ffd54a;outline-offset:2px}" +
    ".move-learn-screen [data-selected=\"true\"]{background:rgba(255,213,74,.2)}" +
    ".move-learn-screen [data-disabled=\"true\"]{opacity:.5}";

  // Gamepad button indices (standard mapping).
  const PAD = { A: 0, B: 1, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

  function targetLabel(model, i) {
    const n = model.moves.length;
    if (i === n) return "Replace the selected move with " + model.newMove.name;
    if (i === n + 1) return "Skip learning " + model.newMove.name;
    const c = model.moves[i];
    return `Forget ${c.name}, ${c.type} ${c.category}, power ${c.power}, accuracy ${c.accuracy}, PP ${c.pp}` +
      (c.disabled ? `. Locked: ${c.reason}` : "");
  }

  function a11yAttrs(model, i) {
    const focused = model.focusIndex === i;
    const extra = i < model.moves.length
      ? ` aria-disabled="${model.moves[i].disabled ? "true" : "false"}" aria-pressed="${model.selectedIndex === i ? "true" : "false"}"`
      : "";
    return ` role="button" tabindex="${focused ? 0 : -1}" aria-label="${escapeHtml(targetLabel(model, i))}"` +
      `${focused ? ' data-focused="true"' : ""}${extra}`;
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
      const attrs = `data-slot="${i}"${card.disabled ? ' data-disabled="true"' : ""}${selected ? ' data-selected="true"' : ""}${a11yAttrs(model, i)}`;
      const note = card.disabled ? `<div class="move-lock">${escapeHtml(card.reason)}</div>` : "";
      return renderCard(card, attrs, note);
    }).join("");
    const n = model.moves.length;
    return `<div class="move-learn-screen" role="group" aria-label="Learn ${escapeHtml(model.newMove.name)}">` +
      `<div class="creature-header">${escapeHtml(model.header)}</div>` +
      `<div class="move-new"><h3>Learn</h3>${renderCard(model.newMove, 'data-slot="new"')}</div>` +
      `<div class="move-current"><h3>Forget</h3>${current}</div>` +
      `<div class="move-actions"><button data-action="confirm"${a11yAttrs(model, n)}>Replace</button> <button data-action="skip"${a11yAttrs(model, n + 1)}>Skip</button></div>` +
      renderDialog(model) +
      `</div>`;
  }

  function renderDialog(model) {
    const d = model.dialog;
    if (!d) return "";
    const newName = model.newMove.name;
    const message = d.type === "replace"
      ? `Forget ${model.moves[model.selectedIndex].name} and learn ${newName}?`
      : `Skip learning ${newName}?`;
    const btn = (action, label, i) =>
      `<button data-action="${action}" role="button" tabindex="${d.focusIndex === i ? 0 : -1}"${d.focusIndex === i ? ' data-focused="true"' : ""}>${label}</button>`;
    return `<div class="move-dialog" data-dialog="${d.type}" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(message)}">` +
      `<p>${escapeHtml(message)}</p>` +
      `${btn("dialog-confirm", "Yes", 0)} ${btn("dialog-cancel", "No", 1)}</div>`;
  }

  // Interaction controller: select a move to forget, then confirm or skip.
  function createController(mon, movesDb, stage) {
    const model = buildModel(mon, movesDb, stage);
    const total = model.moves.length + 2; // move slots, Replace, Skip
    const parseTarget = (t) => t === "confirm" ? model.moves.length : t === "skip" ? model.moves.length + 1 : t;

    function activate(index) {
      if (index === model.moves.length) return ctl.requestReplace();
      if (index === model.moves.length + 1) return ctl.requestSkip();
      return ctl.select(index);
    }

    function activateDialog(i) {
      return i === 0 ? ctl.acceptDialog() : ctl.cancelDialog();
    }

    const ctl = {
      model,
      render: () => renderHtml(model),
      // Confirmation prompts. Replace/Skip open a dialog; nothing changes until
      // acceptDialog(). The dialog defaults its focus to Cancel (index 1).
      requestReplace() {
        if (model.selectedIndex === null) return { status: "needs-selection" };
        model.dialog = { type: "replace", focusIndex: 1 };
        return { status: "confirm-replace", index: model.selectedIndex };
      },
      requestSkip() {
        model.dialog = { type: "skip", focusIndex: 1 };
        return { status: "confirm-skip" };
      },
      acceptDialog() {
        if (!model.dialog) throw new Error("No confirmation dialog is open");
        const type = model.dialog.type;
        const res = type === "replace" ? ctl.confirm() : ctl.skip();
        model.dialog = null;
        return res;
      },
      cancelDialog() {
        if (!model.dialog) throw new Error("No confirmation dialog is open");
        model.dialog = null;
        return { status: "cancelled" };
      },
      // Move focus by delta, clamped to the focusable targets.
      moveFocus(delta) {
        model.focusIndex = Math.max(0, Math.min(total - 1, model.focusIndex + delta));
        return { status: "focused", index: model.focusIndex };
      },
      // Keyboard: arrows move focus, Enter/Space activate, Escape skips.
      handleKey(key) {
        if (model.dialog) {
          switch (key) {
            case "ArrowUp": case "ArrowLeft": case "ArrowDown": case "ArrowRight":
              model.dialog.focusIndex = 1 - model.dialog.focusIndex;
              return { status: "focused", index: model.dialog.focusIndex };
            case "Enter": case " ": return activateDialog(model.dialog.focusIndex);
            case "Escape": return ctl.cancelDialog();
            default: return { status: "ignored" };
          }
        }
        switch (key) {
          case "ArrowUp": case "ArrowLeft": return ctl.moveFocus(-1);
          case "ArrowDown": case "ArrowRight": return ctl.moveFocus(1);
          case "Enter": case " ": return activate(model.focusIndex);
          case "Escape": return ctl.requestSkip();
          default: return { status: "ignored" };
        }
      },
      // Gamepad: d-pad moves focus, A activates, B skips.
      handleGamepad(button) {
        if (model.dialog) {
          switch (button) {
            case PAD.UP: case PAD.LEFT: case PAD.DOWN: case PAD.RIGHT:
              model.dialog.focusIndex = 1 - model.dialog.focusIndex;
              return { status: "focused", index: model.dialog.focusIndex };
            case PAD.A: return activateDialog(model.dialog.focusIndex);
            case PAD.B: return ctl.cancelDialog();
            default: return { status: "ignored" };
          }
        }
        switch (button) {
          case PAD.UP: case PAD.LEFT: return ctl.moveFocus(-1);
          case PAD.DOWN: case PAD.RIGHT: return ctl.moveFocus(1);
          case PAD.A: return activate(model.focusIndex);
          case PAD.B: return ctl.requestSkip();
          default: return { status: "ignored" };
        }
      },
      // Mouse hover only moves focus; click/tap focuses and activates.
      // target: slot index, "confirm" or "skip".
      hover(target) {
        if (model.dialog) {
          if (target !== "dialog-confirm" && target !== "dialog-cancel") return { status: "dialog-open" };
          model.dialog.focusIndex = target === "dialog-confirm" ? 0 : 1;
          return { status: "focused", index: model.dialog.focusIndex };
        }
        const i = parseTarget(target);
        if (!Number.isInteger(i) || i < 0 || i >= total) throw new Error("Invalid target");
        model.focusIndex = i;
        return { status: "focused", index: i };
      },
      click(target) {
        const res = ctl.hover(target);
        if (model.dialog) return res.status === "dialog-open" ? res : activateDialog(model.dialog.focusIndex);
        return activate(model.focusIndex);
      },
      select(index) {
        if (model.dialog) return { status: "dialog-open" };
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
    return ctl;
  }

  return { buildModel, renderHtml, createController, escapeHtml, FOCUS_CSS, PAD };
});
