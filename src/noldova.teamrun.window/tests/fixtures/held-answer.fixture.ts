/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

import { DeferredResponse } from "./deferred-response.fixture";

export class HeldAnswer extends DeferredResponse {
  public isReleased: boolean = false;

  public override resolve(value: JsonValue): void {
    this.isReleased = true;
    super.resolve(value);
  }
}
