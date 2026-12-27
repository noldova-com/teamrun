/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class LeftDraft {
  public readonly key: string;
  public readonly teammateIds: readonly string[];
  public readonly text: string;

  public constructor(key: string, teammateIds: readonly string[], text: string) {
    this.key = key;
    this.teammateIds = [...teammateIds];
    this.text = text;
  }
}
