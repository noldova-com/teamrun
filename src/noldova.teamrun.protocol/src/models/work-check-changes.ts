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

export class WorkCheckChanges {
  public readonly messageId: string;
  public readonly at: string;
  public readonly files: readonly string[];
  public readonly filesKey: string;
  public readonly uncompared: readonly string[];

  public constructor(messageId: string, at: string, files: readonly string[], filesKey: string, uncompared: readonly string[] = []) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdField);

    this.messageId = messageId;
    this.at = at;
    this.files = [...files];
    this.filesKey = filesKey;
    this.uncompared = [...uncompared];
  }

  public static fromJson(value: unknown, path?: string): WorkCheckChanges {
    const reader = JsonReader.fromValue(value, path);
    return new WorkCheckChanges(reader.readNonBlankString(Resources.messageIdField), reader.readString(Resources.atField),
      reader.readStringArray(Resources.filesField), reader.readString(Resources.filesKeyField),
      reader.readStringArray(Resources.uncomparedField));
  }

  public get isEmpty(): boolean {
    return this.files.length === 0 && this.uncompared.length === 0;
  }

  public toJson(): JsonObject {
    return { messageId: this.messageId, at: this.at, files: [...this.files], filesKey: this.filesKey, uncompared: [...this.uncompared] };
  }
}
