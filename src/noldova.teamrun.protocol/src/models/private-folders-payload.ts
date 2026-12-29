/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { PrivateFolder } from "./private-folder.js";

export class PrivateFoldersPayload {
  public readonly isReadable: boolean;
  public readonly folders: readonly PrivateFolder[];
  public readonly goneFolders: readonly PrivateFolder[];

  public constructor(isReadable: boolean, folders: readonly PrivateFolder[] = [], goneFolders: readonly PrivateFolder[] = []) {
    this.isReadable = isReadable;
    this.folders = [...folders];
    this.goneFolders = [...goneFolders];
  }

  public static fromJson(value: unknown, path?: string): PrivateFoldersPayload {
    return PrivateFoldersPayload.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PrivateFoldersPayload {
    return new PrivateFoldersPayload(reader.readBoolean(Resources.isReadableField),
      reader.readObjectArray(Resources.foldersField).map(t => PrivateFolder.fromReader(t)),
      reader.readObjectArray(Resources.goneFoldersField).map(t => PrivateFolder.fromReader(t)));
  }

  public toJson(): JsonObject {
    return { isReadable: this.isReadable, folders: this.folders.map(t => t.toJson()), goneFolders: this.goneFolders.map(t => t.toJson()) };
  }
}
