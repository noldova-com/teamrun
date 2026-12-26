/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../../resources.js";
import { MessageShape } from "../message-shape.js";

export class MessageShapes {
  public readonly start: number;
  public readonly messages: readonly MessageShape[];

  public constructor(start: number, messages: readonly MessageShape[]) {
    if (!Number.isInteger(start) || start < 0)
      throw new ArgumentOutOfRangeException(Resources.startField, start);

    this.start = start;
    this.messages = [...messages];
  }

  public static fromJson(value: unknown, path?: string): MessageShapes {
    const reader = JsonReader.fromValue(value, path);
    return new MessageShapes(reader.readInteger(Resources.startField), reader.readObjectArray(Resources.messagesField).map(t => MessageShape.fromReader(t)));
  }

  public toJson(): JsonObject {
    return { [Resources.startField]: this.start, [Resources.messagesField]: this.messages.map(t => t.toJson()) };
  }
}
