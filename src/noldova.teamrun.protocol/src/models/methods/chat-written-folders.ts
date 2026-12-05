/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ChatWrittenFolders {
  public readonly folders: readonly string[];

  public constructor(folders: readonly string[]) {
    this.folders = folders;
  }

  public static fromJson(value: unknown, path?: string): ChatWrittenFolders {
    return new ChatWrittenFolders(JsonReader.fromValue(value, path).readStringArray(Resources.foldersField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.foldersField]: [...this.folders]
    };
  }
}
