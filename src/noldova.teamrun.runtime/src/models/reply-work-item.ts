/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WorkItem } from "@noldova/desktop.runtime";

export class ReplyWorkItem implements Disposable {
  private readonly item: WorkItem;

  public readonly isCounted: boolean;

  public constructor(item: WorkItem, isCounted: boolean) {
    this.item = item;
    this.isCounted = isCounted;
  }

  public [Symbol.dispose](): void {
    this.item[Symbol.dispose]();
  }
}
