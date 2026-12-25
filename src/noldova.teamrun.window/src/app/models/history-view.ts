/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HistoryView {
  public constructor(public readonly drawn: () => readonly number[], public readonly hasSelection: () => boolean) {
  }

  public get selected(): readonly number[] {
    return this.hasSelection() ? this.drawn() : [];
  }
}
