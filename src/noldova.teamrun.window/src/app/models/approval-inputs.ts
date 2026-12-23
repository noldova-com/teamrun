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
import { ApprovalPlan } from "./approval-plan";
import { ToolStepWords } from "./tool-step-words";

export class ApprovalInputs {
  public readonly heading: string;
  public readonly title: string;
  public readonly details: readonly ApprovalDetail[];

  private readonly kind: ApprovalKind;
  private readonly nativeKind: string;
  private readonly tool: JsonValue;
  private readonly isTyping: boolean;

  public constructor(approval: Approval, summary: string) {
    const payload = approval.payload;
    const request = ApprovalInputs.isObject(payload) ? payload : {};
    const toolCall = ApprovalInputs.objectIn(request, Resources.approvalToolCallField);
    const input = ApprovalInputs.givenIn(request);
    const all = ApprovalInputs.isObject(input) ? input : Object.isNull(input) ? {} : { [Resources.approvalInputLabel]: input };
    const { description, ...rest } = all;
    const isNote = approval.nativeKind === Resources.approvalBashTool && Object.isString(description);
    const inputs = isNote ? rest : all;
    const labelled = isNote ? { ...request, [Resources.approvalDescriptionField]: description } : request;
    this.kind = approval.kind;
    this.nativeKind = approval.nativeKind;
    this.tool = request[Resources.approvalToolField] ?? null;
    const heading = this.headingOf(request, inputs, summary);
    const isCommand = heading !== this.tool && [request, inputs].some(t => Resources.approvalRawCommandFields.some(name => t[name] === heading));
    this.heading = isCommand ? heading : ApprovalInputs.wordedOf(heading);
    this.title = isCommand ? heading : this.titleOf(this.heading);

    this.isTyping = Object.hasOwn(inputs, Resources.approvalTerminalIdField);
    const known = [...Resources.approvalKnownFields, ...Object.keys(toolCall).length > 0 ? [Resources.approvalToolCallField] : []];
    const names = Object.entries(Resources.approvalNameLabels).map(([key, label]) => this.nameOf(key, label, request[key]));
    const call = Object.entries(toolCall).filter(([key, value]) => !Resources.approvalCallFields.includes(key)
      && !(key === Resources.approvalCallArgumentsField && ApprovalInputs.isSame(value, toolCall[Resources.approvalRawInputField]))
      && !(key === Resources.approvalCallTitleField && Object.isString(value) && summary.startsWith(value))
      && key !== Resources.approvalCallContentField
      && !(key === Resources.approvalCallLocationsField && ApprovalInputs.isPlaced(value, [inputs, toolCall[Resources.approvalCallContentField] ?? null])));
    const variables = this.variablesOf(request);
    const hasSteps = (ApprovalPlan.of(approval)?.steps ?? []).length > 0;
    const others = Object.entries(request).filter(([key]) => !known.includes(key) && !Object.hasOwn(Resources.approvalFieldLabels, key)
      && !(variables.length > 0 && key === Resources.approvalVariablesField)
      && !(approval.kind === ApprovalKind.Plan && key === Resources.approvalPlanField)
      && !(hasSteps && key === Resources.approvalPlanStepsField));
    this.details = [
      ...names,
      ...Object.entries(Resources.approvalFieldLabels).map(([key, label]) => this.detailOf(key, label, labelled[key] ?? null)),
      ...ApprovalInputs.changesOf(request[Resources.approvalChangesField]),
      ...this.contentOf(toolCall[Resources.approvalCallContentField], inputs),
      ...variables,
      ...[...Object.entries(ApprovalInputs.objectIn(request, Resources.approvalOtherFieldsField)), ...others, ...call]
        .map(([key, value]) => ApprovalInputs.isNetworkOnly(key, value)
          ? new ApprovalDetail(Resources.approvalFurtherPermissionsLabel, Resources.approvalNetworkAccess) : this.detailOf(key, key, value)),
      ...this.inputsOf(inputs),
      ...ApprovalInputs.isObject(payload) || Object.isNull(payload) ? [] : [new ApprovalDetail(Resources.approvalInputLabel, payload)]
    ].filter(t => !Object.isNull(t));
  }

  public static givenIn(request: JsonObject): JsonValue {
    return request[Resources.approvalInputField] ?? request[Resources.approvalArgumentsField]
      ?? ApprovalInputs.objectIn(request, Resources.approvalToolCallField)[Resources.approvalRawInputField] ?? null;
  }

  private variablesOf(request: JsonObject): readonly ApprovalDetail[] {
    const isTerminal = this.nativeKind === Resources.approvalTerminalNativeKind && Object.isString(request[Resources.approvalCommandField])
      && Object.isString(request[Resources.approvalCwdField]);
    const entries = Object.entries(ApprovalInputs.objectIn(request, Resources.approvalVariablesField));
    const variables = entries.flatMap(([name, value]) => Object.isString(value)
      ? [new ApprovalDetail(Resources.approvalVariableLabel, Resources.formatVariable(name, value))] : []);
    return isTerminal && variables.length === entries.length ? variables : [];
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

  private nameOf(key: string, label: string, value: JsonValue | undefined): ApprovalDetail | null {
    return !Object.isString(value) || this.isNameTold(key, value) ? null : new ApprovalDetail(label, value);
  }

  private isNameTold(key: string, value: string): boolean {
    switch (key) {
      case Resources.approvalServerField:
        return this.heading.includes(Resources.formatApprovalServerName(value));
      case Resources.approvalToolField:
        return value === this.nativeKind || this.heading === value || this.heading.startsWith(Resources.formatApprovalTarget(value))
          || this.heading.includes(Resources.formatApprovalToolName(value));
      default:
        return this.heading === value;
    }
  }

  private inputsOf(inputs: JsonObject): readonly ApprovalDetail[] {
    const held = Object.entries(inputs).filter(([key, value]) => this.isTarget(value) || this.isTold(key, value)).map(([key]) => key);
    return Object.entries(inputs).filter(([key]) => held.length !== 1 || held[0] !== key)
      .map(([key, value]) => this.inputOf(key, value));
  }

  private inputOf(key: string, value: JsonValue): ApprovalDetail {
    if (key === Resources.approvalTimeLimitField && Resources.approvalTimeLimitTools.includes(this.nativeKind) && Number.isInteger(value) && Number(value) > 0
      && Number(value) % Resources.secondMilliseconds === 0)
      return new ApprovalDetail(Resources.approvalTimeLimitLabel, Resources.formatTimeLimit(Number(value)));
    const isFileText = this.kind === ApprovalKind.FileChange && Resources.approvalFileTextLabels.has(key) && Object.isString(value);
    const label = this.isTyping && key === Resources.approvalKeysField ? Resources.approvalTypedLabel : Resources.approvalInputLabels.get(key) ?? key;
    return new ApprovalDetail(Object.isString(value) ? label : key, value,
      isFileText ? ApprovalTextForm.FileText : ApprovalTextForm.Value);
  }

  private detailOf(key: string, label: string, value: JsonValue): ApprovalDetail | null {
    return Object.isNull(value) || this.isTold(key, value) ? null : new ApprovalDetail(label, value);
  }

  private isTarget(value: JsonValue): boolean {
    return Object.isString(value) && Object.isString(this.tool) && this.heading === `${Resources.formatApprovalTarget(this.tool)}${value}`;
  }

  private isTold(key: string, value: JsonValue): boolean {
    const prefix = Resources.approvalSummaryPrefixes.get(key);
    return Object.isString(value) && (!Object.isUndefined(prefix) && this.heading === `${prefix}${value}`
      || Resources.approvalRawCommandFields.includes(key) && this.heading === value && this.tool !== value);
  }

  private contentOf(content: JsonValue | undefined, inputs: JsonObject): readonly ApprovalDetail[] {
    const listed: readonly JsonValue[] = Array.isArray(content) ? content : Object.isNullOrUndefined(content) ? [] : [content];
    return listed.flatMap(t => {
      const change = ApprovalInputs.contentChangeOf(t, inputs);
      if (!Object.isNull(change))
        return ApprovalInputs.changesOf(change);
      const text = ApprovalInputs.isObject(t) ? ApprovalInputs.objectIn(t, Resources.approvalCallContentField)[Resources.approvalContentTextField] ?? t : t;
      return text === this.heading ? [] : [new ApprovalDetail(Resources.approvalCallContentField, text)];
    });
  }

  private static contentChangeOf(content: JsonValue, inputs: JsonObject): readonly JsonValue[] | null {
    if (!ApprovalInputs.isObject(content) || content[Resources.approvalContentTypeField] !== Resources.approvalContentDiffType)
      return null;
    const path = content[Resources.approvalPathField];
    const before = content[Resources.approvalContentOldTextField] ?? String.empty;
    const after = content[Resources.approvalContentNewTextField];
    if (!Object.isString(path) || !Object.isString(before) || !Object.isString(after))
      return null;
    if (ApprovalInputs.holdsEdit(inputs, path, before, after))
      return [];
    const isNew = before === String.empty;
    const diff = isNew ? after : [...ApprovalInputs.marked(before, Resources.diffRemovedPrefix), ...ApprovalInputs.marked(after, Resources.diffAddedPrefix)]
      .join(Resources.lineBreak);
    return [{
      [Resources.approvalPathField]: path,
      [Resources.approvalChangeKindField]: isNew ? Resources.addedChangeKind : Resources.approvalUpdateChangeKind,
      [Resources.approvalDiffField]: diff
    }];
  }

  private static isPlaced(locations: JsonValue, told: JsonValue): boolean {
    const paths = ApprovalInputs.pathsIn(told);
    return Array.isArray(locations) && locations.every(t => {
      const path = ApprovalInputs.isObject(t) ? t[Resources.approvalPathField] : null;
      return Object.isString(path) && paths.includes(path);
    });
  }

  private static pathsIn(value: JsonValue): readonly string[] {
    if (Array.isArray(value))
      return value.flatMap(t => ApprovalInputs.pathsIn(t));
    if (!ApprovalInputs.isObject(value))
      return [];
    return Object.entries(value).flatMap(([key, item]) => Object.isString(item)
      ? Resources.approvalEditPathNames.includes(key.replaceAll(Resources.approvalFieldSeparators, String.empty).toLowerCase()) ? [item] : []
      : ApprovalInputs.pathsIn(item));
  }

  private static marked(text: string, mark: string): readonly string[] {
    return text === String.empty ? [] : text.split(Resources.lineBreak).map(t => `${mark}${t}`);
  }

  private static holdsEdit(value: JsonValue, path: string, before: string, after: string): boolean {
    if (!Object.isObject(value))
      return false;
    if (Object.values(value).some(t => ApprovalInputs.holdsEdit(t, path, before, after)))
      return true;
    return ApprovalInputs.isOnly(value, Resources.approvalEditPathNames, path) && ApprovalInputs.isOnly(value, Resources.approvalEditNewNames, after)
      && (ApprovalInputs.isOnly(value, Resources.approvalEditOldNames, before)
        || before === String.empty && ApprovalInputs.valuesOf(value, Resources.approvalEditOldNames).length === 0);
  }

  private static isOnly(edit: object, names: readonly string[], text: string): boolean {
    const values = ApprovalInputs.valuesOf(edit, names);
    return values.length === 1 && values[0] === text;
  }

  private static valuesOf(edit: object, names: readonly string[]): readonly unknown[] {
    return Object.entries(edit).filter(([key]) => names.includes(key.replaceAll(Resources.approvalFieldSeparators, String.empty).toLowerCase()))
      .map(([, value]) => value);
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
        : new ApprovalDetail(Resources.formatApprovalChange(kind, path), diff, ApprovalTextForm.FileText, true);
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

  private static isSame(value: JsonValue, other: JsonValue | undefined): boolean {
    return !Object.isUndefined(other) && ApprovalInputs.sorted(value) === ApprovalInputs.sorted(other);
  }

  private static sorted(value: JsonValue): string {
    return JSON.stringify(value, (_, entry: JsonValue) => ApprovalInputs.isObject(entry)
      ? Object.fromEntries(Object.entries(entry).toSorted(([a], [b]) => a.localeCompare(b))) : entry);
  }

  private static objectIn(request: JsonObject, field: string): JsonObject {
    const value = request[field];
    return ApprovalInputs.isObject(value) ? value : {};
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
