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

import { Resources } from "../resources.js";

export class AttachedFolderState {
  public readonly folder: string;
  public readonly folderMissing: boolean;

  public constructor(folder: string, folderMissing: boolean) {
    ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);

    this.folder = folder;
    this.folderMissing = folderMissing;
  }

  public static fromJson(value: unknown, path?: string): AttachedFolderState {
    const reader = JsonReader.fromValue(value, path);

    return new AttachedFolderState(reader.readNonBlankString(Resources.folderField), reader.readBoolean(Resources.folderMissingField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.folderField]: this.folder,
      [Resources.folderMissingField]: this.folderMissing
    };
  }
}
