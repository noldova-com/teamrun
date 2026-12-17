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

import { Resources } from "../resources.js";
import { MessageAttachment } from "./message-attachment.js";

export class DraftWrite {
  public readonly id: string;
  public readonly revision: number;
  public readonly attachments: readonly MessageAttachment[];

  public constructor(id: string, revision: number, attachments: readonly MessageAttachment[]) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    if (!Number.isSafeInteger(revision) || revision < 1)
      throw new ArgumentException(Resources.draftRevisionInvalid, Resources.revisionField);

    this.id = id;
    this.revision = revision;
    this.attachments = [...attachments];
  }

  public static fromJson(value: unknown, path?: string): DraftWrite {
    return DraftWrite.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): DraftWrite {
    return new DraftWrite(reader.readNonBlankString(Resources.idField), reader.readInteger(Resources.revisionField),
      reader.readObjectArray(Resources.attachmentsField).map(t => MessageAttachment.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.revisionField]: this.revision,
      [Resources.attachmentsField]: this.attachments.map(t => t.toJson())
    };
  }
}
