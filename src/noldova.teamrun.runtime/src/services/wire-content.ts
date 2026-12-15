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
  ContentClip, DetailKind, FileChangeReader, MessageContentReadParams, MessageDetail, MessageDetailsPageParams, MessagePageParams, MethodName,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { ContentCut } from "../models/content-cut.js";
import { HeldCut } from "../models/held-cut.js";
import { MessageFold } from "../models/message-fold.js";
import { ClippedValue } from "../models/clipped-value.js";
import { StepString } from "../models/step-string.js";
import { Resources } from "../resources.js";

export class WireContent {
  private static readonly LISTS: readonly string[] = [MethodName.MessageList, MethodName.ApprovalList, MethodName.ApprovalListPending];
  private static readonly REPLY_PAGES: readonly string[] = [MethodName.MessageActivityPage, MethodName.MessageChangesPage, MethodName.MessagePlanPage,
    MethodName.MessageSubAgentsPage];
  private static readonly DETAILS_PAGES: readonly string[] = [MethodName.MessageDetailsPage, MethodName.MessageDetailsAfter];

  public static replyOf(method: string, payload: JsonValue, result: JsonValue): JsonValue {
    if (method === MethodName.MessageCutRead && WireContent.isObject(result))
      return WireContent.cutRangeOf(MessageContentReadParams.fromJson(payload), result);
    if (WireContent.DETAILS_PAGES.includes(method))
      return WireContent.detailsPageOf(method, payload, result);
    const shortens = method === MethodName.MessagePage && WireContent.isObject(result) && MessagePageParams.fromJson(payload).shortensSteps;
    const clipped = WireContent.clippedOf(shortens ? WireContent.shortenedPageOf(result) : result);
    if (WireContent.LISTS.includes(method) && WireContent.isArray(clipped))
      return WireContent.fittedOf(clipped);
    if (method === MethodName.MessageListOpen && WireContent.isArray(clipped))
      return clipped.map(t => {
        const details = WireContent.isObject(t) ? t[Resources.wireDetailsField] : undefined;
        if (!WireContent.isObject(t) || !WireContent.isArray(details))
          return t;
        const share = Math.floor((ProtocolResources.messagePageLength - clipped.length - 1) / clipped.length);
        const counted = WireContent.lengthOf(t) > share ? WireContent.countedOf(t, details) : t;
        return WireContent.withKept(counted, details, WireContent.keptOf(counted, details, share, 0));
      });
    if (!WireContent.isObject(clipped) || (method !== MethodName.MessagePage && !WireContent.REPLY_PAGES.includes(method)))
      return clipped;
    const isBackward = Object.isNull(MessagePageParams.fromJson(payload).afterSequence);
    const flag = isBackward ? Resources.wireHasEarlierField : Resources.wireHasLaterField;
    return method === MethodName.MessagePage
      ? WireContent.pageOf(clipped, Resources.wireMessagesField, isBackward, flag) : WireContent.pageOf(clipped, Resources.wireRepliesField, !isBackward, flag);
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
    if (WireContent.isMessage(value) && WireContent.isArray(details)) {
      const length = WireContent.lengthOf(value);
      const whole = WireContent.detailsOf(details, length);
      if (length <= ProtocolResources.messagePageLength && whole.every((t, index) => t === details[index]))
        return value;
      const counted = WireContent.countedOf(value, details);
      const clipped = counted === value ? whole : WireContent.detailsOf(details, WireContent.lengthOf(counted));
      return WireContent.messageOf({ ...counted, [Resources.wireDetailsField]: clipped }, clipped);
    }
    if (WireContent.isApproval(value) || WireContent.isWaiting(value))
      return WireContent.itemOf(value, WireContent.lengthOf(value), WireContent.isApproval(value) ? 0 : ProtocolResources.contentClipLength);
    const listed = value[Resources.wireMessagesField];
    const waiting = WireContent.isArray(listed) ? listed.filter((t): t is JsonObject => WireContent.isObject(t) && WireContent.isWaiting(t)) : [];
    if (WireContent.isArray(listed) && waiting.length === listed.length) {
      const items = WireContent.itemsOf(waiting, WireContent.lengthOf(value), ProtocolResources.contentClipLength);
      const shown = WireContent.fittedOf(items);
      return shown.length === items.length ? { ...value, [Resources.wireMessagesField]: items }
        : { ...value, [Resources.wireMessagesField]: shown, [Resources.wireHasLaterField]: true };
    }
    const detail = value[Resources.wireDetailField];
    if (!Object.isString(value[Resources.wireMessageIdField]) || !WireContent.isDetail(detail))
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, WireContent.clippedOf(entry)]));
    return { ...value, [Resources.wireDetailField]: WireContent.itemOf(detail, WireContent.lengthOf(value), ProtocolResources.contentClipLength) };
  }

  private static cutRangeOf(params: MessageContentReadParams, range: JsonObject): JsonObject {
    const value = range[ProtocolResources.valueField];
    const root = new ContentClip(params.path, 0).segments();
    const shortest = ProtocolResources.contentPreviewLength;
    const strings = WireContent.isArray(value) ? value.flatMap((t, index) => WireContent.valuesOf(t, [...root, params.offset + index], 0, shortest))
      : WireContent.isObject(value) ? Object.entries(value).flatMap(([key, entry]) => WireContent.valuesOf(entry, [...root, key], 0, shortest)) : [];
    const values = strings.toSorted((a, b) => b.wireLength - a.wireLength);
    const chosen: ClippedValue[] = [];
    let total = WireContent.lengthOf(range);
    for (const found of values) {
      if (found.wireLength <= ProtocolResources.contentClipLength && total <= ProtocolResources.messagePageLength)
        break;
      chosen.push(found);
      total -= found.wireLength - ProtocolResources.contentPreviewLength;
    }
    const clipped = chosen.reduce((all, t) => new ContentClip(ContentClip.pathOf([ProtocolResources.valueField,
      ...t.clip.segments().slice(root.length).map((u, index) => index === 0 && Object.isNumber(u) ? u - params.offset : u)]), 0)
      .filledIn(all, WireContent.previewOf(t.value, ProtocolResources.contentPreviewLength)), range);
    return chosen.length === 0 ? range : { ...clipped, [ProtocolResources.clipsField]: chosen.map(t => t.clip.toJson()) };
  }

  private static countedOf(message: JsonObject, details: readonly JsonValue[]): JsonObject {
    if (message[Resources.wireHasEarlierDetailsField] === true || !Object.isUndefined(message[ProtocolResources.filesField]))
      return message;
    const changes = new FileChangeReader();
    const changing = details.filter(t => WireContent.isDetail(t)).filter(t => changes.mayChangeFiles(t[Resources.wirePayloadField] ?? null));
    const files = changes.summariesIn(changing.map(t => MessageDetail.fromJson(t)));
    return files.length === 0 ? message : { ...message, [ProtocolResources.filesField]: files.map(t => t.toJson()) };
  }

  private static detailsPageOf(method: string, payload: JsonValue, message: JsonValue): JsonValue {
    const shortens = method === MethodName.MessageDetailsPage && MessageDetailsPageParams.fromJson(payload).shortensSteps;
    const page = WireContent.clippedOf(shortens ? WireContent.shortStepsOf(message, ProtocolResources.contentShortPreviewLength) : message);
    return WireContent.isObject(page) ? Object.fromEntries(Object.entries(page).filter(([key]) => key !== ProtocolResources.filesField)) : page;
  }

  private static shortenedPageOf(page: JsonObject): JsonObject {
    const read = page[Resources.wireMessagesField];
    const total = WireContent.lengthOf(page);
    if (!WireContent.isArray(read) || total <= ProtocolResources.messagePageLength)
      return page;
    const messages = read.map(t => {
      const details = WireContent.isObject(t) && WireContent.isMessage(t) ? t[Resources.wireDetailsField] : undefined;
      return WireContent.isObject(t) && WireContent.isArray(details) ? WireContent.countedOf(t, details) : t;
    });
    const strings = messages.flatMap(t => WireContent.stepStringsOf(t));
    const last = Resources.wireStepPreviewLengths.length - 1;
    let shortened = messages;
    for (const [index, length] of Resources.wireStepPreviewLengths.entries()) {
      if (index < last && total - strings.reduce((sum, t) => sum + t.savedAt(length), 0) > ProtocolResources.messagePageLength)
        continue;
      shortened = messages.map(t => WireContent.shortStepsOf(t, length));
      const shown = { ...page, [Resources.wireMessagesField]: shortened };
      if (WireContent.lengthOf(shown) <= ProtocolResources.messagePageLength)
        return shown;
    }
    return WireContent.foldedPageOf({ ...page, [Resources.wireMessagesField]: shortened }, shortened);
  }

  private static foldedPageOf(page: JsonObject, messages: readonly JsonValue[]): JsonObject {
    const folds = messages.flatMap(t => WireContent.foldsOf(t));
    const flagLength = WireContent.lengthOf({ [Resources.wireHasEarlierDetailsField]: true });
    const shown = folds.reduce((sum, t) => sum - t.length + flagLength, WireContent.lengthOf(page));
    const share = WireContent.shareOf(folds.map(t => t.length), ProtocolResources.messagePageLength - shown);
    const folded = new Map<JsonValue, JsonObject>(folds.filter(t => t.length > share).map(t => [t.message, WireContent.foldedOf(t, share)]));
    return { ...page, [Resources.wireMessagesField]: messages.map(t => {
      const found = folded.get(t);
      return Object.isUndefined(found) ? t : found;
    }) };
  }

  private static foldsOf(message: JsonValue): MessageFold[] {
    const details = WireContent.isObject(message) ? message[Resources.wireDetailsField] : undefined;
    if (!WireContent.isObject(message) || !WireContent.isArray(details))
      return [];
    const steps = new Set(WireContent.stepsOf(details));
    const folded = details.slice(0, -1).filter(t => WireContent.isObject(t)).filter(t => steps.has(t)
      || t[Resources.wireKindField] === DetailKind.Reasoning || Object.isNumber(t[ProtocolResources.parentSequenceField]));
    return [new MessageFold(message, details, folded, folded.reduce((sum, t) => sum + WireContent.lengthOf(t) + 1, 0))];
  }

  private static shareOf(lengths: readonly number[], room: number): number {
    let before = 0;
    const shares = lengths.toSorted((a, b) => a - b).map((t, index) => {
      const share = Math.floor((room - before) / (lengths.length - index));
      before += t;
      return share;
    });
    return Math.max(0, ...shares);
  }

  private static foldedOf(fold: MessageFold, share: number): JsonObject {
    let length = 0;
    const left = new Set<JsonValue>(fold.steps.toReversed().filter(t => {
      length += WireContent.lengthOf(t) + 1;
      return length > share;
    }));
    return { ...fold.message, [Resources.wireDetailsField]: fold.details.filter(t => !left.has(t)), [Resources.wireHasEarlierDetailsField]: true };
  }

  private static shortStepsOf(message: JsonValue, length: number): JsonValue {
    const details = WireContent.isObject(message) ? message[Resources.wireDetailsField] : undefined;
    if (!WireContent.isObject(message) || !WireContent.isArray(details))
      return message;
    const steps = new Set(WireContent.stepsOf(details));
    return { ...message, [Resources.wireDetailsField]: details.map(t => WireContent.isObject(t) && steps.has(t) ? WireContent.shortStepOf(t, length) : t) };
  }

  private static stepsOf(details: readonly JsonValue[]): JsonObject[] {
    const ownCalls = new Set(details.filter(t => WireContent.isOwnCall(t)).map(t => WireContent.payloadFieldOf(t, ProtocolResources.toolUseIdField)));
    ownCalls.delete(undefined);
    return details.filter(t => WireContent.isObject(t)).filter(t => WireContent.isStep(t) && !WireContent.isOwnCall(t)
      && !ownCalls.has(WireContent.payloadFieldOf(t, ProtocolResources.toolUseIdField)));
  }

  private static stepStringsOf(message: JsonValue): StepString[] {
    const details = WireContent.isObject(message) ? message[Resources.wireDetailsField] : undefined;
    if (!WireContent.isArray(details))
      return [];
    const strings: StepString[] = [];
    for (const step of WireContent.stepsOf(details)) {
      const text = step[Resources.wireTextField] ?? String.empty;
      WireContent.collectStrings(text, [Resources.wireTextField], WireContent.leastTextOf(step, text), strings);
      WireContent.collectStrings(step[Resources.wirePayloadField] ?? null, [Resources.wirePayloadField], 0, strings);
    }
    return strings;
  }

  private static collectStrings(value: JsonValue, segments: readonly (string | number)[], least: number, strings: StepString[]): void {
    if (Object.isString(value)) {
      if (!Resources.wireWholeStepFields.includes(String(segments.at(-1))))
        strings.push(new StepString(value.length, WireContent.lengthOf(value), Math.max(least, WireContent.leastOf(value, segments)),
          WireContent.lengthOf(new ContentClip(ContentClip.pathOf(segments), value.length).toJson()) + 1));
      return;
    }
    if (WireContent.isArray(value))
      value.forEach((t, index) => WireContent.collectStrings(t, [...segments, index], least, strings));
    else if (WireContent.isObject(value))
      Object.entries(value).forEach(([key, entry]) => WireContent.collectStrings(entry, [...segments, key], least, strings));
  }

  private static leastTextOf(step: JsonObject, text: JsonValue): number {
    const titled = [DetailKind.Command, DetailKind.FileChange].some(t => t === step[Resources.wireKindField]);
    return Object.isString(text) && titled ? WireContent.firstLineOf(text) : 0;
  }

  private static leastOf(value: string, segments: readonly (string | number)[]): number {
    return segments.at(-1) === ProtocolResources.patchField ? WireContent.firstLineOf(value) : 0;
  }

  private static firstLineOf(text: string): number {
    return text.split(ProtocolResources.lineSeparator, 1).join(String.empty).length;
  }

  private static shortStepOf(step: JsonObject, length: number): JsonObject {
    const clips: JsonValue[] = [];
    const text = step[Resources.wireTextField] ?? String.empty;
    const shortened = { ...step,
      [Resources.wireTextField]: WireContent.shortValueOf(text, [Resources.wireTextField], Math.max(length, WireContent.leastTextOf(step, text)), clips),
      [Resources.wirePayloadField]: WireContent.shortValueOf(step[Resources.wirePayloadField] ?? null, [Resources.wirePayloadField], length, clips) };
    return clips.length === 0 ? step : { ...shortened, [ProtocolResources.clipsField]: clips };
  }

  private static shortValueOf(value: JsonValue, segments: readonly (string | number)[], length: number, clips: JsonValue[]): JsonValue {
    if (Object.isString(value)) {
      if (value.length <= Math.max(length, Resources.wireStepWholeLength) || Resources.wireWholeStepFields.includes(String(segments.at(-1))))
        return value;
      const shown = Math.max(length, WireContent.leastOf(value, segments));
      if (value.length <= shown)
        return value;
      clips.push(new ContentClip(ContentClip.pathOf(segments), value.length).toJson());
      return WireContent.previewOf(value, shown);
    }
    if (WireContent.isArray(value))
      return value.map((t, index) => WireContent.shortValueOf(t, [...segments, index], length, clips));
    return WireContent.isObject(value)
      ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, WireContent.shortValueOf(entry, [...segments, key], length, clips)])) : value;
  }

  private static isStep(detail: JsonObject): boolean {
    return [DetailKind.Command, DetailKind.FileChange].some(t => t === detail[Resources.wireKindField]) || (detail[Resources.wireKindField] === DetailKind.Note
      && [ProtocolResources.toolField, ProtocolResources.toolUseIdField].some(t => Object.isString(WireContent.payloadFieldOf(detail, t))));
  }

  private static isOwnCall(detail: JsonValue): boolean {
    return [ProtocolResources.toolField, ProtocolResources.servedToolField].map(t => WireContent.payloadFieldOf(detail, t))
      .some(t => Object.isString(t) && t.includes(Resources.wireOwnToolPrefix));
  }

  private static payloadFieldOf(detail: JsonValue, field: string): JsonValue | undefined {
    const payload = WireContent.isObject(detail) ? detail[Resources.wirePayloadField] : undefined;
    return WireContent.isObject(payload) ? payload[field] : undefined;
  }

  private static pageOf(page: JsonObject, field: string, fromEnd: boolean, flag: string): JsonObject {
    const items = page[field];
    if (!WireContent.isArray(items))
      return page;
    const shown = WireContent.fittedOf(fromEnd ? items.toReversed() : items);
    return shown.length === items.length ? page : { ...page, [field]: fromEnd ? shown.toReversed() : shown, [flag]: true };
  }

  private static fittedOf(messages: readonly JsonValue[]): JsonValue[] {
    let length = 0;
    const over = messages.findIndex(t => {
      length += WireContent.lengthOf(t);
      return length > ProtocolResources.messagePageLength;
    });
    return over < 0 ? [...messages] : messages.slice(0, Math.max(1, over));
  }

  private static messageOf(message: JsonObject, details: readonly JsonValue[]): JsonObject {
    const count = WireContent.keptOf(message, details, ProtocolResources.messagePageLength, 1);
    const cut = WireContent.withKept(message, details, count);
    const [only, ...rest] = details.slice(details.length - count);
    if (rest.length > 0 || !WireContent.isObject(only) || WireContent.lengthOf(cut) <= ProtocolResources.messagePageLength)
      return cut;
    return { ...cut, [Resources.wireDetailsField]: [WireContent.fitOf(only, ProtocolResources.messagePageLength - WireContent.lengthOf(cut) + WireContent.lengthOf(only))] };
  }

  private static keptOf(message: JsonObject, details: readonly JsonValue[], length: number, least: number): number {
    if (WireContent.lengthOf(message) <= length)
      return details.length;
    let total = WireContent.lengthOf({ ...message, [Resources.wireDetailsField]: [], [Resources.wireHasEarlierDetailsField]: true });
    const over = details.toReversed().findIndex(t => {
      total += WireContent.lengthOf(t) + 1;
      return total > length;
    });
    return Math.max(least, over);
  }

  private static withKept(message: JsonObject, details: readonly JsonValue[], count: number): JsonObject {
    return count < details.length
      ? { ...message, [Resources.wireDetailsField]: details.slice(details.length - count), [Resources.wireHasEarlierDetailsField]: true } : message;
  }

  private static fitOf(item: JsonObject, length: number): JsonObject {
    if (WireContent.lengthOf(item) <= length)
      return item;
    const shortened = WireContent.shortenedOf(item, length);
    return WireContent.lengthOf(shortened) <= length ? shortened : WireContent.cutOf(shortened, length);
  }

  private static shortenedOf(item: JsonObject, length: number): JsonObject {
    const held = item[ProtocolResources.clipsField];
    const clips = WireContent.isArray(held) ? held : [];
    const paths = new Set(clips.map(t => ContentClip.fromJson(t).path));
    const values = WireContent.valuesOf(item, [], 0, ProtocolResources.contentShortPreviewLength).toSorted((a, b) => b.value.length - a.value.length);
    const chosen: ClippedValue[] = [];
    let total = WireContent.lengthOf(item);
    for (const value of values) {
      if (total <= length)
        break;
      chosen.push(value);
      total -= WireContent.lengthOf(value.value) - WireContent.lengthOf(WireContent.previewOf(value.value, ProtocolResources.contentShortPreviewLength));
    }
    const fresh = chosen.filter(t => !paths.has(t.clip.path)).map(t => t.clip.toJson());
    const marked = fresh.length === 0 ? item : { ...item, [ProtocolResources.clipsField]: [...clips, ...fresh] };
    return chosen.reduce((all, t) => t.clip.filledIn(all, WireContent.previewOf(t.value, ProtocolResources.contentShortPreviewLength)), marked);
  }

  private static cutOf(item: JsonObject, length: number): JsonObject {
    const cuts: JsonValue[] = [];
    const cut = WireContent.entriesCutOf(WireContent.entriesCutOf(item, cuts, length, true), cuts, length, false);
    const fitted = cuts.length === 0 ? cut : { ...cut, [ProtocolResources.cutsField]: cuts };
    const payload = item[Resources.wirePayloadField];
    const count = WireContent.isArray(payload) ? payload.length : WireContent.isObject(payload) ? Object.keys(payload).length : 0;
    if (WireContent.lengthOf(fitted) <= length || count === 0)
      return fitted;
    const whole = new ContentClip(ContentClip.pathOf([Resources.wirePayloadField]), count);
    const clips = item[ProtocolResources.clipsField];
    const kept = WireContent.isArray(clips) ? { [ProtocolResources.clipsField]: clips.filter(t => !ContentClip.fromJson(t).path.startsWith(whole.path)) } : {};
    return { ...item, ...kept, [Resources.wirePayloadField]: WireContent.isArray(payload) ? [] : {}, [ProtocolResources.cutsField]: [whole.toJson()] };
  }

  private static entriesCutOf(item: JsonObject, cuts: JsonValue[], length: number, isArrays: boolean): JsonObject {
    const under = ContentClip.pathOf([Resources.wirePayloadField]);
    let cut = item;
    for (;;) {
      const total = WireContent.lengthOf({ ...cut, [ProtocolResources.cutsField]: cuts });
      const clips = cut[ProtocolResources.clipsField];
      const heldCuts = cuts.map(t => WireContent.heldOf(t));
      const heldClips = WireContent.isArray(clips) ? clips.map(t => WireContent.heldOf(t)) : [];
      const held = [...heldCuts, ...heldClips];
      const found: ContentCut[] = [];
      WireContent.measuredOf(cut, [], found);
      const comma = cuts.length > 0 ? 1 : 0;
      const open = found.filter(t => t.clip.path.startsWith(under) && WireContent.isArray(t.value) === isArrays && !heldCuts.some(u => u.clip.path === t.clip.path))
        .map(t => WireContent.withHeld(t, held)).filter(t => t.length - 2 > WireContent.lengthOf(t.clip.toJson()) + comma);
      if (total <= length || open.length === 0)
        return cut;
      const freedOf = (container: ContentCut): number => container.length - 2 - WireContent.lengthOf(container.clip.toJson()) - comma;
      const holding = open.filter(t => freedOf(t) >= total - length);
      const container = holding.length > 0 ? holding.reduce((a, b) => b.length < a.length ? b : a) : open.reduce((a, b) => freedOf(b) > freedOf(a) ? b : a);
      let rest = total + WireContent.lengthOf(container.clip.toJson()) + comma;
      let kept = container.sizes.length;
      for (const size of container.sizes.toReversed()) {
        if (rest <= length)
          break;
        rest -= size;
        kept--;
      }
      const isLeft = (t: HeldCut): boolean => {
        const child = WireContent.childOf(container, t.clip);
        return Object.isNull(child) || child < kept;
      };
      cuts.splice(0, cuts.length, ...heldCuts.filter(isLeft).map(t => t.entry), container.clip.toJson());
      cut = container.clip.filledIn(cut, WireContent.keptEntriesOf(container.value, kept));
      if (heldClips.length > 0)
        cut = { ...cut, [ProtocolResources.clipsField]: heldClips.filter(isLeft).map(t => t.entry) };
    }
  }

  private static heldOf(entry: JsonValue): HeldCut {
    return new HeldCut(ContentClip.fromJson(entry), entry, WireContent.lengthOf(entry) + 1);
  }

  private static withHeld(container: ContentCut, held: readonly HeldCut[]): ContentCut {
    const extra = new Map<number, number>();
    for (const t of held) {
      const child = WireContent.childOf(container, t.clip);
      if (!Object.isNull(child))
        extra.set(child, (extra.get(child) ?? 0) + t.length);
    }
    if (extra.size === 0)
      return container;
    const sizes = container.sizes.map((t, index) => t + (extra.get(index) ?? 0));
    return new ContentCut(container.clip, container.value, sizes.reduce((sum, t) => sum + t, 2), sizes);
  }

  private static childOf(container: ContentCut, clip: ContentClip): number | null {
    if (!clip.path.startsWith(container.clip.path))
      return null;
    const child = clip.segments()[container.clip.segments().length];
    return Object.isNumber(child) ? child : Object.keys(container.value).indexOf(String(child));
  }

  private static measuredOf(value: JsonValue, segments: readonly (string | number)[], found: ContentCut[]): number {
    if (!WireContent.isArray(value) && !WireContent.isObject(value))
      return WireContent.lengthOf(value);
    const sizes = WireContent.isArray(value)
      ? value.map((t, index) => WireContent.measuredOf(t, [...segments, index], found) + (index > 0 ? 1 : 0))
      : Object.entries(value).map(([key, entry], index) => WireContent.measuredOf(entry, [...segments, key], found) + WireContent.lengthOf(key) + 1 + (index > 0 ? 1 : 0));
    const length = sizes.reduce((sum, t) => sum + t, 2);
    if (segments.length > 0)
      found.push(new ContentCut(new ContentClip(ContentClip.pathOf(segments), sizes.length), value, length, sizes));
    return length;
  }

  private static keptEntriesOf(value: readonly JsonValue[] | JsonObject, count: number): JsonValue {
    return WireContent.isArray(value) ? value.slice(0, count) : Object.fromEntries(Object.entries(value).slice(0, count));
  }

  private static detailsOf(details: readonly JsonValue[], length: number): JsonValue[] {
    const clipped = WireContent.clippedValuesOf(details, length, ProtocolResources.contentClipLength);
    return details.map((t, index) => {
      const own = clipped.filter(u => u.detail === index);
      return WireContent.isObject(t) && own.length > 0 ? WireContent.withClips(t, own) : t;
    });
  }

  private static itemsOf(items: readonly JsonObject[], length: number, clipLength: number): JsonObject[] {
    const clipped = WireContent.clippedValuesOf(items, length, clipLength);
    return items.map((t, index) => {
      const own = clipped.filter(u => u.detail === index);
      return WireContent.fitOf(own.length === 0 ? t : WireContent.withClips(t, own), ProtocolResources.messagePageLength);
    });
  }

  private static itemOf(item: JsonObject, length: number, clipLength: number): JsonObject {
    const clipped = WireContent.clippedValuesOf([item], length, clipLength);
    return WireContent.fitOf(clipped.length === 0 ? item : WireContent.withClips(item, clipped), ProtocolResources.messagePageLength);
  }

  private static clippedValuesOf(details: readonly JsonValue[], length: number, clipLength: number): ClippedValue[] {
    const values = details.flatMap((t, index) => WireContent.isObject(t) ? WireContent.valuesOf(t, [], index, ProtocolResources.contentPreviewLength) : [])
      .toSorted((a, b) => b.wireLength - a.wireLength);
    const clipped: ClippedValue[] = [];
    let total = length;
    for (const value of values) {
      const fits = value.wireLength <= clipLength && total <= ProtocolResources.messagePageLength;
      if (fits)
        break;
      clipped.push(value);
      total -= value.wireLength - ProtocolResources.contentPreviewLength;
    }
    return clipped;
  }

  private static withClips(detail: JsonObject, values: readonly ClippedValue[]): JsonObject {
    const held = detail[ProtocolResources.clipsField];
    const marked = { ...detail, [ProtocolResources.clipsField]: [...(WireContent.isArray(held) ? held : []), ...values.map(t => t.clip.toJson())] };
    return values.reduce((all, t) => t.clip.filledIn(all, WireContent.previewOf(t.value, ProtocolResources.contentPreviewLength)), marked);
  }

  private static valuesOf(value: JsonValue, segments: readonly (string | number)[], detail: number, shortest: number): ClippedValue[] {
    if (Object.isString(value))
      return value.length <= shortest ? [] : [new ClippedValue(detail, new ContentClip(ContentClip.pathOf(segments), value.length), value,
        value.length > ProtocolResources.contentClipLength ? value.length : WireContent.lengthOf(value))];
    if (WireContent.isArray(value))
      return value.flatMap((t, index) => WireContent.valuesOf(t, [...segments, index], detail, shortest));
    if (!WireContent.isObject(value))
      return [];
    return Object.entries(value).filter(([key]) => segments.length > 0 || (key !== ProtocolResources.clipsField && key !== ProtocolResources.cutsField))
      .flatMap(([key, entry]) => WireContent.valuesOf(entry, [...segments, key], detail, shortest));
  }

  private static previewOf(value: string, end: number): string {
    const code = value.charCodeAt(end - 1);
    return value.slice(0, code >= Resources.firstHighSurrogate && code <= Resources.lastHighSurrogate ? end - 1 : end);
  }

  private static isMessage(value: JsonObject): boolean {
    return Object.isString(value[Resources.wireIdField]) && Object.isString(value[Resources.wireChatIdField]) && Object.isNumber(value[Resources.wireSequenceField])
      && Object.isString(value[Resources.wireAuthorField]);
  }

  private static isApproval(value: JsonObject): boolean {
    return Object.isString(value[Resources.wireMessageIdField]) && Object.isString(value[Resources.wireNativeKindField])
      && WireContent.isArray(value[Resources.wireOptionsField]);
  }

  private static isWaiting(value: JsonObject): boolean {
    const message = value[Resources.wireMessageField];
    return Object.isString(value[Resources.wireDeliveryField]) && WireContent.isObject(message) && Object.isString(message[Resources.wireTextField]);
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
