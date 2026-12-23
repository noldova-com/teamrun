/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IRunKeeper } from "../../interfaces/i-run-keeper.js";

export class RunKeeper implements IRunKeeper {
  private readonly keepAgain: () => boolean;
  private readonly noteRepair: (repair: (() => Promise<void>) | null) => void;

  public constructor(keepAgain: () => boolean, noteRepair: (repair: (() => Promise<void>) | null) => void) {
    this.keepAgain = keepAgain;
    this.noteRepair = noteRepair;
  }

  public keep(): boolean {
    return this.keepAgain();
  }

  public noteUnsaved(repair: (() => Promise<void>) | null): void {
    this.noteRepair(repair);
  }
}
