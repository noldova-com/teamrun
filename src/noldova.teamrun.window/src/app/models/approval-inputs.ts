/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type Approval, ApprovalKind } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ApprovalTextForm } from "../enums/approval-text-form";
import { ApprovalDetail } from "./approval-detail";
import { ToolStepWords } from "./tool-step-words";

export class ApprovalInputs {
  public readonly heading: string;
  public readonly title: string;
  public readonly details: readonly ApprovalDetail[];

  private readonly kind: ApprovalKind;
  private readonly nativeKind: string;
  private readonly tool: JsonValue;

  public constructor(approval: Approval, summary: string, holdsTerminal: boolean) {
    const payload = approval.payload;
    const request = ApprovalInputs.isObject(payload) ? payload : {};
    const toolCall = ApprovalInputs.objectIn(request, Resources.approvalToolCallField);
    const input = request[Resources.approvalInputField] ?? request[Resources.approvalArgumentsField] ?? toolCall[Resources.approvalRawInputField] ?? null;
    const all = ApprovalInputs.isObject(input) ? input : Object.isNull(input) ? {} : { [Resources.approvalInputLabel]: input };
    const { description, ...rest } = all;
    const isNote = approval.nativeKind === Resources.approvalBashTool && Object.isString(description);
    const inputs = isNote ? rest : all;
    const labelled = isNote ? { ...request, [Resources.approvalDescriptionField]: description } : request;
    this.kind = approval.kind;
    this.nativeKind = approval.nativeKind;
    this.tool = request[Resources.approvalToolField] ?? null;
    this.heading = ApprovalInputs.wordedOf(this.headingOf(request, inputs, summary));
    this.title = this.titleOf(this.heading);

    const isDescribed = Object.keys(inputs).length > 0;
    const known = [...Resources.approvalKnownFields, ...holdsTerminal ? Resources.approvalTerminalFields : [],
      ...Object.keys(toolCall).length > 0 ? [Resources.approvalToolCallField] : []];
    const names = Object.entries(Resources.approvalNameLabels).map(([key, label]) => this.nameOf(label, request[key]));
    const call = Object.entries(toolCall).filter(([key, value]) => !Resources.approvalCallFields.includes(key)
      && !(key === Resources.approvalCallTitleField && Object.isString(value) && summary.startsWith(value))
      && !(isDescribed && Resources.approvalCallContentFields.includes(key)));
    const others = Object.entries(request).filter(([key]) => !known.includes(key) && !Object.hasOwn(Resources.approvalFieldLabels, key));
    this.details = [
      ...names,
      ...Object.entries(Resources.approvalFieldLabels).map(([key, label]) => known.includes(key) ? null : this.detailOf(label, labelled[key] ?? null)),
      ...ApprovalInputs.changesOf(request[Resources.approvalChangesField]),
      ...[...Object.entries(ApprovalInputs.objectIn(request, Resources.approvalOtherFieldsField)), ...others, ...call]
        .map(([key, value]) => ApprovalInputs.isNetworkOnly(key, value)
          ? new ApprovalDetail(Resources.approvalFurtherPermissionsLabel, Resources.approvalNetworkAccess) : this.detailOf(key, value)),
      ...this.inputsOf(inputs),
      ...ApprovalInputs.isObject(payload) || Object.isNull(payload) ? [] : [this.detailOf(Resources.approvalInputLabel, payload)]
    ].filter(t => !Object.isNull(t));
  }

  private headingOf(request: JsonObject, inputs: JsonObject, summary: string): string {
    if (Object.keys(inputs).length === 0)
      return summary;
    const name = [request[Resources.approvalMessageField], this.tool].find(t => Object.isString(t) && summary.startsWith(Resources.formatApprovalListed(t)));
    return Object.isString(name) ? name : summary;
  }

  private titleOf(heading: string): string {
    const isNamed = [this.tool, this.nativeKind].some(t => Object.isString(t) && Resources.approvalPlainToolName.test(t)
      && (heading === t || heading.startsWith(Resources.formatApprovalTarget(t))));
    return isNamed ? ToolStepWords.capitalised(heading) : heading;
  }

  private nameOf(label: string, value: JsonValue | undefined): ApprovalDetail | null {
    return !Object.isString(value) || value === this.nativeKind || this.heading.includes(value) ? null
      : this.detailOf(label, value);
  }

  private inputsOf(inputs: JsonObject): readonly ApprovalDetail[] {
    const held = Object.entries(inputs).filter(([, value]) => this.isHeading(value)).map(([key]) => key);
    return Object.entries(inputs).filter(([key]) => held.length !== 1 || held[0] !== key)
      .map(([key, value]) => this.inputOf(key, value));
  }

  private inputOf(key: string, value: JsonValue): ApprovalDetail {
    if (key === Resources.approvalTimeLimitField && Resources.approvalTimeLimitTools.includes(this.nativeKind) && Number.isInteger(value) && Number(value) > 0
      && Number(value) % Resources.secondMilliseconds === 0)
      return new ApprovalDetail(Resources.approvalTimeLimitLabel, Resources.formatTimeLimit(Number(value)));
    const isFileText = this.kind === ApprovalKind.FileChange && Resources.approvalFileTextLabels.has(key) && Object.isString(value);
    return new ApprovalDetail(Object.isString(value) ? Resources.approvalInputLabels.get(key) ?? key : key, value,
      isFileText ? ApprovalTextForm.FileText : ApprovalTextForm.Value);
  }

  private detailOf(label: string, value: JsonValue): ApprovalDetail | null {
    return Object.isNull(value) || this.isHeading(value) ? null : new ApprovalDetail(label, value);
  }

  private isHeading(value: JsonValue): boolean {
    const prefixes = [...Resources.approvalSummaryPrefixes, ...Object.isString(this.tool) ? [Resources.formatApprovalTarget(this.tool)] : []];
    return Object.isString(value) && (this.heading === value || prefixes.some(t => this.heading === `${t}${value}`));
  }

  private static wordedOf(heading: string): string {
    const tool = Resources.ownToolPattern.exec(heading)?.[1];
    return Object.isUndefined(tool) ? heading : Resources.toolStepWords.get(tool)?.asked ?? heading;
  }

  private static changesOf(changes: JsonValue | undefined): readonly ApprovalDetail[] {
    const listed: readonly JsonValue[] = Array.isArray(changes) ? changes : Object.isNullOrUndefined(changes) ? [] : [changes];
    return listed.map(t => {
      const path = ApprovalInputs.isObject(t) ? t[Resources.approvalPathField] : null;
      const kind = ApprovalInputs.isObject(t) ? t[Resources.approvalChangeKindField] : null;
      const diff = ApprovalInputs.isObject(t) ? t[Resources.approvalDiffField] ?? null : null;
      if (!Object.isString(path) || !Object.isString(kind))
        return new ApprovalDetail(Resources.approvalOtherChangeVerb, t);
      return Object.isNull(diff) ? new ApprovalDetail(Resources.formatApprovalChange(kind, String.empty).trim(), path)
        : new ApprovalDetail(Resources.formatApprovalChange(kind, path), diff,
          Resources.approvalWholeFileChanges.includes(kind) ? ApprovalTextForm.FileText : ApprovalTextForm.Diff, true);
    });
  }

  private static isNetworkOnly(key: string, value: JsonValue): boolean {
    return key === Resources.approvalFurtherPermissionsField && ApprovalInputs.holdsOnly(value, Resources.approvalNetworkField)
      && ApprovalInputs.holdsOnly(value[Resources.approvalNetworkField], Resources.approvalEnabledField)
      && ApprovalInputs.objectIn(value, Resources.approvalNetworkField)[Resources.approvalEnabledField] === true;
  }

  private static holdsOnly(value: JsonValue | undefined, field: string): value is JsonObject {
    return ApprovalInputs.isObject(value) && Object.entries(value).filter(([, t]) => !Object.isNull(t)).every(([name]) => name === field);
  }

  private static objectIn(request: JsonObject, field: string): JsonObject {
    const value = request[field];
    return ApprovalInputs.isObject(value) ? value : {};
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
