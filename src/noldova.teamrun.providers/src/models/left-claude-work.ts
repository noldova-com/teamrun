/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener, TurnWake } from "@noldova/teamrun.core";

export class LeftClaudeWork {
  public readonly listener: ITurnListener;
  public readonly wake: TurnWake;

  public constructor(listener: ITurnListener, wake: TurnWake) {
    this.listener = listener;
    this.wake = wake.launchedWith(LeftClaudeWork.isClosed);
  }

  private static isClosed(): boolean {
    return true;
  }
}
