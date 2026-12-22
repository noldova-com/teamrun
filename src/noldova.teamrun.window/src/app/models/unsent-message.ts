/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnsentMessage {
  public readonly providerId: string | null;
  public readonly teammateId: string | null;
  public readonly isHeldBack: boolean;

  public constructor(providerId: string | null, teammateId: string | null, isHeldBack: boolean = false) {
    this.providerId = providerId;
    this.teammateId = teammateId;
    this.isHeldBack = isHeldBack;
  }
}
