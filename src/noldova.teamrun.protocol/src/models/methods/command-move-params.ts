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

export class CommandMoveParams {
  public readonly messageId: string;
  public readonly sequence: number;

  public constructor(messageId: string, sequence: number) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    if (!Number.isInteger(sequence) || sequence < 0)
      throw new ArgumentOutOfRangeException(Resources.sequenceField, sequence);

    this.messageId = messageId;
    this.sequence = sequence;
  }

  public static fromJson(value: unknown, path?: string): CommandMoveParams {
    const reader = JsonReader.fromValue(value, path);
    return new CommandMoveParams(reader.readNonBlankString(Resources.messageIdField), reader.readInteger(Resources.sequenceField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.messageIdField]: this.messageId,
      [Resources.sequenceField]: this.sequence
    };
  }
}
