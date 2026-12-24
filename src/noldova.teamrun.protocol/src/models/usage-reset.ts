/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class UsageReset {
  public readonly id: string;
  public readonly expiresAt: string | null;

  public constructor(id: string, expiresAt: string | null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    if (!Object.isNull(expiresAt))
      ArgumentException.throwIfNullOrWhitespace(expiresAt, Resources.expiresAtField);

    this.id = id;
    this.expiresAt = expiresAt;
  }

  public get expiry(): number {
    return Object.isNull(this.expiresAt) ? Number.POSITIVE_INFINITY : Date.parse(this.expiresAt);
  }

  public static fromReader(reader: JsonReader): UsageReset {
    return new UsageReset(reader.readNonBlankString(Resources.idField), reader.readNullableString(Resources.expiresAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.expiresAtField]: this.expiresAt
    };
  }
}
