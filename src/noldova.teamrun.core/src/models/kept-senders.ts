/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { DetailKind, Message } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { ReplyWork } from "./reply-work.js";

export class KeptSenders {
  public static readonly unknown: KeptSenders = new KeptSenders([], [], [], true);

  public readonly handOffs: readonly Message[];
  public readonly standsFor: readonly Message[];
  public readonly sentBy: readonly Message[];
  public readonly hasUnknown: boolean;

  public constructor(handOffs: readonly Message[], standsFor: readonly Message[], sentBy: readonly Message[], hasUnknown: boolean) {
    this.handOffs = handOffs.map(KeptSenders.lightOf);
    this.standsFor = standsFor.map(KeptSenders.lightOf);
    this.sentBy = sentBy.map(KeptSenders.lightOf);
    this.hasUnknown = hasUnknown;
  }

  public static of(item: ReplyWork): KeptSenders {
    return new KeptSenders(item.handOffs, item.standsFor, item.sentBy, item.hasUnknownSender);
  }

  public static read(text: string): KeptSenders {
    try {
      const reader = JsonReader.parse(text);
      const messagesOf = (field: string): Message[] => reader.readObjectArray(field).map(t => Message.fromJson(t.toJson()));
      return new KeptSenders(messagesOf(Resources.handOffsField), messagesOf(Resources.standsForField), messagesOf(Resources.sentByField),
        reader.readBoolean(Resources.hasUnknownField));
    }
    catch {
      return KeptSenders.unknown;
    }
  }

  public toJson(): JsonObject {
    return {
      [Resources.handOffsField]: this.handOffs.map(t => t.toJson()),
      [Resources.standsForField]: this.standsFor.map(t => t.toJson()),
      [Resources.sentByField]: this.sentBy.map(t => t.toJson()),
      [Resources.hasUnknownField]: this.hasUnknown
    };
  }

  private static lightOf(message: Message): Message {
    return message.withDetails(message.details.filter(t => t.kind === DetailKind.Plan));
  }
}
