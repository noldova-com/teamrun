/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonReader } from "@noldova/context.json";

import type { INotificationHandler } from "../../interfaces/i-notification-handler.js";
import type { CodexMoves } from "./codex-moves.js";

export class CodexMoveEnds implements INotificationHandler {
  private readonly moves: CodexMoves;

  public constructor(moves: CodexMoves) {
    this.moves = moves;
  }

  public handleNotificationAsync(method: string, params: JsonReader): Promise<void> {
    this.moves.noteReported(method, params);
    return Promise.resolve();
  }
}
