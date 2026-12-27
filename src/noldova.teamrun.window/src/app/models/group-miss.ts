/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class GroupMiss {
  public readonly teammateIds: readonly string[];
  public readonly isInBox: boolean;

  public constructor(teammateIds: readonly string[], isInBox: boolean) {
    this.teammateIds = [...teammateIds];
    this.isInBox = isInBox;
  }
}
