/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class StoredKeyFinding {
  public readonly hidden: JsonObject | null;
  public readonly isLeft: boolean;

  public constructor(hidden: JsonObject | null, isLeft: boolean) {
    this.hidden = hidden;
    this.isLeft = isLeft;
  }
}
