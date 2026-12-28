/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class FullNotice {
  public readonly backAt: string | null;
  public readonly chatIds: Set<string>;

  public constructor(backAt: string | null, chatIds: Set<string>) {
    this.backAt = backAt;
    this.chatIds = chatIds;
  }

  public isTold(at: string): boolean {
    return !Object.isNull(this.backAt) && Date.parse(at) < Date.parse(this.backAt);
  }
}
