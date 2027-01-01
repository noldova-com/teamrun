/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { AttachmentInput } from "../attachment-input.js";
import { RequestedSettings } from "../requested-settings.js";

export class MessageSendParams {
  public readonly chatId: string;
  public readonly text: string;
  public readonly requested: RequestedSettings | null;
  public readonly providerId: string | null;
  public readonly attachments: readonly AttachmentInput[];
  public readonly mentionedTeammateIds: readonly string[];
  public readonly responderTeammateId: string | null;
  public readonly senderToken: string | null;
  public readonly wakeWhenDone: boolean;
  public readonly answeredFlagIds: readonly string[];
  public readonly urgent: boolean;
  public readonly answersQuestion: boolean;
  public readonly sendId: string | null;

  public constructor(chatId: string, text: string, requested: RequestedSettings | null, providerId: string | null,
    attachments: readonly AttachmentInput[] = [], mentionedTeammateIds: readonly string[] = [], responderTeammateId: string | null = null,
    senderToken: string | null = null, wakeWhenDone: boolean = false, answeredFlagIds: readonly string[] = [],
    urgent: boolean = false, answersQuestion: boolean = false, sendId: string | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (attachments.length === 0)
      ArgumentException.throwIfNullOrWhitespace(text, Resources.textField);
    if (!Object.isNull(providerId))
      ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    for (const id of mentionedTeammateIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.mentionedTeammateIdsField);
    if (!Object.isNull(responderTeammateId))
      ArgumentException.throwIfNullOrWhitespace(responderTeammateId, Resources.responderTeammateIdField);
    if (!Object.isNull(senderToken))
      ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);
    if (wakeWhenDone && Object.isNull(senderToken))
      throw new ArgumentException(Resources.wakeFromTokenOnly, Resources.wakeWhenDoneField);
    for (const id of answeredFlagIds)
      ArgumentException.throwIfNullOrWhitespace(id, Resources.answeredFlagIdsField);
    if (answeredFlagIds.length > 0 && !Object.isNull(senderToken))
      throw new ArgumentException(Resources.answersFromPersonOnly, Resources.answeredFlagIdsField);
    if (urgent && (Object.isNull(senderToken) || String.isNullOrWhitespace(text)))
      throw new ArgumentException(Resources.urgentFromTokenOnly, Resources.urgentField);
    if (answersQuestion && (!Object.isNull(senderToken) || mentionedTeammateIds.length > 0))
      throw new ArgumentException(Resources.answerGoesToAsker, Resources.answersQuestionField);
    if (!Object.isNull(sendId))
      ArgumentException.throwIfNullOrWhitespace(sendId, Resources.sendIdField);

    this.chatId = chatId;
    this.text = text;
    this.requested = requested;
    this.providerId = providerId;
    this.attachments = [...attachments];
    this.mentionedTeammateIds = [...mentionedTeammateIds];
    this.responderTeammateId = responderTeammateId;
    this.senderToken = senderToken;
    this.wakeWhenDone = wakeWhenDone;
    this.answeredFlagIds = answersQuestion ? [] : [...answeredFlagIds];
    this.urgent = urgent;
    this.answersQuestion = answersQuestion;
    this.sendId = sendId;
  }

  public static fromJson(value: unknown, path?: string): MessageSendParams {
    return MessageSendParams.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): MessageSendParams {
    if (reader.hasField(Resources.senderField))
      throw new ArgumentException(Resources.senderFromTokenOnly, Resources.senderField);
    const requested = reader.readNullableObject(Resources.requestedField);
    return new MessageSendParams(
      reader.readNonBlankString(Resources.chatIdField),
      reader.readString(Resources.textField),
      Object.isNull(requested) ? null : RequestedSettings.fromReader(requested),
      reader.readNullableString(Resources.providerIdField),
      reader.hasField(Resources.attachmentsField)
        ? reader.readObjectArray(Resources.attachmentsField).map(t => AttachmentInput.fromReader(t)) : [],
      reader.hasField(Resources.mentionedTeammateIdsField) ? reader.readStringArray(Resources.mentionedTeammateIdsField) : [],
      reader.hasField(Resources.responderTeammateIdField) ? reader.readNullableString(Resources.responderTeammateIdField) : null,
      reader.hasField(Resources.senderTokenField) ? reader.readNonBlankString(Resources.senderTokenField) : null,
      reader.hasField(Resources.wakeWhenDoneField) ? reader.readBoolean(Resources.wakeWhenDoneField) : false,
      reader.hasField(Resources.answeredFlagIdsField) ? reader.readStringArray(Resources.answeredFlagIdsField) : [],
      reader.hasField(Resources.urgentField) ? reader.readBoolean(Resources.urgentField) : false,
      reader.hasField(Resources.answersQuestionField) ? reader.readBoolean(Resources.answersQuestionField) : false,
      reader.hasField(Resources.sendIdField) ? reader.readNonBlankString(Resources.sendIdField) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.textField]: this.text,
      [Resources.requestedField]: Object.isNull(this.requested) ? null : this.requested.toJson(),
      [Resources.providerIdField]: this.providerId,
      [Resources.mentionedTeammateIdsField]: [...this.mentionedTeammateIds],
      [Resources.responderTeammateIdField]: this.responderTeammateId,
      ...(Object.isNull(this.senderToken) ? {} : { [Resources.senderTokenField]: this.senderToken }),
      ...(this.wakeWhenDone ? { [Resources.wakeWhenDoneField]: true } : {}),
      ...(this.answeredFlagIds.length === 0 ? {} : { [Resources.answeredFlagIdsField]: [...this.answeredFlagIds] }),
      ...(this.urgent ? { [Resources.urgentField]: true } : {}),
      ...(this.answersQuestion ? { [Resources.answersQuestionField]: true } : {}),
      ...(Object.isNull(this.sendId) ? {} : { [Resources.sendIdField]: this.sendId }),
      ...(this.attachments.length === 0 ? {} : { [Resources.attachmentsField]: this.attachments.map(t => t.toJson()) })
    };
  }
}
