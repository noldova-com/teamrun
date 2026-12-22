/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import type { WakeTurn } from "@noldova/teamrun.core";

import type { ClaudeTurn } from "./claude-turn.js";

export class ClaudeWakeRun {
  public readonly turn: ClaudeTurn;
  public readonly wake: WakeTurn;
  public uuid: string | null = null;
  public ended: SDKResultMessage | null = null;
  public isTurnOver: boolean;

  public constructor(turn: ClaudeTurn, wake: WakeTurn, isTurnOver: boolean) {
    this.turn = turn;
    this.wake = wake;
    this.isTurnOver = isTurnOver;
  }

  public continueWith(uuid: string, ended: SDKResultMessage): void {
    this.uuid = uuid;
    this.ended = ended;
    this.isTurnOver = false;
  }
}
