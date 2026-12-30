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

export class TeammateChatSettings {
  public readonly chatId: string;
  public readonly title: string;
  public readonly mode: string | null;
  public readonly settings: ChatMemberSettings | null;
  public readonly followsDefaultMode: boolean;

  public constructor(chatId: string, title: string, mode: string | null, settings: ChatMemberSettings | null, followsDefaultMode: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(title, Resources.titleField);
    if (!Object.isNull(mode))
      ArgumentException.throwIfNullOrWhitespace(mode, Resources.modeField);

    this.chatId = chatId;
    this.title = title;
    this.mode = mode;
    this.settings = settings;
    this.followsDefaultMode = followsDefaultMode;
  }

  public static fromJson(value: unknown, path?: string): TeammateChatSettings {
    const reader = JsonReader.fromValue(value, path);
    const settings = reader.readNullableObject(Resources.settingsField);
    return new TeammateChatSettings(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.titleField),
      reader.readNullableString(Resources.modeField), Object.isNull(settings) ? null : ChatMemberSettings.fromReader(settings),
      reader.readBoolean(Resources.followsDefaultModeField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.titleField]: this.title,
      [Resources.modeField]: this.mode,
      [Resources.settingsField]: this.settings?.toJson() ?? null,
      [Resources.followsDefaultModeField]: this.followsDefaultMode
    };
  }
}
