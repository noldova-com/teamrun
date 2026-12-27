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
import { ChatListMark } from "./chat-list-mark.js";

export class ChatListPartParams {
  public readonly projectId: string | null;
  public readonly after: ChatListMark | null;

  public constructor(projectId: string | null, after: ChatListMark | null = null) {
    if (!Object.isNull(projectId))
      ArgumentException.throwIfNullOrWhitespace(projectId, Resources.projectIdField);

    this.projectId = projectId;
    this.after = after;
  }

  public static fromJson(value: unknown, path?: string): ChatListPartParams {
    const reader = JsonReader.fromValue(value, path);
    const after = reader.readNullableObject(Resources.afterField);
    return new ChatListPartParams(Object.isNull(reader.readNullableString(Resources.projectIdField)) ? null : reader.readNonBlankString(Resources.projectIdField),
      Object.isNull(after) ? null : ChatListMark.fromReader(after));
  }

  public toJson(): JsonObject {
    return { [Resources.projectIdField]: this.projectId, [Resources.afterField]: this.after?.toJson() ?? null };
  }
}
