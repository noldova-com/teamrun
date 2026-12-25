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

export class NotPutBackDoneParams {
  public readonly identity: string;
  public readonly folder: string;
  public readonly path: string;

  public constructor(identity: string, folder: string, path: string) {
    ArgumentException.throwIfNullOrWhitespace(identity, Resources.identityField);
    ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.identity = identity;
    this.folder = folder;
    this.path = path;
  }

  public static fromJson(value: unknown, path?: string): NotPutBackDoneParams {
    const reader = JsonReader.fromValue(value, path);
    return new NotPutBackDoneParams(reader.readNonBlankString(Resources.identityField), reader.readNonBlankString(Resources.folderField),
      reader.readNonBlankString(Resources.pathField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.identityField]: this.identity,
      [Resources.folderField]: this.folder,
      [Resources.pathField]: this.path
    };
  }
}
