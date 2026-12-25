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

export class NotPutBackNotice {
  public readonly identity: string;
  public readonly path: string;
  public readonly folder: string;
  public readonly paths: readonly string[];

  public constructor(identity: string, path: string, folder: string, paths: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(identity, Resources.identityField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);

    this.identity = identity;
    this.path = path;
    this.folder = folder;
    this.paths = [...paths];
  }

  public static fromReader(reader: JsonReader): NotPutBackNotice {
    return new NotPutBackNotice(reader.readNonBlankString(Resources.identityField), reader.readNonBlankString(Resources.pathField),
      reader.readNonBlankString(Resources.folderField), reader.readStringArray(Resources.pathsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.identityField]: this.identity,
      [Resources.pathField]: this.path,
      [Resources.folderField]: this.folder,
      [Resources.pathsField]: [...this.paths]
    };
  }
}
