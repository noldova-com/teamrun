/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class SentWaitingMessage {
  public readonly id: string;
  public readonly replyIds: readonly string[];

  public constructor(id: string, replyIds: readonly string[]) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.id = id;
    this.replyIds = [...replyIds];
  }

  public static fromReader(reader: JsonReader): SentWaitingMessage {
    return new SentWaitingMessage(reader.readNonBlankString(Resources.idField), reader.readStringArray(Resources.replyIdsField));
  }

  public toJson(): JsonObject {
    return { [Resources.idField]: this.id, [Resources.replyIdsField]: [...this.replyIds] };
  }
}
