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

export class LinkedFolderListParams {
  public readonly chatId: string;
  public readonly paths: readonly string[];
  public readonly clicked: boolean;

  public constructor(chatId: string, paths: readonly string[], clicked: boolean) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    for (const path of paths)
      ArgumentException.throwIfNullOrWhitespace(path, Resources.pathsField);

    this.chatId = chatId;
    this.paths = [...paths];
    this.clicked = clicked;
  }

  public static fromJson(value: unknown, path?: string): LinkedFolderListParams {
    const reader = JsonReader.fromValue(value, path);
    return new LinkedFolderListParams(reader.readNonBlankString(Resources.chatIdField), reader.readStringArray(Resources.pathsField),
      reader.readBoolean(Resources.clickedField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.pathsField]: [...this.paths],
      [Resources.clickedField]: this.clicked
    };
  }
}
