/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MatchedNameCase {
  public readonly text: string;
  public readonly teammateId: string;
  public readonly mentioned: string;

  public constructor(text: string, teammateId: string, mentioned: string) {
    this.text = text;
    this.teammateId = teammateId;
    this.mentioned = mentioned;
  }
}
