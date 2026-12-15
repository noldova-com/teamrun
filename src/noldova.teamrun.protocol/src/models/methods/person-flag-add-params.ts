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
import { PersonFlag } from "../person-flag.js";

export class PersonFlagAddParams {
  public readonly senderToken: string;
  public readonly line: string;

  public constructor(senderToken: string, line: string) {
    ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);
    PersonFlag.requireLine(line);

    this.senderToken = senderToken;
    this.line = line;
  }

  public static fromJson(value: unknown, path?: string): PersonFlagAddParams {
    const reader = JsonReader.fromValue(value, path);
    return new PersonFlagAddParams(reader.readNonBlankString(Resources.senderTokenField), reader.readNonBlankString(Resources.lineField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.senderTokenField]: this.senderToken,
      [Resources.lineField]: this.line
    };
  }
}
