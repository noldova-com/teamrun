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
  public readonly runs: ReadonlyMap<string, WorkRun>;
  public readonly followers: ReadonlyMap<WorkRun, Message>;
  public readonly linesOver: ReadonlyMap<string, WorkRun>;

  public constructor(runs: ReadonlyMap<string, WorkRun>, followers: ReadonlyMap<WorkRun, Message>, linesOver: ReadonlyMap<string, WorkRun>) {
    this.runs = runs;
    this.followers = followers;
    this.linesOver = linesOver;
  }
}
