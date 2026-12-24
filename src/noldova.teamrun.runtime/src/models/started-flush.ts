/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StartedFlush {
  public readonly saved: Promise<void>;
  public readonly writer: string;

  public constructor(saved: Promise<void>, writer: string) {
    this.saved = saved;
    this.writer = writer;
  }
}
