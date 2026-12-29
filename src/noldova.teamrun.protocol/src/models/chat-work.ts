/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class ChatWork {
  public readonly repliers: readonly string[];
  public readonly askers: readonly string[];
  public readonly taskCount: number;
  public readonly reminderAt: string | null;

  public constructor(repliers: readonly string[], askers: readonly string[], taskCount: number, reminderAt: string | null) {
    ArgumentOutOfRangeException.throwIfNegative(taskCount, Resources.taskCountField);

    this.repliers = [...repliers];
    this.askers = [...askers];
    this.taskCount = taskCount;
    this.reminderAt = reminderAt;
  }

  public get isEmpty(): boolean {
    return this.repliers.length === 0 && this.askers.length === 0 && this.taskCount === 0 && Object.isNull(this.reminderAt);
  }

  public static fromJson(value: unknown, path?: string): ChatWork {
    const reader = JsonReader.fromValue(value, path);
    return new ChatWork(reader.readStringArray(Resources.repliersField), reader.readStringArray(Resources.askersField),
      reader.readInteger(Resources.taskCountField), reader.readNullableString(Resources.reminderAtField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.repliersField]: [...this.repliers],
      [Resources.askersField]: [...this.askers],
      [Resources.taskCountField]: this.taskCount,
      [Resources.reminderAtField]: this.reminderAt
    };
  }
}
