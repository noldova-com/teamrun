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

export class ScratchRulesRunParams {
  public readonly chatIds: readonly string[];

  public constructor(chatIds: readonly string[]) {
    for (const chatId of chatIds)
      ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdsField);

    this.chatIds = [...chatIds];
  }

  public static fromJson(value: unknown, path?: string): ScratchRulesRunParams {
    return new ScratchRulesRunParams(JsonReader.fromValue(value, path).readStringArray(Resources.chatIdsField));
  }

  public toJson(): JsonObject {
    return { [Resources.chatIdsField]: [...this.chatIds] };
  }
}
