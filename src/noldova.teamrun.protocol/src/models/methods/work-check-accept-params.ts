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

export class WorkCheckAcceptParams {
  public readonly messageId: string;
  public readonly at: string;

  public constructor(messageId: string, at: string) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    ArgumentException.throwIfNullOrWhitespace(at, Resources.atField);

    this.messageId = messageId;
    this.at = at;
  }

  public static fromJson(value: unknown, path?: string): WorkCheckAcceptParams {
    return WorkCheckAcceptParams.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WorkCheckAcceptParams {
    return new WorkCheckAcceptParams(reader.readNonBlankString(Resources.messageIdField),
      reader.readNonBlankString(Resources.atField));
  }

  public toJson(): JsonObject {
    return { messageId: this.messageId, at: this.at };
  }
}
