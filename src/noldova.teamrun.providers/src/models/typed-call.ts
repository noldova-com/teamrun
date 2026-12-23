/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class TypedCall {
  public readonly name: string | null;
  public readonly input: JsonValue;
  public readonly text: string | null;
  public readonly endedInput: JsonValue;

  public constructor(name: string | null, input: JsonValue, text: string | null, endedInput: JsonValue = input ?? Resources.unreadTypedInput) {
    this.name = name;
    this.input = input;
    this.text = text;
    this.endedInput = endedInput;
  }

  public get isTyped(): boolean {
    return !Object.isNull(this.name);
  }
}
