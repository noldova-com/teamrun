/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../../resources.js";

export class WorkCheckStartParams {
  public readonly messageId: string;
  public readonly teammateId: string;
  public readonly runsCommands: boolean;
  public readonly commandsKey: string;

  public constructor(messageId: string, teammateId: string, runsCommands: boolean, commandsKey: string) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    ArgumentException.throwIfNullOrWhitespace(teammateId, Resources.teammateIdField);

    this.messageId = messageId;
    this.teammateId = teammateId;
    this.runsCommands = runsCommands;
    this.commandsKey = commandsKey;
  }

  public static fromJson(value: unknown, path?: string): WorkCheckStartParams {
    return WorkCheckStartParams.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WorkCheckStartParams {
    return new WorkCheckStartParams(reader.readNonBlankString(Resources.messageIdField),
      reader.readNonBlankString(Resources.teammateIdField),
      reader.readBoolean(Resources.runsCommandsField),
      reader.readString(Resources.commandsKeyField));
  }

  public toJson(): JsonObject {
    return { messageId: this.messageId, teammateId: this.teammateId, runsCommands: this.runsCommands, commandsKey: this.commandsKey };
  }
}
