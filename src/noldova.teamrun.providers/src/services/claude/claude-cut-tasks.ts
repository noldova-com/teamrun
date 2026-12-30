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
  private readonly ends: Map<ClaudeChat, Promise<void>> = new Map();
  private cuts: readonly ClaudeCut[] = [];

  public endAsync(chat: ClaudeChat, reason: string): Promise<void> {
    const end = this.ends.get(chat) ?? this.cutAsync(chat, reason).finally(() => this.ends.delete(chat));
    this.ends.set(chat, end);
    return end;
  }

  public endsOf(sessionId: string | null): readonly Promise<void>[] {
    return [...this.ends].filter(([chat]) => !Object.isNull(sessionId) && chat.sessionId === sessionId).map(([, end]) => end);
  }

  public untoldOf(sessionId: string, forkedAt: string | null): readonly ClaudeCut[] {
    const cuts = this.cuts.filter(t => t.sessionId === sessionId);
    return Object.isNull(forkedAt) ? cuts.filter(t => !t.isTold) : cuts.map(t => t.forkedAt(forkedAt)).filter(t => !Object.isNull(t));
  }

  public noteReply(sessionId: string, untold: readonly ClaudeCut[], isTold: boolean, lastEntryId: string | null): void {
    const carried = untold.filter(t => t.sessionId !== sessionId).map(t => t.inSession(sessionId));
    this.cuts = [...this.cuts, ...carried];
    if (isTold)
      for (const cut of [...untold, ...carried])
        cut.tell();
    if (!Object.isNull(lastEntryId))
      for (const cut of this.cuts.filter(t => t.sessionId === sessionId && !t.isTold))
        cut.noteUntoldReply(lastEntryId);
    const old = new Set(this.cuts.filter(t => t.isTold).slice(0, -Resources.maximumToldClaudeCuts));
    this.cuts = this.cuts.filter(t => !old.has(t));
  }

  private async cutAsync(chat: ClaudeChat, reason: string): Promise<void> {
    await chat.stop(reason);
    const tasks = chat.tasks.takeCut();
    if (!Object.isNull(chat.sessionId) && tasks.length > 0)
      this.cuts = [...this.cuts, new ClaudeCut(chat.sessionId, tasks, reason)];
  }
}
