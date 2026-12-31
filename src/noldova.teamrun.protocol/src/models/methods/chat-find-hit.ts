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

export class ChatFindHit {
  public readonly chatId: string;
  public readonly projectId: string | null;
  public readonly title: string;
  public readonly teammateNames: readonly string[];
  public readonly updatedAt: string;
  public readonly isArchived: boolean;

  public constructor(chatId: string, projectId: string | null, title: string, teammateNames: readonly string[], updatedAt: string,
    isArchived: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(projectId))
      ArgumentException.throwIfNullOrWhitespace(projectId, Resources.projectIdField);
    for (const name of teammateNames)
      ArgumentException.throwIfNullOrWhitespace(name, Resources.teammateNamesField);
    ArgumentException.throwIfNullOrWhitespace(updatedAt, Resources.updatedAtField);

    this.chatId = chatId;
    this.projectId = projectId;
    this.title = title;
    this.teammateNames = [...teammateNames];
    this.updatedAt = updatedAt;
    this.isArchived = isArchived;
  }

  public static fromJson(value: unknown, path?: string): ChatFindHit {
    return ChatFindHit.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ChatFindHit {
    return new ChatFindHit(
      reader.readNonBlankString(Resources.chatIdField),
      Object.isNull(reader.readNullableString(Resources.projectIdField)) ? null : reader.readNonBlankString(Resources.projectIdField),
      reader.readString(Resources.titleField),
      reader.readStringArray(Resources.teammateNamesField),
      reader.readNonBlankString(Resources.updatedAtField),
      reader.hasField(Resources.isArchivedField) && reader.readBoolean(Resources.isArchivedField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.projectIdField]: this.projectId,
      [Resources.titleField]: this.title,
      [Resources.teammateNamesField]: [...this.teammateNames],
      [Resources.updatedAtField]: this.updatedAt,
      [Resources.isArchivedField]: this.isArchived
    };
  }
}
