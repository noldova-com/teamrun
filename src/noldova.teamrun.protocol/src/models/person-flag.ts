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

export class PersonFlag {
  public readonly id: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly messageId: string;
  public readonly messageSequence: number;
  public readonly line: string;
  public readonly createdAt: string;

  public constructor(id: string, chatId: string, teammateId: string | null, messageId: string, messageSequence: number, line: string,
    createdAt: string) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(teammateId))
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    if (!Number.isSafeInteger(messageSequence) || messageSequence < 0)
      throw new ArgumentOutOfRangeException(Resources.messageSequenceField, messageSequence);
    PersonFlag.requireLine(line);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);

    this.id = id;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.messageId = messageId;
    this.messageSequence = messageSequence;
    this.line = line;
    this.createdAt = createdAt;
  }

  public static requireLine(line: string): void {
    ArgumentException.throwIfNullOrWhitespace(line, Resources.lineField);
    if (line.length > Resources.maximumPersonFlagLength || Resources.lineBreakPattern.test(line))
      throw new ArgumentException(Resources.personFlagNotOneLine, Resources.lineField);
  }

  public static fromJson(value: unknown, path?: string): PersonFlag {
    return PersonFlag.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PersonFlag {
    return new PersonFlag(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.chatIdField),
      reader.readNullableString(Resources.teammateIdField), reader.readNonBlankString(Resources.messageIdField),
      reader.readInteger(Resources.messageSequenceField),
      reader.readNonBlankString(Resources.lineField), reader.readNonBlankString(Resources.createdAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.messageIdField]: this.messageId,
      [Resources.messageSequenceField]: this.messageSequence,
      [Resources.lineField]: this.line,
      [Resources.createdAtField]: this.createdAt
    };
  }
}
