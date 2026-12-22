/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { WorkRun } from "./work-run";

export class NameLine {
  public readonly isOwn: boolean;

  public constructor(public readonly run: WorkRun, public readonly replies: readonly Message[]) {
    this.isOwn = replies.length === run.replies.length;
  }
}
