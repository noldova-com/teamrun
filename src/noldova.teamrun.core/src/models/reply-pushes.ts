/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushStep } from "./push-step.js";

export class ReplyPushes {
  public readonly steps: readonly PushStep[];
  public readonly folders: readonly string[];

  public constructor(steps: readonly PushStep[], folders: readonly string[]) {
    this.steps = [...steps];
    this.folders = [...folders];
  }

  public get since(): number {
    return Math.min(...this.steps.map(t => t.startedAt));
  }
}
