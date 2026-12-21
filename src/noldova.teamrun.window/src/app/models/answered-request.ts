/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Approval, ApprovalKind, ApprovalOutcome, ApprovalStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ApprovalInputs } from "./approval-inputs";
import { ApprovalPermission } from "./approval-permission";
import { ShellCall } from "./shell-call";
import { UnseenCharacters } from "./unseen-characters";

export class AnsweredRequest {
  public readonly words: string;
  public readonly folder: string | null;
  public readonly answer: string;
  public readonly isByYou: boolean;
  public readonly outcome: string;

  public constructor(approval: Approval, words: string, hiddenKeys: string | null, folder: string | null, chatFolder: string | null) {
    const chosen = approval.options.find(t => t.id === approval.decision);
    const isWithdrawn = approval.status === ApprovalStatus.Cancelled || Object.isUndefined(chosen) && approval.kind !== ApprovalKind.Question;
    this.words = hiddenKeys ?? AnsweredRequest.wordsOf(approval, words);
    this.folder = Object.isNull(folder) ? null : AnsweredRequest.within(folder, chatFolder);
    if (isWithdrawn || Object.isUndefined(chosen) || approval.kind === ApprovalKind.Question) {
      this.outcome = (isWithdrawn ? Resources.answerLineWithdrawn : Resources.answerLineQuestionOutcomes[approval.status]).toLowerCase();
      this.answer = isWithdrawn ? Resources.answerLineWithdrawn : Resources.answerLineQuestionOutcomes[approval.status];
      this.isByYou = !isWithdrawn;
      return;
    }
    const said = Resources.answerLineOutcomes[chosen.outcome][chosen.scope];
    this.outcome = (said ?? (chosen.outcome === ApprovalOutcome.Approved ? Resources.answeredAllowed : Resources.answeredDenied)).toLowerCase();
    this.answer = Object.isNull(said) ? Resources.formatAnsweredWith(UnseenCharacters.escape(chosen.label)) : said;
    this.isByYou = !Object.isNull(said);
  }

  private static wordsOf(approval: Approval, words: string): string {
    switch (approval.kind) {
      case ApprovalKind.Command:
        return AnsweredRequest.onOneLine(ShellCall.scriptOf(ApprovalPermission.commandLineOf(approval)));
      case ApprovalKind.Tool:
        return AnsweredRequest.onOneLine(new ApprovalInputs(approval, approval.summary).title);
      default:
        return words;
    }
  }

  private static onOneLine(text: string): string {
    return UnseenCharacters.escape(text.trim()).replaceAll(Resources.answerLineBreaks, Resources.answerLineBreakText);
  }

  private static within(folder: string, chatFolder: string | null): string {
    const isInside = !Object.isNull(chatFolder) && folder.startsWith(chatFolder) && Resources.folderSeparator.test(folder.charAt(chatFolder.length));
    return isInside && folder.length > chatFolder.length + 1 ? folder.slice(chatFolder.length + 1)
      : folder.split(Resources.appPathSeparators).findLast(t => t.length > 0) ?? folder;
  }
}
