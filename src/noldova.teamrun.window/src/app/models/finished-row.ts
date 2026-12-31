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
  public readonly endedAt: string;
  public readonly status: string | null;
  public readonly isFailed: boolean;
  public readonly text: string;
  public readonly isResult: boolean;

  private constructor(entry: Work | WorkResult, messageId: string | null, status: string | null, isFailed: boolean, text: string, isResult: boolean) {
    this.id = entry.id;
    this.teammateId = entry.teammateId;
    this.chatId = entry.chatId;
    this.messageId = messageId;
    this.endedAt = entry.endedAt;
    this.status = status;
    this.isFailed = isFailed;
    this.text = text;
    this.isResult = isResult;
  }

  public static ofWork(work: Work): FinishedRow {
    return new FinishedRow(work, work.replyId, Resources.messageStatusLabels[work.status], work.status === MessageStatus.Failed,
      FinishedRow.lineOf([work.answer, work.text], Resources.todayFilesLabel), false);
  }

  public static ofResult(result: WorkResult): FinishedRow {
    const isMerged = result.outcome === WorkOutcome.Merged;
    return new FinishedRow(result, result.messageId, Resources.formatWorkOutcome(result.outcome, result.points), result.outcome === WorkOutcome.CheckFailed,
      FinishedRow.lineOf([result.text], isMerged ? Resources.todayPullRequestLabel : Resources.todayFilesLabel), true);
  }

  private static lineOf(texts: readonly string[], fallback: string): string {
    return texts.map(t => WorkWords.lineOf(t)).find(t => t.length > 0) ?? fallback;
  }
}
