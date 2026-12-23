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

export class PullRequestHead {
  public readonly number: number;
  public readonly branch: string;
  public readonly url: string;

  public constructor(number: number, branch: string, url: string) {
    if (!Number.isSafeInteger(number) || number < 1)
      throw new ArgumentOutOfRangeException(Resources.numberField, number);
    ArgumentException.throwIfNullOrWhitespace(branch, Resources.branchField);
    ArgumentException.throwIfNullOrWhitespace(url, Resources.urlField);

    this.number = number;
    this.branch = branch;
    this.url = url;
  }

  public static fromJson(value: unknown, path?: string): PullRequestHead {
    return PullRequestHead.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PullRequestHead {
    return new PullRequestHead(reader.readInteger(Resources.numberField), reader.readNonBlankString(Resources.branchField),
      reader.readNonBlankString(Resources.urlField));
  }

  public toJson(): JsonObject {
    return { [Resources.numberField]: this.number, [Resources.branchField]: this.branch, [Resources.urlField]: this.url };
  }
}
