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

export class MessageIdsParams {
  public readonly messageIds: readonly string[];

  public constructor(messageIds: readonly string[]) {
    for (const id of messageIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.messageIdsField);

    this.messageIds = [...messageIds];
  }

  public static fromJson(value: unknown, path?: string): MessageIdsParams {
    const reader = JsonReader.fromValue(value, path);
    return new MessageIdsParams(reader.readStringArray(Resources.messageIdsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.messageIdsField]: [...this.messageIds]
    };
  }
}
