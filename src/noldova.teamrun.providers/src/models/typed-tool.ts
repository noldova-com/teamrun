/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Resources as CoreResources } from "@noldova/teamrun.core";

export class TypedTool {
  public readonly name: string;
  public readonly target: string;
  public readonly typed: string;
  public readonly others: readonly string[];
  public readonly isRestorable: boolean;

  public constructor(name: string, target: string, typed: string, others: readonly string[], isRestorable: boolean) {
    this.name = name;
    this.target = target;
    this.typed = typed;
    this.others = others;
    this.isRestorable = isRestorable;
  }

  public isIn(input: JsonObject): boolean {
    return Object.hasOwn(input, this.target) && Object.hasOwn(input, this.typed);
  }

  public isNamedIn(text: string): boolean {
    return text.includes(this.target) && text.includes(this.typed);
  }

  public isReadable(input: JsonObject): boolean {
    return Object.isString(input[this.target]) && Object.isString(input[this.typed]);
  }

  public isWhole(input: JsonObject): boolean {
    return this.isReadable(input) && Object.entries(input).every(([field, value]) => field === this.target || field === this.typed
      || this.others.includes(field) && !Object.isObject(value));
  }

  public hide(input: JsonObject): JsonObject {
    return { ...input, [this.typed]: CoreResources.maskedSecret };
  }

  public textOf(input: JsonObject): string | null {
    const text = input[this.typed];
    return this.isRestorable && Object.isString(text) ? text : null;
  }
}
