/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { ChatScratchSize } from "./chat-scratch-size.js";

export class ScratchRulesRunParams {
  public readonly chats: readonly ChatScratchSize[];

  public constructor(chats: readonly ChatScratchSize[]) {
    this.chats = [...chats];
  }

  public static fromJson(value: unknown, path?: string): ScratchRulesRunParams {
    return new ScratchRulesRunParams(JsonReader.fromValue(value, path).readObjectArray(Resources.chatsField).map(t => ChatScratchSize.fromReader(t)));
  }

  public toJson(): JsonObject {
    return { [Resources.chatsField]: this.chats.map(t => t.toJson()) };
  }
}
