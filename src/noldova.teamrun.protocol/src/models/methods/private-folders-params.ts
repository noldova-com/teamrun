/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import type { PrivateFolder } from "../private-folder.js";

export class PrivateFoldersParams {
  public readonly folders: readonly string[];

  public constructor(folders: readonly string[]) {
    this.folders = [...folders];
  }

  public static keeping({ place, entries }: PrivateFolder): PrivateFoldersParams {
    return new PrivateFoldersParams([...entries, place]);
  }

  public static fromJson(value: unknown, path?: string): PrivateFoldersParams {
    return PrivateFoldersParams.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PrivateFoldersParams {
    return new PrivateFoldersParams(reader.readStringArray(Resources.foldersField));
  }

  public toJson(): JsonObject {
    return { folders: [...this.folders] };
  }
}
