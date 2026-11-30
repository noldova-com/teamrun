/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ChatDeleteParams {
  public readonly chatId: string;
  public readonly expectedFiles: number | null;

  public constructor(chatId: string, expectedFiles: number | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(expectedFiles))
      ArgumentOutOfRangeException.throwIfNegative(expectedFiles, Resources.expectedFilesField);

    this.chatId = chatId;
    this.expectedFiles = expectedFiles;
  }

  public static fromJson(value: unknown, path?: string): ChatDeleteParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatDeleteParams(reader.readNonBlankString(Resources.chatIdField),
      reader.hasField(Resources.expectedFilesField) ? reader.readNullableInteger(Resources.expectedFilesField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      ...Object.isNull(this.expectedFiles) ? {} : { [Resources.expectedFilesField]: this.expectedFiles }
    };
  }
}
