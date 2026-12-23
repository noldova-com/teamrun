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

import { Resources } from "../resources.js";
import { ChatMemberSettings } from "./chat-member-settings.js";
import { RequestedSettings } from "./requested-settings.js";

export class ChatReplySettings {
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly providerId: string | null;
  public readonly requested: RequestedSettings;
  public readonly chosen: readonly string[];
  public readonly unavailableModel: boolean;
  public readonly ran: ChatMemberSettings | null;

  public constructor(chatId: string, teammateId: string | null, providerId: string | null, requested: RequestedSettings, chosen: readonly string[],
    unavailableModel: boolean = false, ran: ChatMemberSettings | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(teammateId))
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    if (!Object.isNull(providerId))
      ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);

    this.chatId = chatId;
    this.teammateId = teammateId;
    this.providerId = providerId;
    this.requested = requested;
    this.chosen = [...chosen];
    this.unavailableModel = unavailableModel;
    this.ran = ran;
  }

  public static fromJson(value: unknown, path?: string): ChatReplySettings {
    const reader = JsonReader.fromValue(value, path);
    const ran = reader.readNullableObject(Resources.ranField);
    return new ChatReplySettings(reader.readNonBlankString(Resources.chatIdField), reader.readNullableString(Resources.teammateIdField),
      reader.readNullableString(Resources.providerIdField), RequestedSettings.fromReader(reader.readObject(Resources.requestedField)),
      reader.readStringArray(Resources.chosenField), reader.readBoolean(Resources.unavailableModelField),
      Object.isNull(ran) ? null : ChatMemberSettings.fromReader(ran));
  }

  public isChosen(field: string): boolean {
    return this.chosen.includes(field);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.providerIdField]: this.providerId,
      [Resources.requestedField]: this.requested.toJson(),
      [Resources.chosenField]: [...this.chosen],
      [Resources.unavailableModelField]: this.unavailableModel,
      [Resources.ranField]: this.ran?.toJson() ?? null
    };
  }
}
