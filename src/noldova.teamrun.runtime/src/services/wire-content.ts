/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { ContentClip, MessagePageParams, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ClippedValue } from "../models/clipped-value.js";
import { Resources } from "../resources.js";

export class WireContent {
  public static replyOf(method: string, payload: JsonValue, result: JsonValue): JsonValue {
    const clipped = WireContent.clippedOf(result);
    if (method === MethodName.MessageList && WireContent.isArray(clipped))
      return WireContent.fittedOf(clipped);
    return method === MethodName.MessagePage && WireContent.isObject(clipped)
      ? WireContent.pageOf(clipped, Object.isNull(MessagePageParams.fromJson(payload).afterSequence)) : clipped;
  }

  public static eventOf(payload: JsonValue): JsonValue {
    return WireContent.clippedOf(payload);
  }

  public static lengthOf(value: JsonValue): number {
    return JSON.stringify(value).length;
  }

  private static clippedOf(value: JsonValue): JsonValue {
    if (WireContent.isArray(value))
      return value.map(t => WireContent.clippedOf(t));
    if (!WireContent.isObject(value))
      return value;
    const details = value[Resources.wireDetailsField];
    if (WireContent.isMessage(value) && WireContent.isArray(details))
      return { ...value, [Resources.wireDetailsField]: WireContent.detailsOf(details, WireContent.lengthOf(value)) };
    const detail = value[Resources.wireDetailField];
    if (!Object.isString(value[Resources.wireMessageIdField]) || !WireContent.isDetail(detail))
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, WireContent.clippedOf(entry)]));
    const values = WireContent.clippedValuesOf([detail], WireContent.lengthOf(value));
    return { ...value, [Resources.wireDetailField]: values.length === 0 ? detail : WireContent.withClips(detail, values) };
  }

  private static pageOf(page: JsonObject, isBackward: boolean): JsonObject {
    const messages = page[Resources.wireMessagesField];
    if (!WireContent.isArray(messages))
      return page;
    const shown = WireContent.fittedOf(isBackward ? messages.toReversed() : messages);
    if (shown.length === messages.length)
      return page;
    return {
      ...page,
      [Resources.wireMessagesField]: isBackward ? shown.toReversed() : shown,
      ...(isBackward ? { [Resources.wireHasEarlierField]: true } : { [Resources.wireHasLaterField]: true })
    };
  }

  private static fittedOf(messages: readonly JsonValue[]): JsonValue[] {
    let length = 0;
    const over = messages.findIndex(t => {
      length += WireContent.lengthOf(t);
      return length > ProtocolResources.messagePageLength;
    });
    return over < 0 ? [...messages] : messages.slice(0, Math.max(1, over));
  }

  private static detailsOf(details: readonly JsonValue[], length: number): JsonValue[] {
    const clipped = WireContent.clippedValuesOf(details, length);
    return details.map((t, index) => {
      const own = clipped.filter(u => u.detail === index);
      return WireContent.isObject(t) && own.length > 0 ? WireContent.withClips(t, own) : t;
    });
  }

  private static clippedValuesOf(details: readonly JsonValue[], length: number): ClippedValue[] {
    const values = details.flatMap((t, index) => WireContent.isObject(t) ? WireContent.valuesOf(t, [], index) : [])
      .toSorted((a, b) => b.wireLength - a.wireLength);
    const clipped: ClippedValue[] = [];
    let total = length;
    for (const value of values) {
      const fits = value.wireLength <= ProtocolResources.contentClipLength && total <= ProtocolResources.messagePageLength;
      if (fits || value.wireLength <= ProtocolResources.contentPreviewLength)
        break;
      clipped.push(value);
      total -= value.wireLength - ProtocolResources.contentPreviewLength;
    }
    return clipped;
  }

  private static withClips(detail: JsonObject, values: readonly ClippedValue[]): JsonValue {
    const held = detail[ProtocolResources.clipsField];
    const marked = { ...detail, [ProtocolResources.clipsField]: [...(WireContent.isArray(held) ? held : []), ...values.map(t => t.clip.toJson())] };
    return values.reduce<JsonValue>((all, t) => t.clip.filled(all, WireContent.previewOf(t.value)), marked);
  }

  private static valuesOf(value: JsonValue, segments: readonly (string | number)[], detail: number): ClippedValue[] {
    if (Object.isString(value))
      return value.length <= ProtocolResources.contentPreviewLength ? [] : [new ClippedValue(detail, new ContentClip(ContentClip.pathOf(segments), value.length), value,
        value.length > ProtocolResources.contentClipLength ? value.length : WireContent.lengthOf(value))];
    if (WireContent.isArray(value))
      return value.flatMap((t, index) => WireContent.valuesOf(t, [...segments, index], detail));
    if (!WireContent.isObject(value))
      return [];
    return Object.entries(value).filter(([key]) => segments.length > 0 || key !== ProtocolResources.clipsField)
      .flatMap(([key, entry]) => WireContent.valuesOf(entry, [...segments, key], detail));
  }

  private static previewOf(value: string): string {
    const end = ProtocolResources.contentPreviewLength;
    const code = value.charCodeAt(end - 1);
    return value.slice(0, code >= Resources.firstHighSurrogate && code <= Resources.lastHighSurrogate ? end - 1 : end);
  }

  private static isMessage(value: JsonObject): boolean {
    return Object.isString(value[Resources.wireIdField]) && Object.isString(value[Resources.wireChatIdField]) && Object.isNumber(value[Resources.wireSequenceField])
      && Object.isString(value[Resources.wireAuthorField]);
  }

  private static isDetail(value: JsonValue | undefined): value is JsonObject {
    return WireContent.isObject(value) && Object.isNumber(value[Resources.wireSequenceField]) && Object.isString(value[Resources.wireKindField])
      && Object.isString(value[Resources.wireTextField]);
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static isArray(value: JsonValue | undefined): value is readonly JsonValue[] {
    return Array.isArray(value);
  }
}
