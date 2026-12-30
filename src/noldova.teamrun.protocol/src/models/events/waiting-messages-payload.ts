/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { SentWaitingMessage } from "../sent-waiting-message.js";
import { WaitingMessage } from "../waiting-message.js";
import { WaitingNotice } from "../waiting-notice.js";

export class WaitingMessagesPayload {
  public readonly chatId: string;
  public readonly messages: readonly WaitingMessage[];
  public readonly hasLater: boolean;
  public readonly notices: readonly WaitingNotice[];
  public readonly isSending: boolean;
  public readonly steerableReplyIds: readonly string[];
  public readonly sent: readonly SentWaitingMessage[];

  public constructor(chatId: string, messages: readonly WaitingMessage[], hasLater: boolean = false,
    notices: readonly WaitingNotice[] = [], isSending: boolean = false, steerableReplyIds: readonly string[] = [],
    sent: readonly SentWaitingMessage[] = []) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (messages.some(t => t.chatId !== chatId))
      throw new ArgumentException(Resources.waitingMessageOfAnotherChat, Resources.messagesField);

    this.chatId = chatId;
    this.messages = [...messages];
    this.hasLater = hasLater;
    this.notices = [...notices];
    this.isSending = isSending;
    this.steerableReplyIds = [...steerableReplyIds];
    this.sent = [...sent];
  }

  public static fromJson(value: unknown, path?: string): WaitingMessagesPayload {
    const reader = JsonReader.fromValue(value, path);
    return new WaitingMessagesPayload(reader.readNonBlankString(Resources.chatIdField),
      reader.readObjectArray(Resources.messagesField).map(t => WaitingMessage.fromReader(t)),
      reader.hasField(Resources.hasLaterField) && reader.readBoolean(Resources.hasLaterField),
      reader.hasField(Resources.noticesField) ? reader.readObjectArray(Resources.noticesField).map(t => WaitingNotice.fromReader(t)) : [],
      reader.hasField(Resources.isSendingField) && reader.readBoolean(Resources.isSendingField),
      reader.hasField(Resources.steerableReplyIdsField) ? reader.readStringArray(Resources.steerableReplyIdsField) : [],
      reader.hasField(Resources.sentField) ? reader.readObjectArray(Resources.sentField).map(t => SentWaitingMessage.fromReader(t)) : []);
  }

  public after(id: string | null): WaitingMessagesPayload {
    const index = this.messages.findIndex(t => t.id === id);
    return new WaitingMessagesPayload(this.chatId, this.messages.slice(index + 1), false, this.notices, this.isSending, this.steerableReplyIds, this.sent);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.messagesField]: this.messages.map(t => t.toJson()),
      ...(this.hasLater ? { [Resources.hasLaterField]: true } : {}),
      ...(this.notices.length > 0 ? { [Resources.noticesField]: this.notices.map(t => t.toJson()) } : {}),
      ...(this.isSending ? { [Resources.isSendingField]: true } : {}),
      ...(this.steerableReplyIds.length > 0 ? { [Resources.steerableReplyIdsField]: [...this.steerableReplyIds] } : {}),
      ...(this.sent.length > 0 ? { [Resources.sentField]: this.sent.map(t => t.toJson()) } : {})
    };
  }
}
