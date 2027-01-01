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
  public readonly rootPath: string;
  public readonly path: string;
  public readonly folder: string;
  public readonly paths: readonly string[];
  public readonly version: string;
  public readonly mark: string;

  public constructor(identity: string, rootPath: string, path: string, folder: string, paths: readonly string[], version: string, mark: string) {
    ArgumentException.throwIfNullOrWhitespace(identity, Resources.identityField);
    ArgumentException.throwIfNullOrWhitespace(rootPath, Resources.rootPathField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);
    ArgumentException.throwIfNullOrWhitespace(version, Resources.versionField);

    this.identity = identity;
    this.rootPath = rootPath;
    this.path = path;
    this.folder = folder;
    this.paths = [...paths];
    this.version = version;
    this.mark = mark;
  }

  public get isInPlace(): boolean {
    return this.folder === Resources.restoredFolder;
  }

  public static fromReader(reader: JsonReader): NotPutBackNotice {
    return new NotPutBackNotice(reader.readNonBlankString(Resources.identityField), reader.readNonBlankString(Resources.rootPathField),
      reader.readNonBlankString(Resources.pathField), reader.readNonBlankString(Resources.folderField), reader.readStringArray(Resources.pathsField),
      reader.readNonBlankString(Resources.versionField), reader.readString(Resources.markField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.identityField]: this.identity,
      [Resources.rootPathField]: this.rootPath,
      [Resources.pathField]: this.path,
      [Resources.folderField]: this.folder,
      [Resources.pathsField]: [...this.paths],
      [Resources.versionField]: this.version,
      [Resources.markField]: this.mark
    };
  }
}
