/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class FilesNotPutBack {
  public readonly folder: string;
  public readonly paths: readonly string[];

  public constructor(folder: string, paths: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);

    this.folder = folder;
    this.paths = [...paths];
  }

  public get isInPlace(): boolean {
    return this.folder === Resources.restoredFolder;
  }

  public static fromReader(reader: JsonReader): FilesNotPutBack {
    return new FilesNotPutBack(reader.readNonBlankString(Resources.folderField), reader.readStringArray(Resources.pathsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.folderField]: this.folder,
      [Resources.pathsField]: [...this.paths]
    };
  }
}
