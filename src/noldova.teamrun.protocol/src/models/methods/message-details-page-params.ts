/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class MessageDetailsPageParams {
  public readonly messageId: string;
  public readonly afterSequence: number | null;

  public constructor(messageId: string, afterSequence: number | null) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    if (!Object.isNull(afterSequence) && (!Number.isInteger(afterSequence) || afterSequence < 0))
      throw new ArgumentOutOfRangeException(Resources.afterSequenceField, afterSequence);

    this.messageId = messageId;
    this.afterSequence = afterSequence;
  }

  public static fromJson(value: unknown, path?: string): MessageDetailsPageParams {
    const reader = JsonReader.fromValue(value, path);
    return new MessageDetailsPageParams(reader.readNonBlankString(Resources.messageIdField), reader.readNullableInteger(Resources.afterSequenceField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.messageIdField]: this.messageId,
      [Resources.afterSequenceField]: this.afterSequence
    };
  }
}
