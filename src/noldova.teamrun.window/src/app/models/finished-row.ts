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
  public readonly isCommandFailed: boolean;
  public readonly text: string;

  private constructor(entry: Work | WorkResult, messageId: string | null, replyId: string | null, resultId: string | null, status: string | null,
    isFailed: boolean, isCommandFailed: boolean, text: string) {
    this.id = messageId ?? entry.id;
    this.teammateId = entry.teammateId;
    this.chatId = entry.chatId;
    this.messageId = messageId;
    this.replyId = replyId;
    this.resultId = resultId;
    this.endedAt = entry.endedAt;
    this.status = status;
    this.isFailed = isFailed;
    this.isCommandFailed = isCommandFailed;
    this.text = text;
  }

  public static ofWork(work: Work, check: WorkResult | null = null): FinishedRow {
    const status = Object.isNull(check) ? Resources.messageStatusLabels[work.status] : Resources.formatWorkOutcome(check);
    return new FinishedRow(work, work.replyId, work.replyId, check?.id ?? null, status,
      work.status === MessageStatus.Failed || check?.outcome === WorkOutcome.CheckFailed, check?.isCommandFailed ?? false,
      FinishedRow.lineOf([work.answer, work.text], Resources.todayFilesLabel));
  }

  public static ofResult(result: WorkResult): FinishedRow {
    const isMerged = result.outcome === WorkOutcome.Merged;
    return new FinishedRow(result, result.messageId, null, result.id, Resources.formatWorkOutcome(result),
      result.outcome === WorkOutcome.CheckFailed, result.isCommandFailed,
      FinishedRow.lineOf([result.text], isMerged ? Resources.todayPullRequestLabel : Resources.todayFilesLabel));
  }

  public get line(): string {
    return [this.status, this.text].filter(t => !Object.isNull(t)).join(" ");
  }

  private static lineOf(texts: readonly string[], fallback: string): string {
    return texts.map(t => WorkWords.lineOf(t)).find(t => t.length > 0) ?? fallback;
  }
}
