/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class WindowFocusedParams {
  public readonly windowId: string;
  public readonly shownChatId: string | null;
  public readonly focused: boolean;
  public readonly viewedChatIds: readonly string[];

  public constructor(windowId: string, shownChatId: string | null, focused: boolean, viewedChatIds: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(windowId, Resources.windowIdField);
    if (!Object.isNull(shownChatId))
      ArgumentException.throwIfNullOrWhitespace(shownChatId, Resources.shownChatIdField);
    for (const chatId of viewedChatIds)
      ArgumentException.throwIfNullOrWhitespace(chatId, Resources.viewedChatIdsField);

    this.windowId = windowId;
    this.shownChatId = shownChatId;
    this.focused = focused;
    this.viewedChatIds = [...viewedChatIds];
  }

  public static fromJson(value: unknown, path?: string): WindowFocusedParams {
    const reader = JsonReader.fromValue(value, path);
    return new WindowFocusedParams(reader.readNonBlankString(Resources.windowIdField),
      Object.isNull(reader.readNullableString(Resources.shownChatIdField)) ? null : reader.readNonBlankString(Resources.shownChatIdField),
      reader.readBoolean(Resources.focusedField), WindowFocusedParams.readViewedChatIds(reader));
  }

  public toJson(): JsonObject {
    return {
      [Resources.windowIdField]: this.windowId,
      [Resources.shownChatIdField]: this.shownChatId,
      [Resources.focusedField]: this.focused,
      [Resources.viewedChatIdsField]: [...this.viewedChatIds]
    };
  }

  private static readViewedChatIds(reader: JsonReader): readonly string[] {
    const chatIds = reader.readStringArray(Resources.viewedChatIdsField);
    const blank = chatIds.findIndex(t => String.isNullOrWhitespace(t));
    if (blank !== -1)
      throw new JsonException(Resources.blankViewedChatId, `${reader.path}.${Resources.viewedChatIdsField}.${String(blank)}`);
    return chatIds;
  }
}
