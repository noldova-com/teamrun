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

export class UnusedCheckpoints {
  public readonly id: string;
  public readonly path: string | null;
  public readonly size: number;
  public readonly isRestoreStopped: boolean;

  public constructor(id: string, path: string | null, size: number, isRestoreStopped: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);

    this.id = id;
    this.path = path;
    this.size = size;
    this.isRestoreStopped = isRestoreStopped;
  }

  public static fromJson(value: unknown, path?: string): UnusedCheckpoints {
    const reader = JsonReader.fromValue(value, path);
    return new UnusedCheckpoints(reader.readNonBlankString(Resources.idField), reader.readNullableString(Resources.pathField),
      reader.readInteger(Resources.sizeField), reader.readBoolean(Resources.restoreStoppedField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.pathField]: this.path,
      [Resources.sizeField]: this.size,
      [Resources.restoreStoppedField]: this.isRestoreStopped
    };
  }
}
