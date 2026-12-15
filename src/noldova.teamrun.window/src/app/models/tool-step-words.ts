/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ToolStepWords {
  public readonly running: string;
  public readonly done: string;
  public readonly failed: string;

  public constructor(running: string, done: string, undone: string) {
    this.running = running;
    this.done = done;
    this.failed = `Couldn't ${undone}`;
  }
}
