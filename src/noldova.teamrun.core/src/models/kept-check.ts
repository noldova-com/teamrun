/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { WorkCheck } from "@noldova/teamrun.protocol";

import type { CheckerFault } from "./checker-fault.js";

export class KeptCheck {
  public readonly check: WorkCheck;
  public readonly folder: string;
  public readonly marks: ReadonlyMap<string, string | null>;
  public readonly open: readonly CheckerFault[];

  public constructor(check: WorkCheck, folder: string, marks: ReadonlyMap<string, string | null> = new Map(), open: readonly CheckerFault[] = []) {
    this.check = check;
    this.folder = folder;
    this.marks = marks;
    this.open = [...open];
  }

  public withCheck(check: WorkCheck): KeptCheck {
    return new KeptCheck(check, this.folder, this.marks, this.open);
  }
}
