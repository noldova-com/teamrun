/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkItem } from "@noldova/desktop.runtime";
import type { IAwakeContext } from "@noldova/teamrun.runtime";

export class AwakeRecorder implements IAwakeContext {
  public readonly open: Set<WorkItem> = new Set();
  public readonly reasons: string[] = [];
  private ended: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public keepAwake(reason: string): WorkItem {
    this.reasons.push(reason);
    const item = new WorkItem(reason, t => {
      this.open.delete(t);
      this.ended.resolve();
      this.ended = Promise.withResolvers<void>();
    });
    this.open.add(item);
    return item;
  }

  public whenAnAskEnds(): Promise<void> {
    return this.ended.promise;
  }
}
