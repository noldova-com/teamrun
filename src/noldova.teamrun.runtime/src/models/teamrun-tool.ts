/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IToolDescriptor } from "@noldova/desktop.runtime";
import type { JsonObject, JsonValue } from "@noldova/context.json";

export class TeamRunTool {
  public readonly descriptor: IToolDescriptor;
  public readonly command: string;
  private readonly values: ReadonlyMap<string, string>;
  private readonly defaults: Readonly<Record<string, JsonValue>>;
  private readonly callerValue: string | null;

  public constructor(descriptor: IToolDescriptor, command: string, values: ReadonlyMap<string, string> = new Map(),
    defaults: Readonly<Record<string, JsonValue>> = {}, callerValue: string | null = null) {
    this.descriptor = descriptor;
    this.command = command;
    this.values = values;
    this.defaults = defaults;
    this.callerValue = callerValue;
  }

  public get takesCaller(): boolean {
    return !Object.isNull(this.callerValue);
  }

  public toValues(input: JsonObject, caller: string | null = null): Record<string, JsonValue> {
    const values: Record<string, JsonValue> = { ...this.defaults };
    for (const [argument, value] of this.values) {
      const given = input[argument];
      if (!Object.isUndefined(given) && given !== false)
        values[value] = given;
    }
    if (!Object.isNull(this.callerValue))
      values[this.callerValue] = caller ?? String.empty;
    return values;
  }
}
