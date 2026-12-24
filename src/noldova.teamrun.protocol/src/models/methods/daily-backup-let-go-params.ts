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

export class DailyBackupLetGoParams {
  public readonly backupIds: readonly string[];

  public constructor(backupIds: readonly string[]) {
    for (const id of backupIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.backupIdsField);

    this.backupIds = [...backupIds];
  }

  public static fromJson(value: unknown, path?: string): DailyBackupLetGoParams {
    return new DailyBackupLetGoParams(JsonReader.fromValue(value, path).readStringArray(Resources.backupIdsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.backupIdsField]: [...this.backupIds]
    };
  }
}
