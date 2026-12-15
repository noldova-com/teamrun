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
import { PersonFlag } from "../person-flag.js";

export class PersonFlagsPayload {
  public readonly chatId: string;
  public readonly flags: readonly PersonFlag[];

  public constructor(chatId: string, flags: readonly PersonFlag[]) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);
    if (flags.some(t => t.chatId !== chatId))
      throw new ArgumentException(Resources.personFlagOfAnotherChat, Resources.flagsField);

    this.chatId = chatId;
    this.flags = [...flags];
  }

  public static fromJson(value: unknown, path?: string): PersonFlagsPayload {
    const reader = JsonReader.fromValue(value, path);
    return new PersonFlagsPayload(reader.readNonBlankString(Resources.chatIdField),
      reader.readObjectArray(Resources.flagsField).map(t => PersonFlag.fromReader(t)));
  }

  public toJson(): JsonObject {
    return {
      [Resources.chatIdField]: this.chatId,
      [Resources.flagsField]: this.flags.map(t => t.toJson())
    };
  }
}
