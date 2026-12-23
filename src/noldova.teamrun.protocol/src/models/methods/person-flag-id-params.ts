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

export class PersonFlagIdParams {
  public readonly flagId: string;

  public constructor(flagId: string) {
    ArgumentException.throwIfNullOrWhitespace(flagId, Resources.flagIdField);

    this.flagId = flagId;
  }

  public static fromJson(value: unknown, path?: string): PersonFlagIdParams {
    const reader = JsonReader.fromValue(value, path);
    return new PersonFlagIdParams(reader.readNonBlankString(Resources.flagIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.flagIdField]: this.flagId
    };
  }
}
