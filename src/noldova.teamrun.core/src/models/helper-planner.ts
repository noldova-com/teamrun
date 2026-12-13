/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HelperPlanner {
  public readonly teammateId: string;
  public readonly kind: string;
  public readonly planning: boolean;

  public constructor(teammateId: string, kind: string, planning: boolean) {
    this.teammateId = teammateId;
    this.kind = kind;
    this.planning = planning;
  }
}
