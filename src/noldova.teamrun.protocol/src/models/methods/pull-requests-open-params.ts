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

export class PullRequestsOpenParams {
  public readonly host: string;
  public readonly path: string;
  public readonly numbers: readonly number[];
  public readonly isWhole: boolean;
  public readonly lookedUp: readonly number[];

  public constructor(host: string, path: string, numbers: readonly number[], isWhole: boolean, lookedUp: readonly number[] = []) {
    ArgumentException.throwIfNullOrWhitespace(host, Resources.hostField);
    ArgumentException.throwIfNullOrWhitespace(path, Resources.pathField);

    this.host = host;
    this.path = path;
    this.numbers = [...numbers];
    this.isWhole = isWhole;
    this.lookedUp = [...lookedUp];
  }

  public static fromJson(value: unknown, path?: string): PullRequestsOpenParams {
    const reader = JsonReader.fromValue(value, path);
    return new PullRequestsOpenParams(reader.readNonBlankString(Resources.hostField), reader.readNonBlankString(Resources.pathField),
      reader.readNumberArray(Resources.numbersField), reader.readBoolean(Resources.isWholeField),
      reader.readNumberArray(Resources.lookedUpField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.hostField]: this.host,
      [Resources.pathField]: this.path,
      [Resources.numbersField]: [...this.numbers],
      [Resources.isWholeField]: this.isWhole,
      [Resources.lookedUpField]: [...this.lookedUp]
    };
  }
}
