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

  public constructor(replyIds: readonly string[]) {
    this.replyIds = [...replyIds];
  }

  public static fromJson(value: unknown, path?: string): WorkClearParams {
    const reader = JsonReader.fromValue(value, path);
    return new WorkClearParams(reader.readStringArray(Resources.replyIdsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.replyIdsField]: [...this.replyIds]
    };
  }
}
