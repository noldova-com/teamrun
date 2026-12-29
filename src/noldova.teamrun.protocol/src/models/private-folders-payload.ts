/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class PrivateFoldersPayload {
  public readonly isReadable: boolean;
  public readonly folders: readonly string[];
  public readonly goneFolders: readonly string[];

  public constructor(isReadable: boolean, folders: readonly string[] = [], goneFolders: readonly string[] = []) {
    this.isReadable = isReadable;
    this.folders = [...folders];
    this.goneFolders = [...goneFolders];
  }

  public static fromJson(value: unknown, path?: string): PrivateFoldersPayload {
    return PrivateFoldersPayload.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PrivateFoldersPayload {
    return new PrivateFoldersPayload(reader.readBoolean(Resources.isReadableField), reader.readStringArray(Resources.foldersField),
      reader.readStringArray(Resources.goneFoldersField));
  }

  public toJson(): JsonObject {
    return { isReadable: this.isReadable, folders: [...this.folders], goneFolders: [...this.goneFolders] };
  }
}
