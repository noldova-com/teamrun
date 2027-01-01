/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class WorkClearParams {
  public readonly replyIds: readonly string[];
  public readonly resultIds: readonly string[];

  public constructor(replyIds: readonly string[], resultIds: readonly string[] = []) {
    this.replyIds = [...replyIds];
    this.resultIds = [...resultIds];
  }

  public static fromJson(value: unknown, path?: string): WorkClearParams {
    const reader = JsonReader.fromValue(value, path);
    return new WorkClearParams(reader.readStringArray(Resources.replyIdsField), reader.readStringArray(Resources.resultIdsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.replyIdsField]: [...this.replyIds],
      [Resources.resultIdsField]: [...this.resultIds]
    };
  }
}
