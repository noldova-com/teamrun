/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class TeammateIssue {
  public readonly teammateId: string;
  public readonly host: string;
  public readonly path: string;
  public readonly number: number;
  public readonly namedAt: string;
  public readonly newestAt: string;

  public constructor(teammateId: string, host: string, path: string, number: number, namedAt: string, newestAt: string) {
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);
    if (!Number.isSafeInteger(number) || number < 1)
      throw new ArgumentOutOfRangeException(Resources.numberField, number);
    ArgumentException.throwIfNullOrWhitespace(namedAt, Resources.namedAtField);
    ArgumentException.throwIfNullOrWhitespace(newestAt, Resources.newestAtField);

    this.teammateId = teammateId;
    this.host = host;
    this.path = path;
    this.number = number;
    this.namedAt = namedAt;
    this.newestAt = newestAt;
  }

  public static fromJson(value: unknown, path?: string): TeammateIssue {
    return TeammateIssue.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): TeammateIssue {
    return new TeammateIssue(reader.readNonBlankString(Resources.teammateIdField), reader.readNonBlankString(Resources.hostField),
      reader.readNonBlankString(Resources.pathField), reader.readInteger(Resources.numberField), reader.readNonBlankString(Resources.namedAtField),
      reader.readNonBlankString(Resources.newestAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.teammateIdField]: this.teammateId,
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.numberField]: this.number,
      [Resources.namedAtField]: this.namedAt,
      [Resources.newestAtField]: this.newestAt
    };
  }
}
