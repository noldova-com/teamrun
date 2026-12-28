/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { RequestEntry } from "./request-entry";
import type { WorkEntry } from "./work-entry";
import type { WorkRun } from "./work-run";

export class FoundRuns {
  public readonly runs: ReadonlyMap<string, WorkRun>;
  public readonly followers: ReadonlyMap<WorkRun, Message>;
  public readonly linesOver: ReadonlyMap<string, WorkRun>;
  public readonly requests: ReadonlyMap<string, readonly RequestEntry[]>;
  public readonly holders: ReadonlyMap<string, Message>;
  public readonly builds: ReadonlyMap<string, () => readonly WorkEntry[]>;

  public constructor(runs: ReadonlyMap<string, WorkRun>, followers: ReadonlyMap<WorkRun, Message>, linesOver: ReadonlyMap<string, WorkRun>,
    requests: ReadonlyMap<string, readonly RequestEntry[]>, holders: ReadonlyMap<string, Message>,
    builds: ReadonlyMap<string, () => readonly WorkEntry[]>) {
    this.runs = runs;
    this.followers = followers;
    this.linesOver = linesOver;
    this.requests = requests;
    this.holders = holders;
    this.builds = builds;
  }
}
