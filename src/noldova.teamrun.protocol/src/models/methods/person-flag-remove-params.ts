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

export class PersonFlagRemoveParams {
  public readonly senderToken: string;
  public readonly flagId: string;

  public constructor(senderToken: string, flagId: string) {
    ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);
    ArgumentException.throwIfNullOrWhitespace(flagId, Resources.flagIdField);

    this.senderToken = senderToken;
    this.flagId = flagId;
  }

  public static fromJson(value: unknown, path?: string): PersonFlagRemoveParams {
    const reader = JsonReader.fromValue(value, path);
    return new PersonFlagRemoveParams(reader.readNonBlankString(Resources.senderTokenField), reader.readNonBlankString(Resources.flagIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.senderTokenField]: this.senderToken,
      [Resources.flagIdField]: this.flagId
    };
  }
}
