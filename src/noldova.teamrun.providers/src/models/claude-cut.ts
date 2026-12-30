/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";
import type { ClaudeCutTask } from "./claude-cut-task.js";

export class ClaudeCut {
  private readonly tasks: readonly ClaudeCutTask[];
  private readonly reason: string;
  private readonly untoldReplies: Set<string> = new Set();
  private told: boolean = false;

  public readonly sessionId: string;

  public constructor(sessionId: string, tasks: readonly ClaudeCutTask[], reason: string) {
    this.sessionId = sessionId;
    this.tasks = tasks;
    this.reason = reason;
  }

  public get isTold(): boolean {
    return this.told;
  }

  public get notice(): string {
    return Resources.formatClaudeTasksCut(this.tasks.map(t => t.line), this.reason);
  }

  public tell(): void {
    this.told = true;
  }

  public noteUntoldReply(entryId: string): void {
    this.untoldReplies.add(entryId);
  }

  public forkedAt(entryId: string): ClaudeCut | null {
    const kept = this.untoldReplies.has(entryId) ? this.tasks : this.tasks.filter(t => t.ranAt(entryId));
    return kept.length === 0 ? null : new ClaudeCut(this.sessionId, kept, this.reason);
  }

  public inSession(sessionId: string): ClaudeCut {
    return new ClaudeCut(sessionId, this.tasks, this.reason);
  }
}
