/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class DraftCase {
  public readonly when: string;
  public readonly kept: string | null;

  public constructor(when: string, kept: string | null) {
    this.when = when;
    this.kept = kept;
  }
}
