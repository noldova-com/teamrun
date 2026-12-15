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
  public readonly beforeSequence: number | null;
  public readonly shortensSteps: boolean;

  public constructor(messageId: string, beforeSequence: number | null, shortensSteps: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    if (!Object.isNull(beforeSequence) && (!Number.isInteger(beforeSequence) || beforeSequence < 0))
      throw new ArgumentOutOfRangeException(Resources.beforeSequenceField, beforeSequence);

    this.messageId = messageId;
    this.beforeSequence = beforeSequence;
    this.shortensSteps = shortensSteps;
  }

  public static fromJson(value: unknown, path?: string): MessageDetailsPageParams {
    const reader = JsonReader.fromValue(value, path);
    return new MessageDetailsPageParams(reader.readNonBlankString(Resources.messageIdField), reader.readNullableInteger(Resources.beforeSequenceField),
      reader.hasField(Resources.shortensStepsField) && reader.readBoolean(Resources.shortensStepsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.messageIdField]: this.messageId,
      [Resources.beforeSequenceField]: this.beforeSequence,
      ...(this.shortensSteps ? { [Resources.shortensStepsField]: true } : {})
    };
  }
}
