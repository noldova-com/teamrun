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
import { ContentClip } from "../content-clip.js";

export class MessageContentReadParams {
  public readonly messageId: string;
  public readonly sequence: number;
  public readonly path: string;
  public readonly offset: number;

  public constructor(messageId: string, sequence: number, path: string, offset: number) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    if (!Number.isInteger(sequence) || sequence < 0)
      throw new ArgumentOutOfRangeException(Resources.sequenceField, sequence);
    if (!ContentClip.isPath(path))
      throw new ArgumentException(Resources.invalidContentPath, Resources.pathField);
    if (!Number.isInteger(offset) || offset < 0)
      throw new ArgumentOutOfRangeException(Resources.offsetField, offset);

    this.messageId = messageId;
    this.sequence = sequence;
    this.path = path;
    this.offset = offset;
  }

  public static fromJson(value: unknown, path?: string): MessageContentReadParams {
    const reader = JsonReader.fromValue(value, path);
    return new MessageContentReadParams(reader.readNonBlankString(Resources.messageIdField), reader.readInteger(Resources.sequenceField),
      reader.readString(Resources.pathField), reader.readInteger(Resources.offsetField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.messageIdField]: this.messageId,
      [Resources.sequenceField]: this.sequence,
      [Resources.pathField]: this.path,
      [Resources.offsetField]: this.offset
    };
  }
}
