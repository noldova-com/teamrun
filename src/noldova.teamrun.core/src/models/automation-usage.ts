/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AutomationUsage {
  public readonly until: string | null;

  public constructor(until: string | null) {
    this.until = until;
  }
}
