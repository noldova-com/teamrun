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

export class WaitingMessagesTakeParams {
  public readonly senderToken: string;

  public constructor(senderToken: string) {
    ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);

    this.senderToken = senderToken;
  }

  public static fromJson(value: unknown, path?: string): WaitingMessagesTakeParams {
    return new WaitingMessagesTakeParams(JsonReader.fromValue(value, path).readNonBlankString(Resources.senderTokenField));
  }

  public toJson(): JsonObject {
    return { [Resources.senderTokenField]: this.senderToken };
  }
}
