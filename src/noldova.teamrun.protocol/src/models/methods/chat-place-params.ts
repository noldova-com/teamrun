/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { ChatPlace } from "../chat-place.js";

export class ChatPlaceParams {
  public readonly chatId: string;
  public readonly place: ChatPlace | null;

  public constructor(chatId: string, place: ChatPlace | null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);

    this.chatId = chatId;
    this.place = place;
  }

  public get conversationId(): string {
    return this.chatId;
  }

  public static fromJson(value: unknown, path?: string): ChatPlaceParams {
    const reader = JsonReader.fromValue(value, path);
    const place = reader.readNullableObject(Resources.placeField);
    return new ChatPlaceParams(reader.readNonBlankString(Resources.chatIdField), Object.isNull(place) ? null : ChatPlace.fromJson(place.toJson(), place.path));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.placeField]: Object.isNull(this.place) ? null : this.place.toJson()
    };
  }
}
