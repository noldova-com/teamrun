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

export class ChatMoveParams {
  public readonly chatId: string;
  public readonly projectId: string;
  public readonly expectedFiles: number | null;

  public constructor(chatId: string, projectId: string, expectedFiles: number | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(projectId, Resources.projectIdField);
    if (!Object.isNull(expectedFiles))
      ArgumentOutOfRangeException.throwIfNegative(expectedFiles, Resources.expectedFilesField);

    this.chatId = chatId;
    this.projectId = projectId;
    this.expectedFiles = expectedFiles;
  }

  public get conversationId(): string {
    return this.chatId;
  }

  public static fromJson(value: unknown, path?: string): ChatMoveParams {
    const reader = JsonReader.fromValue(value, path);
    return new ChatMoveParams(reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.projectIdField),
      reader.hasField(Resources.expectedFilesField) ? reader.readNullableInteger(Resources.expectedFilesField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.projectIdField]: this.projectId,
      ...Object.isNull(this.expectedFiles) ? {} : { [Resources.expectedFilesField]: this.expectedFiles }
    };
  }
}
