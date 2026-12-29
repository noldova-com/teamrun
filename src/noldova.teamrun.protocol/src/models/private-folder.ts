/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class PrivateFolder {
  public readonly folder: string;
  public readonly place: string;
  public readonly entries: readonly string[];

  public constructor(folder: string, place: string, entries: readonly string[]) {
    this.folder = folder;
    this.place = place;
    this.entries = [...entries];
  }

  public static fromJson(value: unknown, path?: string): PrivateFolder {
    return PrivateFolder.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PrivateFolder {
    return new PrivateFolder(reader.readNonBlankString(Resources.folderField), reader.readNonBlankString(Resources.placeField),
      reader.readStringArray(Resources.entriesField));
  }

  public toJson(): JsonObject {
    return { folder: this.folder, place: this.place, entries: [...this.entries] };
  }
}
