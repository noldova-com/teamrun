/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { WaitingMessage } from "@noldova/teamrun.protocol";

export class WaitingEdit {
  public readonly current: WaitingMessage;
  public readonly edited: WaitingMessage;
  public readonly dropped: readonly string[];

  public constructor(current: WaitingMessage, edited: WaitingMessage, dropped: readonly string[]) {
    this.current = current;
    this.edited = edited;
    this.dropped = dropped;
  }
}
