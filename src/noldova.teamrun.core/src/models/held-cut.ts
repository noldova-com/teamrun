/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

export class HeldCut {
  public readonly key: string;
  public readonly isArray: boolean;
  public readonly entries: readonly (readonly [string | number, JsonValue])[];

  public constructor(key: string, isArray: boolean, entries: readonly (readonly [string | number, JsonValue])[]) {
    this.key = key;
    this.isArray = isArray;
    this.entries = entries;
  }
}
