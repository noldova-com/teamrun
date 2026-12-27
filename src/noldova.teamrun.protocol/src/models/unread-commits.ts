/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class UnreadCommits {
  public readonly teammateId: string;
  public readonly host: string;
  public readonly path: string;
  public readonly folder: string;

  public constructor(teammateId: string, host: string, path: string, folder: string) {
    this.teammateId = teammateId;
    this.host = host;
    this.path = path;
    this.folder = folder;
  }

  public static fromReader(reader: JsonReader): UnreadCommits {
    return new UnreadCommits(reader.readString(Resources.teammateIdField), reader.readString(Resources.hostField), reader.readString(Resources.pathField),
      reader.readString(Resources.folderField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdField]: this.teammateId,
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.folderField]: this.folder
    };
  }
}
