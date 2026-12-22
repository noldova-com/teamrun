/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class CodexSteer {
  public readonly input: readonly JsonObject[];
  public readonly answered: Promise<void>;

  public constructor(input: readonly JsonObject[], answered: Promise<void>) {
    this.input = input;
    this.answered = answered;
  }
}
