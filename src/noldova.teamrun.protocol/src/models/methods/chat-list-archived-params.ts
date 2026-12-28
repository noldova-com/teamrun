/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { ChatListMark } from "./chat-list-mark.js";

export class ChatListArchivedParams {
  public readonly after: ChatListMark | null;

  public constructor(after: ChatListMark | null = null) {
    this.after = after;
  }

  public static fromJson(value: unknown, path?: string): ChatListArchivedParams {
    const after = JsonReader.fromValue(value, path).readNullableObject(Resources.afterField);
    return new ChatListArchivedParams(Object.isNull(after) ? null : ChatListMark.fromReader(after));
  }

  public toJson(): JsonObject {
    return { [Resources.afterField]: this.after?.toJson() ?? null };
  }
}
