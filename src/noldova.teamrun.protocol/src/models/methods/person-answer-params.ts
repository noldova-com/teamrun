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

export class PersonAnswerParams {
  public readonly senderToken: string;
  public readonly text: string;

  public constructor(senderToken: string, text: string) {
    ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);
    ArgumentException.throwIfNullOrWhitespace(text, Resources.textField);

    this.senderToken = senderToken;
    this.text = text;
  }

  public static fromJson(value: unknown, path?: string): PersonAnswerParams {
    const reader = JsonReader.fromValue(value, path);
    return new PersonAnswerParams(reader.readNonBlankString(Resources.senderTokenField), reader.readNonBlankString(Resources.textField));
  }

  public toJson(): JsonObject {
    return { [Resources.senderTokenField]: this.senderToken, [Resources.textField]: this.text };
  }
}
