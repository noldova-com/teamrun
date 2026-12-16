/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PersonFlag } from "@noldova/teamrun.protocol";

export class TakenOutFlag {
  public readonly flag: PersonFlag;
  public readonly quotesBefore: number;

  public constructor(flag: PersonFlag, quotesBefore: number) {
    this.flag = flag;
    this.quotesBefore = quotesBefore;
  }
}
