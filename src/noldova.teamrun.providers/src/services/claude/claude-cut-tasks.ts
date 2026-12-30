/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import "@noldova/context.core";

import { ClaudeCut } from "../../models/claude-cut.js";
import { Resources } from "../../resources.js";
import type { ClaudeChat } from "./claude-chat.js";

export class ClaudeCutTasks {
  private readonly cuts: Map<string, readonly ClaudeCut[]> = new Map();
  private readonly ends: Map<ClaudeChat, Promise<void>> = new Map();

  public async endAsync(chat: ClaudeChat, reason: string): Promise<void> {
    const end = this.cutAsync(chat, reason);
    this.ends.set(chat, end);
    try {
      await end;
    }
    finally {
      this.ends.delete(chat);
    }
  }

  public async waitForEndsAsync(sessionId: string): Promise<void> {
    await Promise.all([...this.ends].filter(([chat]) => chat.sessionId === sessionId).map(([, end]) => end));
  }

  public noticesOf(sessionId: string, forkedAt: string | null): readonly string[] {
    return this.cutsOf(sessionId).flatMap(t => {
      const lines = t.linesFor(forkedAt);
      return lines.length === 0 ? [] : [Resources.formatClaudeTasksCut(lines, t.reason)];
    });
  }

  public noteReply(sessionId: string, isTold: boolean, lastEntryId: string | null): void {
    for (const cut of this.cutsOf(sessionId))
      cut.noteReply(isTold, lastEntryId);
  }

  private async cutAsync(chat: ClaudeChat, reason: string): Promise<void> {
    await chat.stop(reason);
    const sessionId = chat.sessionId;
    if (Object.isNull(sessionId) || chat.tasks.endedByTeamRun.length === 0)
      return;
    const cuts = [...this.cutsOf(sessionId), new ClaudeCut(chat.tasks, reason)];
    this.cuts.delete(sessionId);
    this.cuts.set(sessionId, cuts);
    for (const oldest of [...this.cuts.keys()].slice(0, -Resources.maximumClaudePlans))
      this.cuts.delete(oldest);
  }

  private cutsOf(sessionId: string): readonly ClaudeCut[] {
    return this.cuts.get(sessionId) ?? [];
  }
}
