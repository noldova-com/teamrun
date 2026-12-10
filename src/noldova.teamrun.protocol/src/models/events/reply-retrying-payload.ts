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

export class ReplyRetryingPayload {
  public readonly messageId: string;
  public readonly attempt: number;
  public readonly maximum: number;
  public readonly reason: string;

  public constructor(messageId: string, attempt: number, maximum: number, reason: string) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(attempt, Resources.attemptField);
    ArgumentOutOfRangeException.throwIfNotPositiveInteger(maximum, Resources.maximumField);
    ArgumentException.throwIfNullOrWhitespace(reason, Resources.reasonField);

    this.messageId = messageId;
    this.attempt = attempt;
    this.maximum = maximum;
    this.reason = reason;
  }

  public static fromJson(value: unknown, path?: string): ReplyRetryingPayload {
    const reader = JsonReader.fromValue(value, path);
    return new ReplyRetryingPayload(reader.readNonBlankString(Resources.messageIdField), reader.readInteger(Resources.attemptField),
      reader.readInteger(Resources.maximumField), reader.readNonBlankString(Resources.reasonField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.messageIdField]: this.messageId,
      [Resources.attemptField]: this.attempt,
      [Resources.maximumField]: this.maximum,
      [Resources.reasonField]: this.reason
    };
  }
}
