/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { WorkRun } from "./work-run";

export class FoundRuns {
  public constructor(public readonly runs: ReadonlyMap<string, WorkRun>, public readonly followers: ReadonlyMap<WorkRun, Message>,
    public readonly hosts: ReadonlyMap<string, Message>) {
  }
}
