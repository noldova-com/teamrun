/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class MessageShape {
  public readonly createdAt: string | null;
  public readonly length: number;
  public readonly personLineLength: number | null;

  public constructor(createdAt: string | null, length: number, personLineLength: number | null) {
    if (!Number.isInteger(length) || length < 0)
      throw new ArgumentOutOfRangeException(Resources.lengthField, length);
    if (!Object.isNull(personLineLength) && (!Number.isInteger(personLineLength) || personLineLength < 0))
      throw new ArgumentOutOfRangeException(Resources.personLineLengthField, personLineLength);

    this.createdAt = createdAt;
    this.length = length;
    this.personLineLength = personLineLength;
  }

  public get isPerson(): boolean {
    return !Object.isNull(this.personLineLength);
  }

  public static fromJson(value: unknown, path?: string): MessageShape {
    return MessageShape.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): MessageShape {
    return new MessageShape(reader.readNullableString(Resources.createdAtField), reader.readInteger(Resources.lengthField),
      reader.readNullableInteger(Resources.personLineLengthField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.createdAtField]: this.createdAt,
      [Resources.lengthField]: this.length,
      [Resources.personLineLengthField]: this.personLineLength
    };
  }
}
