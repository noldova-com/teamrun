/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

export class CutEntry {
  public readonly key: string | number;
  public readonly value: JsonValue;

  public constructor(key: string | number, value: JsonValue) {
    this.key = key;
    this.value = value;
  }
}
