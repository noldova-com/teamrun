/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";

import { PermissionDetailKind } from "../enums/permission-detail-kind.js";
import { PermissionRisk } from "../enums/permission-risk.js";
import { Resources } from "../resources.js";
import { PermissionDetail } from "./permission-detail.js";
import { TypedSummary } from "./typed-summary.js";

export class PermissionPayload {
  public readonly module: string;
  public readonly subject: string | null;
  public readonly risk: PermissionRisk;
  public readonly details: readonly PermissionDetail[];
  public readonly served: { readonly tool: string; readonly input: JsonObject } | null;

  public constructor(module: string, subject: string | null, risk: PermissionRisk, details: readonly PermissionDetail[],
    served: { readonly tool: string; readonly input: JsonObject } | null = null) {
    ArgumentException.throwIfNullOrWhitespace(module, Resources.moduleField);
    if (!Object.isNull(served))
      ArgumentException.throwIfNullOrWhitespace(served.tool, Resources.servedToolField);

    this.module = module;
    this.subject = subject;
    this.risk = risk;
    this.details = [...details];
    this.served = Object.isNull(served) ? null : { tool: served.tool, input: served.input };
  }

  public static fromJson(value: unknown, path?: string): PermissionPayload {
    const reader = JsonReader.fromValue(value, path);
    return new PermissionPayload(
      reader.readNonBlankString(Resources.moduleField),
      reader.readNullableString(Resources.subjectField),
      reader.readOneOf(Resources.riskField, Object.values(PermissionRisk)),
      reader.readObjectArray(Resources.detailsField).map(t => PermissionDetail.fromReader(t)),
      reader.hasField(Resources.servedToolField)
        ? { tool: reader.readNonBlankString(Resources.servedToolField), input: reader.readObject(Resources.servedInputField).toJson() } : null);
  }

  public isCallOf(tool: JsonValue | undefined, input: JsonValue | undefined): boolean {
    return !Object.isNull(this.served) && tool === this.served.tool && !Object.isUndefined(input)
      && PermissionPayload.canonical(input, tool) === PermissionPayload.canonical(this.served.input, tool);
  }

  public withoutTypedText(): PermissionPayload {
    const typed = Resources.typedDetailLabels.get(this.module) ?? [];
    const served = this.served;
    if (Object.isNull(served))
      return this.details.some(t => typed.includes(t.label)) ? this.withHiddenDetails([], null) : this;
    const field = Resources.hiddenInputFields.get(served.tool);
    if (Object.isUndefined(field))
      return this;
    const input = TypedSummary.hideIn(served.tool, served.input);
    const reasons = input === served.input ? Resources.typedReasonLabels : [];
    return this.withHiddenDetails(reasons, { tool: served.tool, input: PermissionPayload.masked(input, field) });
  }

  public toJson(): JsonObject {
    return {
      [Resources.moduleField]: this.module,
      [Resources.subjectField]: this.subject,
      [Resources.riskField]: this.risk,
      [Resources.detailsField]: this.details.map(t => t.toJson()),
      ...Object.isNull(this.served) ? {} : { [Resources.servedToolField]: this.served.tool, [Resources.servedInputField]: this.served.input }
    };
  }

  private withHiddenDetails(reasons: readonly string[], served: { readonly tool: string; readonly input: JsonObject } | null): PermissionPayload {
    const untyped = Resources.untypedDetailLabels.get(this.module);
    const details = Object.isUndefined(untyped) ? this.details : this.details.map(t => Object.isNull(t.value)
      || untyped.includes(t.label) || reasons.includes(t.label) ? t : new PermissionDetail(t.label, PermissionDetailKind.Secret, null));
    return new PermissionPayload(this.module, this.subject, this.risk, details, served);
  }

  private static canonical(value: JsonValue, tool: string): string {
    const hidden = Resources.hiddenInputFields.get(tool);
    const shown = PermissionPayload.isJsonObject(value) ? TypedSummary.hideIn(tool, value) : value;
    return JSON.stringify(shown, (key, entry: unknown) => key === hidden ? null : Object.isObject(entry) && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).toSorted(([a], [b]) => a.localeCompare(b))) : entry);
  }

  private static masked(value: JsonObject, field: string): JsonObject {
    return Object.fromEntries(Object.entries(value).map(([name, entry]) =>
      [name, name === field ? Resources.maskedText : PermissionPayload.maskedEntry(entry, field)]));
  }

  private static maskedEntry(value: JsonValue, field: string): JsonValue {
    if (Array.isArray(value))
      return value.map(t => PermissionPayload.maskedEntry(t, field));
    return PermissionPayload.isJsonObject(value) ? PermissionPayload.masked(value, field) : value;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
