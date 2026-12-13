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

export class LinkedFile {
  public readonly name: string;
  public readonly folder: string;
  public readonly lines: string | null;
  public readonly changedAt: string;
  public readonly path: string;

  public constructor(name: string, folder: string, lines: string | null, changedAt: string, path: string) {
    ArgumentException.throwIfNullOrWhitespace(name, Resources.nameField);
    if (!Object.isNull(lines))
      ArgumentException.throwIfNullOrWhitespace(lines, Resources.linesField);
    ArgumentException.throwIfNullOrWhitespace(changedAt, Resources.changedAtField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.name = name;
    this.folder = folder;
    this.lines = lines;
    this.changedAt = changedAt;
    this.path = path;
  }

  public static fromJson(value: unknown, path?: string): LinkedFile {
    const reader = JsonReader.fromValue(value, path);
    return new LinkedFile(reader.readNonBlankString(Resources.nameField), reader.readString(Resources.folderField),
      reader.readNullableString(Resources.linesField), reader.readNonBlankString(Resources.changedAtField), reader.readNonBlankString(Resources.pathField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.nameField]: this.name, [Resources.folderField]: this.folder, [Resources.linesField]: this.lines, [Resources.changedAtField]: this.changedAt,
      [Resources.pathField]: this.path
    };
  }
}
