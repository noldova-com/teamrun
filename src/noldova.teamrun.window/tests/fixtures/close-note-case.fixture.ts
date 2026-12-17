/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CloseNoteCase {
  public readonly titles: readonly string[];
  public readonly reasons: readonly string[];
  public readonly note: string;

  public constructor(titles: readonly string[], reasons: readonly string[], note: string) {
    this.titles = titles;
    this.reasons = reasons;
    this.note = note;
  }
}
