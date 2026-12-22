/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { AskedMessage } from "./asked-message";

export class WakeEnding {
  public constructor(public readonly reason: string | null, public readonly stop: string | null = null, public readonly stoppedBy: string | null = null,
    public readonly asked: readonly AskedMessage[] = [], public readonly count: number = 1) {
  }

  public get isStop(): boolean {
    return !Object.isNull(this.stop);
  }

  public get askedText(): string | null {
    return this.asked.length === 0 ? null : Resources.formatAskedMessages(this.asked);
  }

  public with(other: WakeEnding): WakeEnding {
    return new WakeEnding(this.reason, this.stop, this.stoppedBy, [...this.asked, ...other.asked], this.count + other.count);
  }
}
