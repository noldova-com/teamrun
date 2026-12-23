/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { Message } from "./message.js";

export class ChatStoppedReply {
  public readonly reply: Message;
  public readonly helpersOnly: boolean;

  public constructor(reply: Message, helpersOnly: boolean) {
    this.reply = reply;
    this.helpersOnly = helpersOnly;
  }

  public static fromJson(value: unknown, path?: string): ChatStoppedReply {
    return new ChatStoppedReply(Message.fromJson(value, path), JsonReader.fromValue(value, path).readBoolean(Resources.helpersOnlyField));
  }

  public toJson(): JsonObject {
    return { ...this.reply.toJson(), [Resources.helpersOnlyField]: this.helpersOnly };
  }
}
