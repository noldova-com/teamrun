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
import { Message } from "../message.js";

export class MessagesMovedPayload {
  public readonly chatId: string;
  public readonly fromSequence: number;
  public readonly messages: readonly Message[];

  public constructor(chatId: string, messages: readonly Message[]) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    const from = Math.min(...messages.map(t => t.sequence));
    if (messages.length === 0 || messages.some((t, index) => t.sequence !== from + index))
      throw new ArgumentException(Resources.movedMessagesInvalid, Resources.messagesField);

    this.chatId = chatId;
    this.fromSequence = from;
    this.messages = [...messages];
  }

  public static fromJson(value: unknown, path?: string): MessagesMovedPayload {
    const reader = JsonReader.fromValue(value, path);
    return new MessagesMovedPayload(reader.readNonBlankString(Resources.chatIdField),
      reader.readObjectArray(Resources.messagesField).map(t => Message.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.messagesField]: this.messages.map(t => t.toJson())
    };
  }
}
