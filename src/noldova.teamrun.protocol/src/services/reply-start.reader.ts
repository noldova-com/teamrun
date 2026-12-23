/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { MessageAuthor } from "../enums/message-author.js";
import { MessageStatus } from "../enums/message-status.js";
import type { Message } from "../models/message.js";
import { Resources } from "../resources.js";

export class ReplyStartReader {
  private static readonly statuses: ReadonlySet<JsonValue | undefined> = new Set(Object.values(MessageStatus));

  public isFromAnotherChat(message: Message): boolean {
    if (message.author !== MessageAuthor.User || message.details.some(t => Object.isString(ReplyStartReader.payloadOf(t.payload)[Resources.steeredIntoField])))
      return false;
    const wake = ReplyStartReader.wakeOf(message);
    if (ReplyStartReader.holdsReplies(wake))
      return true;
    const { sender } = message;
    return !Object.isString(wake[Resources.wakeReplyField]) && !Object.isNull(sender) && !sender.outside && sender.chatId !== message.chatId;
  }

  public sourceIdOf(message: Message): string | null {
    if (message.author !== MessageAuthor.User)
      return message.inReplyTo;
    const source = ReplyStartReader.wakeOf(message)[Resources.wakeSourceMessageField];
    return Object.isString(source) ? source : null;
  }

  private static holdsReplies(wake: JsonObject): boolean {
    const replies = wake[Resources.wakeRepliesField];
    return Object.isString(wake[Resources.wakeChatField]) && Array.isArray(replies) && !Array.isArray(wake[Resources.wakeChatsField])
      && !Object.isString(wake[Resources.wakeEndField]) && !ReplyStartReader.isJsonObject(wake[Resources.wakeTaskField])
      && replies.map(t => ReplyStartReader.payloadOf(t)).some(t => Object.isString(t[Resources.nameField])
        && ReplyStartReader.statuses.has(t[Resources.statusField]) && Object.isString(t[Resources.textField]));
  }

  private static wakeOf(message: Message): JsonObject {
    return message.details.map(t => ReplyStartReader.payloadOf(t.payload)).find(t => t[Resources.sourceField] === Resources.chatWakeSource) ?? {};
  }

  private static payloadOf(value: JsonValue): JsonObject {
    return ReplyStartReader.isJsonObject(value) ? value : {};
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
