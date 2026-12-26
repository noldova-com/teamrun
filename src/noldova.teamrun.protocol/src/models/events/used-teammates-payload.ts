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

export class UsedTeammatesPayload {
  public readonly teammateIds: readonly string[];

  public constructor(teammateIds: readonly string[]) {
    for (const teammateId of teammateIds)
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdsField);

    this.teammateIds = [...teammateIds];
  }

  public static fromJson(value: unknown, path?: string): UsedTeammatesPayload {
    return new UsedTeammatesPayload(JsonReader.fromValue(value, path).readStringArray(Resources.teammateIdsField));
  }

  public toJson(): JsonObject {
    return { [Resources.teammateIdsField]: [...this.teammateIds] };
  }
}
