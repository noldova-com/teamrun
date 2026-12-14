/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class SettledSteer {
  public readonly message: Message | null;
  public readonly leaves: boolean;

  public constructor(message: Message | null, leaves: boolean) {
    this.message = message;
    this.leaves = leaves;
  }
}
