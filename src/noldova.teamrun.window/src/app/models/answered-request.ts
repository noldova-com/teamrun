/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Approval, ApprovalKind, ApprovalOutcome, ApprovalRefusal, ApprovalStatus } from "@noldova/teamrun.protocol";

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
  public readonly tally: string;

  public constructor(approval: Approval, words: string, hiddenKeys: string | null, folder: string | null, chatFolder: string | null) {
    const chosen = approval.options.find(t => t.id === approval.decision);
    this.words = hiddenKeys ?? AnsweredRequest.wordsOf(approval, words);
    this.folder = Object.isNull(folder) ? null : AnsweredRequest.within(folder, chatFolder);
    if (!Object.isNull(approval.refusal)) {
      const denied = ApprovalPermission.deniedByTeamRun(approval);
      this.answer = denied ? Resources.approvalDeniedByTeamRun : approval.refusal === ApprovalRefusal.Expired ? Resources.approvalExpired
        : Resources.answerLineQuestionOutcomes[ApprovalStatus.Cancelled];
      this.outcome = (denied ? Resources.answeredDenied : this.answer).toLowerCase();
      this.isByYou = false;
      this.tally = denied ? Resources.tallyDeniedByTeamRun : this.outcome;
      return;
    }
    if (Object.isUndefined(chosen) || approval.kind === ApprovalKind.Question) {
      this.answer = Resources.answerLineQuestionOutcomes[approval.status];
      this.outcome = this.answer.toLowerCase();
      this.isByYou = approval.status !== ApprovalStatus.Cancelled;
      this.tally = this.outcome;
      return;
    }
    const said = approval.kind === ApprovalKind.Plan ? Resources.answeredPlans[chosen.outcome] : Resources.answerLineOutcomes[chosen.outcome][chosen.scope];
    this.outcome = (said ?? (chosen.outcome === ApprovalOutcome.Approved ? Resources.answeredAllowed : Resources.answeredDenied)).toLowerCase();
    this.answer = Object.isNull(said) ? Resources.formatAnsweredWith(UnseenCharacters.escape(chosen.label)) : said;
    this.isByYou = !Object.isNull(said);
    this.tally = approval.kind === ApprovalKind.Plan ? this.outcome
      : (chosen.outcome === ApprovalOutcome.Approved ? Resources.answeredAllowed : Resources.answeredDenied).toLowerCase();
  }

  public said(groupFolder: string | null): string {
    const folder = Object.isNull(this.folder) || this.folder === groupFolder ? [] : [Resources.formatAnsweredFolder(this.folder)];
    return [this.words, ...folder, `${this.answer}${this.isByYou ? Resources.answeredByYou : String.empty}`].join(Resources.titleSeparator);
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
