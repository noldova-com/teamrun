/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class QuotedNameCase {
  public readonly text: string;
  public readonly teammateIds: string;

  public constructor(text: string, teammateIds: string) {
    this.text = text;
    this.teammateIds = teammateIds;
  }
}
