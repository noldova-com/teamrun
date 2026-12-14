/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CloseNoteCase {
  public readonly waiting: readonly string[];
  public readonly failed: readonly string[];
  public readonly edited: readonly string[];
  public readonly note: string;

  public constructor(waiting: readonly string[], failed: readonly string[], edited: readonly string[], note: string) {
    this.waiting = waiting;
    this.failed = failed;
    this.edited = edited;
    this.note = note;
  }
}
