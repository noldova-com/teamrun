/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EventEmitter } from "node:events";

export class OpenPrograms {
  private readonly closings: Set<Promise<void>> = new Set();

  public add(program: EventEmitter): void {
    const closing = new Promise<void>(resolve => {
      program.once("close", () => resolve());
    });
    this.closings.add(closing);
    void closing.then(() => this.closings.delete(closing));
  }

  public async closedAsync(): Promise<void> {
    while (this.closings.size > 0)
      await Promise.all(this.closings);
  }
}
