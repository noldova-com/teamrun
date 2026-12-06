/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class ApprovalPendingParams {
  public readonly afterId: string | null;

  public constructor(afterId: string | null) {
    if (!Object.isNull(afterId))
      ArgumentException.throwIfNullOrWhitespace(afterId, Resources.afterIdField);

    this.afterId = afterId;
  }

  public static fromJson(value: unknown, path?: string): ApprovalPendingParams {
    if (Object.isNull(value))
      return new ApprovalPendingParams(null);
    const reader = JsonReader.fromValue(value, path);
    return new ApprovalPendingParams(reader.readNullableString(Resources.afterIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.afterIdField]: this.afterId
    };
  }
}
