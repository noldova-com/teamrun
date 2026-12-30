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

export class WorkCheckSendBackParams {
  public readonly messageId: string;
  public readonly text: string;

  public constructor(messageId: string, text: string) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);

    this.messageId = messageId;
    this.text = text;
  }

  public static fromJson(value: unknown, path?: string): WorkCheckSendBackParams {
    return WorkCheckSendBackParams.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WorkCheckSendBackParams {
    return new WorkCheckSendBackParams(reader.readNonBlankString(Resources.messageIdField),
      reader.readString(Resources.textField));
  }

  public toJson(): JsonObject {
    return { messageId: this.messageId, text: this.text };
  }
}
