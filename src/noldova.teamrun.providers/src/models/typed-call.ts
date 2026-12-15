/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";

export class TypedCall {
  public readonly name: string | null;
  public readonly input: JsonValue;
  public readonly text: string | null;

  public constructor(name: string | null, input: JsonValue, text: string | null) {
    this.name = name;
    this.input = input;
    this.text = text;
  }

  public get isTyped(): boolean {
    return !Object.isNull(this.name);
  }
}
