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
import { MessageAuthor } from "../enums/message-author.js";
import { MessageStatus } from "../enums/message-status.js";
import type { Message } from "../models/message.js";
import type { MessageDetail } from "../models/message-detail.js";
import { Resources } from "../resources.js";
import { FileChangeReader } from "./file-change.reader.js";

export class PlainReplyReader {
  private readonly texts: WeakMap<Message, string | null> = new WeakMap();

  public textOf(message: Message): string | null {
    const known = this.texts.get(message);
    if (!Object.isUndefined(known))
      return known;
    const isPlain = message.author === MessageAuthor.Provider && message.status === MessageStatus.Completed && !message.hasEarlierDetails
      && message.attachments.length === 0 && message.details.every(t => PlainReplyReader.isPlain(t))
      && new FileChangeReader().editedFilesOf(message).length === 0;
    const text = isPlain ? message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.paragraphSeparator).trim() : null;
    this.texts.set(message, text);
    return text;
  }

  public saysNothing(message: Message, emptyTexts: ReadonlySet<string>, hasMore: boolean): boolean {
    const text = hasMore ? null : this.textOf(message);
    return !Object.isNull(text) && (text.length === 0 || emptyTexts.has(text));
  }

  public isQuietWake(message: Message, emptyTexts: ReadonlySet<string>, hasMore: boolean): boolean {
    const sources = message.details.map(t => PlainReplyReader.fieldOf(t, Resources.sourceField));
    return sources.includes(Resources.wakeSource) && !sources.includes(Resources.wakeReceivedSource) && this.saysNothing(message, emptyTexts, hasMore);
  }

  private static isPlain(detail: MessageDetail): boolean {
    if (detail.kind === DetailKind.Text && !detail.isPartial || detail.kind === DetailKind.Reasoning)
      return !detail.isNested;
    const source = PlainReplyReader.fieldOf(detail, Resources.sourceField);
    return [Resources.wakeSource, Resources.wakeReceivedSource, Resources.workingTreeSource].some(t => t === source)
      && (PlainReplyReader.fieldOf(detail, Resources.changesNoteField) !== true || PlainReplyReader.fieldOf(detail, Resources.repeatedNoteField) === true);
  }

  private static fieldOf(detail: MessageDetail, field: string): JsonValue | undefined {
    return PlainReplyReader.isJsonObject(detail.payload) ? detail.payload[field] : undefined;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
