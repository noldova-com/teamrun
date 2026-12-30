/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";

import type { ClaudeTasks } from "../services/claude/claude-tasks.js";

export class ClaudeCut {
  private readonly tasks: ClaudeTasks;
  private readonly untoldReplies: Set<string> = new Set();
  private told: boolean = false;

  public readonly reason: string;

  public constructor(tasks: ClaudeTasks, reason: string) {
    this.tasks = tasks;
    this.reason = reason;
  }

  public linesFor(forkedAt: string | null): readonly string[] {
    if (Object.isNull(forkedAt))
      return this.told ? [] : this.tasks.endedByTeamRun;
    return this.untoldReplies.has(forkedAt) ? this.tasks.endedByTeamRun : this.tasks.endedStartedBefore(forkedAt);
  }

  public noteReply(isTold: boolean, lastEntryId: string | null): void {
    this.told ||= isTold;
    if (!this.told && !Object.isNull(lastEntryId))
      this.untoldReplies.add(lastEntryId);
  }
}
