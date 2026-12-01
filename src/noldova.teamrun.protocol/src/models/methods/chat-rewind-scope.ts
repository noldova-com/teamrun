/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ChatRewindScope {
  public readonly wholeFolderReason: string | null;

  public constructor(wholeFolderReason: string | null) {
    this.wholeFolderReason = wholeFolderReason;
  }

  public static fromJson(value: unknown, path?: string): ChatRewindScope {
    return new ChatRewindScope(JsonReader.fromValue(value, path).readNullableString(Resources.wholeFolderReasonField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.wholeFolderReasonField]: this.wholeFolderReason
    };
  }
}
