/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IProcessTree } from "@noldova/teamrun.providers";

export class SettledProcessTree implements IProcessTree {
  public readonly asked: string[] = [];

  public endTree(): Promise<boolean> {
    this.asked.push("endTree");

    return Promise.resolve(true);
  }

  public endOwnTree(): Promise<boolean> {
    this.asked.push("endOwnTree");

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
}
