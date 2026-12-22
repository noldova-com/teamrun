/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Approval, ApprovalKind, type ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, PermissionPayload, PermissionRisk }
  from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { AnsweredRequest } from "./answered-request";
import { ApprovalPermission } from "./approval-permission";
import { HiddenKeys } from "./hidden-keys";

export class AnswerLineRow {
  private static readonly UNNAMED: () => null = () => null;

  public readonly approval: Approval;
  public readonly heading: string | null;
  public readonly hiddenKeys: string | null;
  public readonly terminalId: string | null;
  public readonly words: string;
  public readonly isCode: boolean;
  public readonly risk: PermissionRisk | null;
  public readonly isCut: boolean;
  public readonly line: string | null;
  public readonly folder: string | null;
  public readonly allow: ApprovalOption | null;
  public readonly deny: ApprovalOption | null;
  public readonly answered: AnsweredRequest | null;

  public constructor(approval: Approval, chatFolder: string | null, nameOf: (terminalId: string) => string | null = AnswerLineRow.UNNAMED) {
    this.approval = approval;
    this.heading = Resources.answerLineHeadings[approval.kind];
    this.hiddenKeys = HiddenKeys.wordsOf(approval, nameOf);
    this.terminalId = HiddenKeys.terminalIdOf(approval);
    this.isCode = Resources.answerLineCodeKinds.includes(approval.kind);
    this.risk = approval.kind === ApprovalKind.Permission ? PermissionPayload.fromJson(approval.payload).risk : null;
    this.isCut = ApprovalPermission.isCut(approval);
    this.line = ApprovalPermission.lineOf(approval);
    this.folder = ApprovalPermission.folderOf(approval, chatFolder);
    this.words = this.hiddenKeys ?? this.line ?? ApprovalPermission.wordsOf(approval).replaceAll(Resources.answerLineBreaks, Resources.answerLineBreakText);
    const [allow, ...others] = approval.options.filter(t => t.outcome === ApprovalOutcome.Approved && t.scope === ApprovalScope.Once);
    this.allow = others.length === 0 ? allow ?? null : null;
    this.deny = approval.options.find(t => t.outcome === ApprovalOutcome.Denied && t.scope === ApprovalScope.Once) ?? null;
    this.answered = this.isPending ? null : new AnsweredRequest(approval, this.words, this.hiddenKeys, this.folder, chatFolder);
  }

  public get isPending(): boolean {
    return this.approval.status === ApprovalStatus.Pending;
  }

  public get isQuestion(): boolean {
    return this.approval.kind === ApprovalKind.Question;
  }

  public get canAllow(): boolean {
    return this.isPending && !Object.isNull(this.line) && !Object.isNull(this.allow);
  }

  public get chosen(): ApprovalOption | null {
    return this.approval.options.find(t => t.id === this.approval.decision) ?? null;
  }

  public get pieces(): readonly string[] {
    return this.words.split(Resources.answerLineSpaces).filter(t => t.length > 0);
  }

  public get isHighRisk(): boolean {
    return this.risk === PermissionRisk.High;
  }

  public get isAllowed(): boolean {
    return this.approval.status === ApprovalStatus.Approved;
  }

  public get isDenied(): boolean {
    return Object.isNull(this.approval.refusal) ? this.approval.status === ApprovalStatus.Denied : ApprovalPermission.deniedByTeamRun(this.approval);
  }

  public static of(approvals: readonly Approval[], chatFolder: string | null,
    nameOf: (terminalId: string) => string | null = AnswerLineRow.UNNAMED): readonly AnswerLineRow[] {
    return approvals.map(t => new AnswerLineRow(t, chatFolder, nameOf));
  }
}
