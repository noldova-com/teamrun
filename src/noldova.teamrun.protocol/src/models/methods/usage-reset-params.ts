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

export class UsageResetParams {
  public readonly kind: string;
  public readonly providerId: string;
  public readonly resetId: string | null;

  public constructor(kind: string, providerId: string, resetId: string | null) {
    ArgumentException.throwIfNullOrWhitespace(kind, Resources.kindField);
    ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    if (!Object.isNull(resetId))
      ArgumentException.throwIfNullOrWhitespace(resetId, Resources.resetIdField);

    this.kind = kind;
    this.providerId = providerId;
    this.resetId = resetId;
  }

  public static fromJson(value: unknown, path?: string): UsageResetParams {
    const reader = JsonReader.fromValue(value, path);
    return new UsageResetParams(reader.readNonBlankString(Resources.kindField), reader.readNonBlankString(Resources.providerIdField),
      reader.readNullableString(Resources.resetIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.kindField]: this.kind,
      [Resources.providerIdField]: this.providerId,
      [Resources.resetIdField]: this.resetId
    };
  }
}
