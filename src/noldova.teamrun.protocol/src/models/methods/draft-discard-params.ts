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

import { DraftWriteId } from "../draft-write-id.js";
import { Resources } from "../../resources.js";

export class DraftDiscardParams {
  public readonly chatId: string;
  public readonly revision: number | null;
  public readonly write: DraftWriteId | null;

  public constructor(chatId: string, revision: number | null = null, write: DraftWriteId | null = null) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (!Object.isNull(revision) && (!Number.isSafeInteger(revision) || revision < 0))
      throw new ArgumentException(Resources.draftBaseRevisionInvalid, Resources.revisionField);

    this.chatId = chatId;
    this.revision = revision;
    this.write = write;
  }

  public static fromJson(value: unknown, path?: string): DraftDiscardParams {
    const reader = JsonReader.fromValue(value, path);
    const write = reader.hasField(Resources.writeField) ? reader.readNullableObject(Resources.writeField) : null;
    return new DraftDiscardParams(reader.readNonBlankString(Resources.chatIdField), reader.readNullableInteger(Resources.revisionField),
      Object.isNull(write) ? null : DraftWriteId.fromReader(write));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.revisionField]: this.revision,
      [Resources.writeField]: this.write?.toJson() ?? null
    };
  }
}
