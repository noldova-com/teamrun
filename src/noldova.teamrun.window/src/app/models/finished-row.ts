/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus, type Work, WorkOutcome, type WorkResult } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IIdentified } from "../interfaces/i-identified";
import { WorkWords } from "./work-words";

export class FinishedRow implements IIdentified {
  public readonly id: string;
  public readonly teammateId: string | null;
  public readonly chatId: string;
  public readonly messageId: string | null;
  public readonly replyId: string | null;
  public readonly resultId: string | null;
  public readonly endedAt: string;
  public readonly status: string | null;
  public readonly isFailed: boolean;
  public readonly text: string;

  private constructor(entry: Work | WorkResult, messageId: string | null, replyId: string | null, resultId: string | null, status: string | null,
    isFailed: boolean, text: string) {
    this.id = messageId ?? entry.id;
    this.teammateId = entry.teammateId;
    this.chatId = entry.chatId;
    this.messageId = messageId;
    this.replyId = replyId;
    this.resultId = resultId;
    this.endedAt = entry.endedAt;
    this.status = status;
    this.isFailed = isFailed;
    this.text = text;
  }

  public static ofWork(work: Work, check: WorkResult | null = null): FinishedRow {
    const status = Object.isNull(check) ? Resources.messageStatusLabels[work.status] : Resources.formatWorkOutcome(check.outcome, check.points);
    return new FinishedRow(work, work.replyId, work.replyId, check?.id ?? null, status,
      work.status === MessageStatus.Failed || check?.outcome === WorkOutcome.CheckFailed,
      FinishedRow.lineOf([work.answer, work.text], Resources.todayFilesLabel));
  }

  public static ofResult(result: WorkResult): FinishedRow {
    const isMerged = result.outcome === WorkOutcome.Merged;
    return new FinishedRow(result, result.messageId, null, result.id, Resources.formatWorkOutcome(result.outcome, result.points),
      result.outcome === WorkOutcome.CheckFailed, FinishedRow.lineOf([result.text], isMerged ? Resources.todayPullRequestLabel : Resources.todayFilesLabel));
  }

  private static lineOf(texts: readonly string[], fallback: string): string {
    return texts.map(t => WorkWords.lineOf(t)).find(t => t.length > 0) ?? fallback;
  }
}
