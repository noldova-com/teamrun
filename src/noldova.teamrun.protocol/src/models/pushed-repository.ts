/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class PushedRepository {
  public readonly host: string;
  public readonly path: string;
  public readonly folder: string;

  public constructor(host: string, path: string, folder: string) {
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    ArgumentException.throwIfNullOrWhitespace(folder, Resources.folderField);

    this.host = host;
    this.path = path;
    this.folder = folder;
  }

  public static fromJson(value: unknown, path?: string): PushedRepository {
    return PushedRepository.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PushedRepository {
    return new PushedRepository(reader.readNonBlankString(Resources.hostField), reader.readNonBlankString(Resources.pathField),
      reader.readNonBlankString(Resources.folderField));
  }

  public toJson(): JsonObject {
    return { [Resources.hostField]: this.host, [Resources.pathField]: this.path, [Resources.folderField]: this.folder };
  }
}
