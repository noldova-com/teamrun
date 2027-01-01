/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { WorkOutcome } from "../enums/work-outcome.js";
import { Resources } from "../resources.js";

export class WorkResult {
  public readonly id: string;
  public readonly outcome: WorkOutcome;
  public readonly points: number;
  public readonly text: string;
  public readonly chatId: string;
  public readonly messageId: string | null;
  public readonly teammateId: string | null;
  public readonly endedAt: string;
  public readonly isCommandFailed: boolean;

  public constructor(id: string, outcome: WorkOutcome, points: number, text: string, chatId: string, messageId: string | null, teammateId: string | null,
    endedAt: string, isCommandFailed: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    if (!Number.isSafeInteger(points) || points < 0)
      throw new ArgumentOutOfRangeException(Resources.pointsField, points);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(endedAt, Resources.endedAtField);

    this.id = id;
    this.outcome = outcome;
    this.points = points;
    this.text = text;
    this.chatId = chatId;
    this.messageId = messageId;
    this.teammateId = teammateId;
    this.endedAt = endedAt;
    this.isCommandFailed = isCommandFailed;
  }

  public static fromReader(reader: JsonReader): WorkResult {
    return new WorkResult(reader.readNonBlankString(Resources.idField), reader.readOneOf(Resources.outcomeField, Object.values(WorkOutcome)),
      reader.readInteger(Resources.pointsField), reader.readString(Resources.textField), reader.readNonBlankString(Resources.chatIdField),
      reader.readNullableString(Resources.messageIdField), reader.readNullableString(Resources.teammateIdField),
      reader.readNonBlankString(Resources.endedAtField), reader.readBoolean(Resources.isCommandFailedField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.outcomeField]: this.outcome,
      [Resources.pointsField]: this.points,
      [Resources.textField]: this.text,
      [Resources.chatIdField]: this.chatId,
      [Resources.messageIdField]: this.messageId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.endedAtField]: this.endedAt,
      [Resources.isCommandFailedField]: this.isCommandFailed
    };
  }
}
