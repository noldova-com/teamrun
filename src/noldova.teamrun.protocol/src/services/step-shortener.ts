/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { DetailKind } from "../enums/detail-kind.js";
import { ContentClip } from "../models/content-clip.js";
import { Resources } from "../resources.js";

export class StepShortener {
  public static stepsIn(details: readonly JsonValue[]): JsonObject[] {
    const ownCalls = new Set(details.filter(t => StepShortener.isOwnCall(t)).map(t => StepShortener.payloadFieldOf(t, Resources.toolUseIdField)));
    ownCalls.delete(undefined);
    return details.filter(t => StepShortener.isObject(t)).filter(t => StepShortener.isStep(t) && !StepShortener.isOwnCall(t)
      && !ownCalls.has(StepShortener.payloadFieldOf(t, Resources.toolUseIdField)));
  }

  public static shortened(step: JsonObject, length: number): JsonObject {
    const listed = step[Resources.clipsField];
    const held = StepShortener.isArray(listed) ? listed.map(t => ContentClip.fromJson(t)) : [];
    const clips: ContentClip[] = [];
    const text = step[Resources.textField] ?? String.empty;
    const shortened = { ...step,
      [Resources.textField]: StepShortener.shortValueOf(text, [Resources.textField], Math.max(length, StepShortener.leastTextOf(step, text)), held, clips),
      [Resources.payloadField]: StepShortener.shortValueOf(step[Resources.payloadField] ?? null, [Resources.payloadField], length, held, clips) };
    if (clips.length === 0)
      return step;
    const paths = new Set(clips.map(t => t.path));
    return { ...shortened, [Resources.clipsField]: [...held.filter(t => !paths.has(t.path)), ...clips].map(t => t.toJson()) };
  }

  public static leastTextOf(step: JsonObject, text: JsonValue): number {
    const titled = [DetailKind.Command, DetailKind.FileChange].some(t => t === step[Resources.kindField]);
    return Object.isString(text) && titled ? StepShortener.firstLineOf(text) : 0;
  }

  public static leastOf(value: string, segments: readonly (string | number)[]): number {
    return segments.at(-1) === Resources.patchField ? StepShortener.firstLineOf(value) : 0;
  }

  public static staysWhole(segments: readonly (string | number)[]): boolean {
    return Resources.wholeStepFields.includes(String(segments.at(-1)));
  }

  public static previewOf(value: string, end: number): string {
    const code = value.charCodeAt(end - 1);
    return value.slice(0, code >= Resources.firstHighSurrogate && code <= Resources.lastHighSurrogate ? end - 1 : end);
  }

  private static firstLineOf(text: string): number {
    return text.split(Resources.lineSeparator, 1).join(String.empty).length;
  }

  private static shortValueOf(value: JsonValue, segments: readonly (string | number)[], length: number, held: readonly ContentClip[],
    clips: ContentClip[]): JsonValue {
    if (Object.isString(value)) {
      if (value.length <= Math.max(length, Resources.contentShortPreviewLength) || StepShortener.staysWhole(segments))
        return value;
      const shown = Math.max(length, StepShortener.leastOf(value, segments));
      if (value.length <= shown)
        return value;
      const path = ContentClip.pathOf(segments);
      const known = held.find(t => t.path === path);
      clips.push(Object.isUndefined(known) ? new ContentClip(path, value.length) : known);
      return StepShortener.previewOf(value, shown);
    }
    if (StepShortener.isArray(value))
      return value.map((t, index) => StepShortener.shortValueOf(t, [...segments, index], length, held, clips));
    return StepShortener.isObject(value)
      ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, StepShortener.shortValueOf(entry, [...segments, key], length, held, clips)]))
      : value;
  }

  private static isStep(detail: JsonObject): boolean {
    return [DetailKind.Command, DetailKind.FileChange].some(t => t === detail[Resources.kindField]) || (detail[Resources.kindField] === DetailKind.Note
      && [Resources.toolField, Resources.toolUseIdField].some(t => Object.isString(StepShortener.payloadFieldOf(detail, t))));
  }

  private static isOwnCall(detail: JsonValue): boolean {
    return [Resources.toolField, Resources.servedToolField].map(t => StepShortener.payloadFieldOf(detail, t))
      .some(t => Object.isString(t) && t.includes(Resources.ownToolPrefix));
  }

  private static payloadFieldOf(detail: JsonValue, field: string): JsonValue | undefined {
    const payload = StepShortener.isObject(detail) ? detail[Resources.payloadField] : undefined;
    return StepShortener.isObject(payload) ? payload[field] : undefined;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static isArray(value: JsonValue | undefined): value is readonly JsonValue[] {
    return Array.isArray(value);
  }
}
