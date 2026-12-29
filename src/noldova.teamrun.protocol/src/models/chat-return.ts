/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ChatReturn {
  public readonly messageId: string;
  public readonly senderName: string;

  public constructor(messageId: string, senderName: string) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);
    ArgumentException.throwIfNullOrWhitespace(senderName, Resources.senderNameField);

    this.messageId = messageId;
    this.senderName = senderName;
  }

  public static fromReader(reader: JsonReader): ChatReturn {
    return new ChatReturn(reader.readNonBlankString(Resources.messageIdField), reader.readNonBlankString(Resources.senderNameField));
  }

  public toJson(): JsonObject {
    return { [Resources.messageIdField]: this.messageId, [Resources.senderNameField]: this.senderName };
  }
}
