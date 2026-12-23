/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import {
  type Approval,
  ApprovalKind,
  ApprovalOutcome,
  ApprovalRefusal,
  ApprovalScope,
  JsonDepth,
  PermissionDetail,
  PermissionDetailKind,
  PermissionPayload,
  PermissionRisk as RequestRisk
} from "@noldova/teamrun.protocol";
import {
  type IPermissionRequestOptions,
  PermissionDecision,
  PermissionEffect,
  PermissionOption,
  PermissionRequest,
  PermissionRequester,
  PermissionRisk,
  PermissionScope,
  PermissionStatus
} from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import type { ApprovalAnswer } from "./approval-answer";
import { ApprovalDetail } from "./approval-detail";
import { ApprovalInputs } from "./approval-inputs";
import { ApprovalPlan } from "./approval-plan";
import { HiddenKeys } from "./hidden-keys";
import { UnseenCharacters } from "./unseen-characters";

export class ApprovalPermission {
  private static readonly SCOPES: Readonly<Record<ApprovalScope, PermissionScope | null>> = {
    [ApprovalScope.Once]: PermissionScope.Once,
    [ApprovalScope.Session]: null,
    [ApprovalScope.Always]: PermissionScope.Always
  };
  private static readonly RISKS: Readonly<Record<RequestRisk, PermissionRisk>> = {
    [RequestRisk.Low]: PermissionRisk.Low,
    [RequestRisk.Medium]: PermissionRisk.Medium,
    [RequestRisk.High]: PermissionRisk.High
  };

  public static deniedByTeamRun(approval: Approval): boolean {
    return approval.refusal === ApprovalRefusal.ModeChanged || approval.refusal === ApprovalRefusal.Restricted;
  }

  public static toRequest(approval: Approval, requesterName: string, answer: ApprovalAnswer | null, providerName: string | null = null,
    chatTitle: string | null = null, hiddenKeys: string | null = null): PermissionRequest {
    const requester = new PermissionRequester(requesterName, Resources.approvalRequesterKind);
    const options = ApprovalPermission.deniedByTeamRun(approval) && Object.isNull(approval.decision)
      ? [new PermissionOption(approval.id, Resources.answeredDenied, PermissionEffect.Deny, PermissionScope.Once)]
      : approval.options.map(t => new PermissionOption(t.id, UnseenCharacters.escape(t.label),
        t.outcome === ApprovalOutcome.Approved ? PermissionEffect.Allow : PermissionEffect.Deny, ApprovalPermission.SCOPES[t.scope]));
    if (approval.kind === ApprovalKind.Permission)
      return ApprovalPermission.permissionOf(approval, requester, options, answer, chatTitle, hiddenKeys);
    const subAgent = ApprovalPermission.subAgentOf(approval);
    const reason = ApprovalPermission.payloadTextOf(approval, Resources.askReasonField);
    const summary = ApprovalPermission.shownSummaryOf(approval);
    const inputs = new ApprovalInputs(approval, summary);
    const heading = hiddenKeys ?? UnseenCharacters.escape(inputs.title);
    const isPlan = !Object.isNull(ApprovalPlan.of(approval));
    const lines = [...isPlan ? [] : [heading.includes(Resources.lineBreak) ? ApprovalDetail.marked(heading) : heading],
      ...Object.isNull(reason) ? [] : [ApprovalPermission.textOf(new PermissionDetail(Resources.askReasonLabel, PermissionDetailKind.Text, reason))],
      ...inputs.details.map(t => t.text)];
    const isKindShown = isPlan || Resources.approvalUnnamedKinds.includes(approval.nativeKind) || inputs.heading === approval.nativeKind
      || inputs.heading.startsWith(Resources.formatApprovalTarget(approval.nativeKind));
    const descriptions = [...ApprovalPermission.refusalNotes(approval),
      ...ApprovalPermission.isCut(approval) ? [Resources.approvalCutNote] : [],
      ...approval.isPartial ? [Resources.approvalPartialNote] : [],
      ...ApprovalPermission.isUnsaid(approval) ? [Resources.formatApprovalUnsaid(ApprovalPermission.namedOf(providerName))] : [],
      ...ApprovalPermission.isWithoutFiles(approval) ? [ApprovalPermission.filesUnnamedOf(providerName)] : [],
      ...Object.isNull(subAgent) ? [] : [ApprovalPermission.subAgentAsksOf(approval, subAgent)]];
    const details = [...lines, ...isKindShown ? [] : [Resources.formatApprovalNativeKind(UnseenCharacters.escape(approval.nativeKind))]];
    return new PermissionRequest(approval.id, requester, Resources.approvalHeadings[approval.kind], null, {
      ...ApprovalPermission.kindOf(approval.kind, providerName),
      ...details.length > 0 ? { details: details.join(Resources.lineBreak) } : {},
      ...descriptions.length > 0 ? { description: descriptions.join(Resources.hintSeparator) } : {},
      options,
      ...ApprovalPermission.state(approval, answer)
    });
  }

  public static lineOf(approval: Approval): string | null {
    const folder = ApprovalPermission.runFolderOf(approval);
    const isFolderPlain = Object.isNull(folder) || Object.isString(folder) && ApprovalPermission.isPlain(folder);
    const line = ApprovalPermission.terminalCommandOf(approval) ?? approval.summary;
    return approval.isSummaryWhole && isFolderPlain && ApprovalPermission.isPlain(line) && Resources.answerLineKinds.includes(approval.kind) ? line : null;
  }

  public static folderOf(approval: Approval, chatFolder: string | null): string | null {
    const folder = ApprovalPermission.runFolderOf(approval);
    return Object.isString(folder) && folder !== chatFolder ? UnseenCharacters.escapeName(folder) : null;
  }

  public static commandLineOf(approval: Approval): string {
    const command = ApprovalPermission.commandOf(approval.payload);
    return Object.isNull(command) || String.isNullOrWhitespace(command) ? approval.summary : command;
  }

  public static isCut(approval: Approval): boolean {
    return JsonDepth.isCut(approval.payload);
  }

  public static wordsOf(approval: Approval): string {
    return UnseenCharacters.escape(approval.kind === ApprovalKind.Permission ? approval.summary : ApprovalPermission.shownSummaryOf(approval));
  }

  public static subAgentOf(approval: Approval): string | null {
    return ApprovalPermission.payloadTextOf(approval, Resources.subAgentField);
  }

  private static filesUnnamedOf(providerName: string | null): string {
    return Resources.formatApprovalFilesUnnamed(ApprovalPermission.namedOf(providerName));
  }

  private static namedOf(providerName: string | null): string {
    return Object.isNull(providerName) || String.isNullOrWhitespace(providerName) ? Resources.approvalUnnamedProvider : providerName;
  }

  private static isUnsaid(approval: Approval): boolean {
    const toolCall = ApprovalPermission.isJsonObject(approval.payload) ? approval.payload[Resources.approvalToolCallField] : undefined;
    return ApprovalPermission.isJsonObject(toolCall)
      && [Resources.approvalRawInputField, Resources.approvalCallContentField].every(t => ApprovalPermission.isEmpty(toolCall[t] ?? null));
  }

  private static isEmpty(value: JsonValue): boolean {
    return Object.isNull(value) || Object.isString(value) && String.isNullOrWhitespace(value) || Object.isObject(value) && Object.keys(value).length === 0;
  }

  private static isWithoutFiles(approval: Approval): boolean {
    const changes = ApprovalPermission.isJsonObject(approval.payload) ? approval.payload[Resources.approvalChangesField] : undefined;
    return approval.nativeKind === Resources.approvalFileChangeKind && (Object.isUndefined(changes) || Array.isArray(changes) && changes.length === 0);
  }

  private static subAgentAsksOf(approval: Approval, subAgent: string): string {
    const teammate = ApprovalPermission.payloadTextOf(approval, Resources.subAgentTeammateField);
    const mode = ApprovalPermission.payloadTextOf(approval, Resources.subAgentModeField);
    if (Object.isNull(teammate) || Object.isNull(mode))
      return Resources.formatSubAgentAsks(UnseenCharacters.escape(subAgent));
    const cappedFrom = ApprovalPermission.payloadTextOf(approval, Resources.subAgentCappedFromField);
    return Resources.formatTeammateSubAgentAsks(UnseenCharacters.escape(teammate), UnseenCharacters.escape(subAgent), UnseenCharacters.escape(mode),
      Object.isNull(cappedFrom) ? null : UnseenCharacters.escape(cappedFrom));
  }

  private static payloadTextOf(approval: Approval, field: string): string | null {
    const payload = approval.kind === ApprovalKind.Permission ? null : approval.payload;
    const text = ApprovalPermission.isJsonObject(payload) ? payload[field] : null;
    return Object.isString(text) && !String.isNullOrWhitespace(text) ? text : null;
  }

  private static textOf(detail: PermissionDetail): string {
    if (Object.isNull(detail.value))
      return Resources.formatPermissionDetail(detail.label, null);
    const value = UnseenCharacters.escape(detail.value);
    if (!ApprovalPermission.isShownBare(detail))
      return value.includes(Resources.lineBreak)
        ? [Resources.formatPermissionDetailHeading(detail.label), ApprovalDetail.marked(value)].join(Resources.lineBreak)
        : Resources.formatPermissionDetail(detail.label, value);
    return detail.kind === PermissionDetailKind.AgentText || Resources.lineStartingWithSpace.test(value) ? ApprovalDetail.marked(value) : value;
  }

  private static isShownBare(detail: PermissionDetail): boolean {
    return detail.isBare && !Object.isNull(detail.value) && !String.isNullOrWhitespace(detail.value);
  }

  private static permissionOf(approval: Approval, requester: PermissionRequester, options: readonly PermissionOption[],
    answer: ApprovalAnswer | null, chatTitle: string | null, hiddenKeys: string | null): PermissionRequest {
    const payload = PermissionPayload.fromJson(approval.payload);
    const details = payload.details.filter(t => Object.isNull(hiddenKeys) || !HiddenKeys.isKeys(t)).map(t => ApprovalPermission.textOf(t));
    const descriptions = ApprovalPermission.refusalNotes(approval);
    if (approval.isPartial)
      descriptions.push(Resources.approvalPartialNote);
    const separator = payload.details.some(t => ApprovalPermission.isShownBare(t)) ? Resources.permissionBlockSeparator : Resources.lineBreak;
    const chat = Object.isNull(chatTitle) ? null : UnseenCharacters.escape(chatTitle);
    return new PermissionRequest(approval.id, requester, hiddenKeys ?? UnseenCharacters.escape(approval.summary), ApprovalPermission.RISKS[payload.risk], {
      ...Object.isNull(payload.served) ? {} : { kind: Resources.formatServedRequester(payload.module, payload.served.tool, requester.name, chat) },
      ...details.length > 0 ? { details: details.join(separator) } : {},
      ...descriptions.length > 0 ? { description: descriptions.join(Resources.hintSeparator) } : {},
      options,
      expiresAt: new Date(Date.parse(approval.createdAt) + Resources.permissionWaitMilliseconds),
      ...ApprovalPermission.state(approval, answer)
    });
  }

  private static shownSummaryOf(approval: Approval): string {
    const terminal = ApprovalPermission.terminalCommandOf(approval);
    if (!Object.isNull(terminal))
      return terminal;
    if (!approval.summary.endsWith(Resources.ellipsis))
      return approval.summary;
    const command = ApprovalPermission.commandOf(approval.payload);
    return Object.isNull(command) ? approval.summary : command;
  }

  private static terminalCommandOf(approval: Approval): string | null {
    const payload = approval.payload;
    if (approval.nativeKind !== Resources.approvalTerminalNativeKind || !ApprovalPermission.isJsonObject(payload))
      return null;
    const command = payload[Resources.approvalCommandField];
    return Object.isString(command) && Object.isString(payload[Resources.approvalCwdField]) ? command : null;
  }

  private static runFolderOf(approval: Approval): JsonValue {
    const isCommand = approval.nativeKind === Resources.approvalCodexCommandKind || !Object.isNull(ApprovalPermission.terminalCommandOf(approval));
    return isCommand && ApprovalPermission.isJsonObject(approval.payload) ? approval.payload[Resources.approvalCwdField] ?? null : null;
  }

  private static isPlain(text: string): boolean {
    return !text.includes(Resources.lineBreak) && UnseenCharacters.escape(text) === text && text.trim() === text;
  }

  private static commandOf(payload: JsonValue): string | null {
    const toolCall = ApprovalPermission.isJsonObject(payload) ? payload[Resources.approvalToolCallField] : undefined;
    const rawInput = ApprovalPermission.isJsonObject(toolCall) ? toolCall[Resources.approvalRawInputField] : undefined;
    const places = ApprovalPermission.isJsonObject(payload) ? [payload, payload[Resources.approvalInputField]] : [];
    const command = [...places.filter(t => ApprovalPermission.isJsonObject(t)).map(t => t[Resources.approvalCommandField]),
      ...ApprovalPermission.isJsonObject(rawInput) ? Resources.approvalRawCommandFields.map(t => rawInput[t]) : []].find(t => Object.isString(t));
    return Object.isString(command) ? command : null;
  }

  private static kindOf(kind: ApprovalKind, providerName: string | null): Pick<IPermissionRequestOptions, "kind"> {
    const name = Resources.approvalKindNames[kind];
    return Object.isNull(name) || Object.isNull(providerName) || String.isNullOrWhitespace(providerName) ? {}
      : { kind: Resources.formatApprovalKind(providerName, name) };
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static refusalNotes(approval: Approval): string[] {
    if (Object.isNull(approval.refusal))
      return [];
    if (approval.refusal === ApprovalRefusal.Withdrawn && approval.kind === ApprovalKind.Permission)
      return [Resources.moduleWithdrawal];
    return [Resources.approvalRefusals[approval.refusal]];
  }

  private static state(approval: Approval, answer: ApprovalAnswer | null): Pick<IPermissionRequestOptions, "status" | "decision"> {
    if (approval.refusal === ApprovalRefusal.Expired)
      return { status: PermissionStatus.Expired };
    if (approval.refusal === ApprovalRefusal.Withdrawn || approval.refusal === ApprovalRefusal.Stopped)
      return { status: PermissionStatus.Withdrawn };
    if (ApprovalPermission.deniedByTeamRun(approval) && !Object.isNull(approval.decidedAt))
      return { status: PermissionStatus.Decided, decision: new PermissionDecision(approval.decision ?? approval.id, Resources.approvalTeamRun, new Date(approval.decidedAt)) };
    if (Object.isNull(answer))
      return {};
    return String.isNullOrEmpty(answer.optionId) ? { status: answer.status }
      : { status: answer.status, decision: new PermissionDecision(answer.optionId, Resources.approvalDecidedBy, answer.answeredAt) };
  }
}
