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
  public readonly skipped: readonly string[];
  public readonly unrecorded: readonly string[];
  public readonly interrupted: boolean;

  public constructor(moved: readonly string[], ended: readonly string[], failed: readonly string[], skipped: readonly string[],
    unrecorded: readonly string[], interrupted: boolean) {
    for (const command of moved)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.movedField);
    for (const command of ended)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.endedField);
    for (const command of failed)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.failedField);
    for (const command of skipped)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.skippedField);
    for (const command of unrecorded)
      ArgumentException.throwIfNullOrWhitespace(command, Resources.unrecordedField);

    this.moved = [...moved];
    this.ended = [...ended];
    this.failed = [...failed];
    this.skipped = [...skipped];
    this.unrecorded = [...unrecorded];
    this.interrupted = interrupted;
  }

  public static fromJson(value: unknown, path?: string): CommandMoveResult {
    const reader = JsonReader.fromValue(value, path);
    return new CommandMoveResult(reader.readStringArray(Resources.movedField), reader.readStringArray(Resources.endedField),
      reader.readStringArray(Resources.failedField), reader.readStringArray(Resources.skippedField), reader.readStringArray(Resources.unrecordedField),
      reader.readBoolean(Resources.interruptedField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.movedField]: [...this.moved],
      [Resources.endedField]: [...this.ended],
      [Resources.failedField]: [...this.failed],
      [Resources.skippedField]: [...this.skipped],
      [Resources.unrecordedField]: [...this.unrecorded],
      [Resources.interruptedField]: this.interrupted
    };
  }
}
