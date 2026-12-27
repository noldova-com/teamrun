/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ReplyUsage } from "@noldova/teamrun.protocol";

import { ClaudeUsageReader } from "./claude-usage.reader.js";

export class ClaudeUsageLedger {
  public static readonly none: ReplyUsage = new ReplyUsage(0, 0, 0, null, 0, 0);

  private sessionId: string | null = null;
  private total: ReplyUsage | null = ClaudeUsageLedger.none;
  private latest: ReplyUsage | null = null;
  private hasWorked: boolean = false;

  public get latestTurn(): ReplyUsage | null {
    return this.latest;
  }

  public resume(sessionId: string | null): void {
    this.sessionId = sessionId;
    this.total = null;
  }

  public noteSaved(response: unknown): void {
    if (Object.isNull(this.total) && !this.hasWorked)
      this.total = ClaudeUsageReader.readSavedTotal(response);
  }

  public noteWork(): void {
    this.hasWorked = true;
  }

  public noteResult(sessionId: string, result: unknown): void {
    const reported = ClaudeUsageReader.readTotal(result);
    const isKnown = this.sessionId === sessionId;
    const isOther = !isKnown && !Object.isNull(this.sessionId);
    this.sessionId = sessionId;
    this.latest = null;
    if (isOther)
      this.total = ClaudeUsageLedger.none;
    if (Object.isNull(reported) || Object.isNull(this.total) && Object.isNull(reported.inputTokens))
      return;
    if (!Object.isNull(this.total) && ClaudeUsageLedger.isBelow(reported, this.total)) {
      if (isKnown)
        return;
      this.total = ClaudeUsageLedger.none;
    }
    this.latest = Object.isNull(this.total) ? null : ClaudeUsageLedger.join(reported, this.total, -1);
    this.total = Object.isNull(this.total) ? reported : this.total.merge(reported);
  }

  public static add(first: ReplyUsage, second: ReplyUsage): ReplyUsage {
    return ClaudeUsageLedger.join(first, second, 1);
  }

  private static join(first: ReplyUsage, second: ReplyUsage, sign: 1 | -1): ReplyUsage {
    return new ReplyUsage(ClaudeUsageLedger.sum(first.inputTokens, second.inputTokens, sign),
      ClaudeUsageLedger.sum(first.outputTokens, second.outputTokens, sign), ClaudeUsageLedger.sum(first.costUsd, second.costUsd, sign), null,
      ClaudeUsageLedger.sum(first.cacheReadTokens, second.cacheReadTokens, sign),
      ClaudeUsageLedger.sum(first.cacheWriteTokens, second.cacheWriteTokens, sign));
  }

  private static sum(first: number | null, second: number | null, sign: 1 | -1): number | null {
    return Object.isNull(first) || Object.isNull(second) ? null : first + sign * second;
  }

  private static isBelow(reported: ReplyUsage, total: ReplyUsage): boolean {
    return ClaudeUsageLedger.isLess(reported.inputTokens, total.inputTokens) || ClaudeUsageLedger.isLess(reported.outputTokens, total.outputTokens)
      || ClaudeUsageLedger.isLess(reported.costUsd, total.costUsd) || ClaudeUsageLedger.isLess(reported.cacheReadTokens, total.cacheReadTokens)
      || ClaudeUsageLedger.isLess(reported.cacheWriteTokens, total.cacheWriteTokens);
  }

  private static isLess(first: number | null, second: number | null): boolean {
    return !Object.isNull(first) && !Object.isNull(second) && first < second;
  }
}
