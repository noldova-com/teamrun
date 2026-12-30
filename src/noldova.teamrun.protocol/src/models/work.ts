/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { MessageStatus } from "../enums/message-status.js";
import { Resources } from "../resources.js";

export class Work {
  public readonly id: string;
  public readonly text: string;
  public readonly isFromPerson: boolean;
  public readonly startedAt: string;
  public readonly endedAt: string | null;
  public readonly chatId: string;
  public readonly replyId: string;
  public readonly status: MessageStatus;
  public readonly teammateId: string | null;
  public readonly teammateIds: readonly string[];
  public readonly openReplyIds: readonly string[];

  public constructor(id: string, text: string, isFromPerson: boolean, startedAt: string, endedAt: string | null, chatId: string, replyId: string,
    status: MessageStatus, teammateId: string | null, teammateIds: readonly string[], openReplyIds: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    ArgumentException.throwIfNullOrWhitespace(startedAt, Resources.startedAtField);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    ArgumentException.throwIfNullOrWhitespace(replyId, Resources.replyIdField);

    this.id = id;
    this.text = text;
    this.isFromPerson = isFromPerson;
    this.startedAt = startedAt;
    this.endedAt = endedAt;
    this.chatId = chatId;
    this.replyId = replyId;
    this.status = status;
    this.teammateId = teammateId;
    this.teammateIds = [...teammateIds];
    this.openReplyIds = [...openReplyIds];
  }

  public static fromReader(reader: JsonReader): Work {
    return new Work(reader.readNonBlankString(Resources.idField), reader.readString(Resources.textField), reader.readBoolean(Resources.isFromPersonField),
      reader.readNonBlankString(Resources.startedAtField), reader.readNullableString(Resources.endedAtField),
      reader.readNonBlankString(Resources.chatIdField), reader.readNonBlankString(Resources.replyIdField),
      reader.readOneOf(Resources.statusField, Object.values(MessageStatus)), reader.readNullableString(Resources.teammateIdField),
      reader.readStringArray(Resources.teammateIdsField), reader.readStringArray(Resources.openReplyIdsField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.textField]: this.text,
      [Resources.isFromPersonField]: this.isFromPerson,
      [Resources.startedAtField]: this.startedAt,
      [Resources.endedAtField]: this.endedAt,
      [Resources.chatIdField]: this.chatId,
      [Resources.replyIdField]: this.replyId,
      [Resources.statusField]: this.status,
      [Resources.teammateIdField]: this.teammateId,
      [Resources.teammateIdsField]: [...this.teammateIds],
      [Resources.openReplyIdsField]: [...this.openReplyIds]
    };
  }
}
