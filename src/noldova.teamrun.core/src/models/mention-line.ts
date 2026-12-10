/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MentionLine {
  public readonly teammateId: string;
  public readonly start: number;

  public constructor(teammateId: string, start: number) {
    this.teammateId = teammateId;
    this.start = start;
  }
}
