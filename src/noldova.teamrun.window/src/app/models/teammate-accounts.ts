/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AccountUse } from "./account-use";

export class TeammateAccounts {
  public readonly inUse: AccountUse;
  public readonly others: readonly AccountUse[];
  public readonly next: AccountUse | null;

  public constructor(inUse: AccountUse, others: readonly AccountUse[], next: AccountUse | null) {
    this.inUse = inUse;
    this.others = others;
    this.next = next;
  }

  public get all(): readonly AccountUse[] {
    return [this.inUse, ...this.others];
  }

  public get areUsedUp(): boolean {
    return this.all.every(t => !t.hasRoom);
  }
}
