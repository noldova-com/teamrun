/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class CommandMoveResult {
  public readonly moved: readonly string[];
  public readonly ended: readonly string[];
  public readonly failed: readonly string[];

  public constructor(moved: readonly string[], ended: readonly string[], failed: readonly string[]) {
    for (const command of moved)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.movedField);
    for (const command of ended)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.endedField);
    for (const command of failed)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.failedField);

    this.moved = [...moved];
    this.ended = [...ended];
    this.failed = [...failed];
  }

  public static fromJson(value: unknown, path?: string): CommandMoveResult {
    const reader = JsonReader.fromValue(value, path);
    return new CommandMoveResult(reader.readStringArray(Resources.movedField), reader.readStringArray(Resources.endedField),
      reader.readStringArray(Resources.failedField));
  }

  public toJson(): JsonObject {
    return { [Resources.movedField]: [...this.moved], [Resources.endedField]: [...this.ended], [Resources.failedField]: [...this.failed] };
  }
}
