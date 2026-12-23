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

import { Resources } from "../resources.js";

export class PersonFlag {
  public readonly id: string;
  public readonly chatId: string;
  public readonly teammateId: string | null;
  public readonly messageId: string;
  public readonly messageSequence: number;
  public readonly line: string;
  public readonly createdAt: string;
  public readonly suggestedAnswer: string | null;

  public constructor(id: string, chatId: string, teammateId: string | null, messageId: string, messageSequence: number, line: string,
    createdAt: string, suggestedAnswer: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(teammateId))
      ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    if (!Number.isSafeInteger(messageSequence) || messageSequence < 0)
      throw new ArgumentOutOfRangeException(Resources.messageSequenceField, messageSequence);
    PersonFlag.requireLine(line);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    PersonFlag.requireSuggestedAnswer(suggestedAnswer);

    this.id = id;
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.messageId = messageId;
    this.messageSequence = messageSequence;
    this.line = line;
    this.createdAt = createdAt;
    this.suggestedAnswer = suggestedAnswer;
  }

  public static requireLine(line: string): void {
    ArgumentException.throwIfNullOrWhitespace(line, Resources.lineField);
    if (line.length > Resources.maximumPersonFlagLength || Resources.lineBreakPattern.test(line))
      throw new ArgumentException(Resources.personFlagNotOneLine, Resources.lineField);
  }

  public static requireSeenLine(line: string): void {
    PersonFlag.requireLine(line);
    if (!PersonFlag.isSeen(line))
      throw new ArgumentException(Resources.personFlagUnseen, Resources.lineField);
  }

  public static requireSuggestedAnswer(answer: string | null): void {
    if (Object.isNull(answer))
      return;
    ArgumentException.throwIfNullOrWhitespace(answer, Resources.suggestedAnswerField);
    if (answer.length > Resources.maximumPersonFlagLength || !PersonFlag.isSeen(answer))
      throw new ArgumentException(Resources.suggestedAnswerNotOneLine, Resources.suggestedAnswerField);
  }

  public static fromJson(value: unknown, path?: string): PersonFlag {
    return PersonFlag.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): PersonFlag {
    return new PersonFlag(reader.readNonBlankString(Resources.idField), reader.readNonBlankString(Resources.chatIdField),
      reader.readNullableString(Resources.teammateIdField), reader.readNonBlankString(Resources.messageIdField),
      reader.readInteger(Resources.messageSequenceField),
      reader.readNonBlankString(Resources.lineField), reader.readNonBlankString(Resources.createdAtField),
      reader.readOptionalString(Resources.suggestedAnswerField) ?? null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.chatIdField]: this.chatId,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.messageIdField]: this.messageId,
      [Resources.messageSequenceField]: this.messageSequence,
      [Resources.lineField]: this.line,
      [Resources.createdAtField]: this.createdAt,
      ...Object.isNull(this.suggestedAnswer) ? {} : { [Resources.suggestedAnswerField]: this.suggestedAnswer }
    };
  }

  private static isSeen(text: string): boolean {
    return Resources.seenTextPattern.test(text) && !Resources.unseenTextPattern.test(text);
  }
}
