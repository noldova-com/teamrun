/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Approval } from "@noldova/teamrun.protocol";

import type { PlacedMessage } from "./placed-message.js";

export class SettledRestore {
  public readonly answers: readonly Approval[];
  public readonly lines: readonly PlacedMessage[];
  public readonly waitingChatIds: readonly string[];

  public constructor(answers: readonly Approval[], lines: readonly PlacedMessage[], waitingChatIds: readonly string[]) {
    this.answers = answers;
    this.lines = lines;
    this.waitingChatIds = waitingChatIds;
  }
}
