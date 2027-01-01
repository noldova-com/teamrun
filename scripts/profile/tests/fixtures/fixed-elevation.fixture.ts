/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WindowsElevation } from "@noldova/desktop.runtime";

export class FixedElevation extends WindowsElevation {
  private readonly elevated: boolean;

  public constructor(elevated: boolean) {
    super("windows-process.node");
    this.elevated = elevated;
  }

  public override isElevated(): boolean {
    return this.elevated;
  }
}
