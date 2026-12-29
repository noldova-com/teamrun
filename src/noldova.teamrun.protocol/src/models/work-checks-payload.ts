/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { type JsonObject, JsonReader } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { WorkCheck } from "./work-check.js";

export class WorkChecksPayload {
  public readonly chatId: string;
  public readonly checks: readonly WorkCheck[];
  public readonly isOffered: boolean;

  public constructor(chatId: string, checks: readonly WorkCheck[], isOffered: boolean) {
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);

    this.chatId = chatId;
    this.checks = [...checks];
    this.isOffered = isOffered;
  }

  public static fromJson(value: unknown, path?: string): WorkChecksPayload {
    return WorkChecksPayload.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): WorkChecksPayload {
    return new WorkChecksPayload(reader.readNonBlankString(Resources.chatIdField),
      reader.readObjectArray(Resources.checksField).map(t => WorkCheck.fromReader(t)),
      reader.readBoolean(Resources.isOfferedField));
  }

  public toJson(): JsonObject {
    return { chatId: this.chatId, checks: this.checks.map(t => t.toJson()), isOffered: this.isOffered };
  }
}
