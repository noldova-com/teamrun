/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ILeftoverSweep, IProcessTree, LeftProcess } from "@noldova/teamrun.providers";

export class SettledProcessTree implements IProcessTree, ILeftoverSweep {
  public readonly asked: string[] = [];
  public readonly startedBy: number[] = [];
  public readonly left: LeftProcess[] = [];

  public endTree(): Promise<boolean> {
    this.asked.push("endTree");

    return Promise.resolve(true);
  }

  public endOwnTree(_processId: number, startedBy: number): Promise<boolean> {
    this.asked.push("endOwnTree");
    this.startedBy.push(startedBy);

    return Promise.resolve(true);
  }

  public endDescendants(): Promise<void> {
    this.asked.push("endDescendants");

    return Promise.resolve();
  }

  public endLeftovers(): Promise<void> {
    this.asked.push("endLeftovers");

    return Promise.resolve();
  }

  public endAllLeftoversAsync(exits: readonly LeftProcess[]): Promise<void> {
    this.asked.push("endAllLeftovers");
    this.left.push(...exits);

    return Promise.resolve();
  }
}
