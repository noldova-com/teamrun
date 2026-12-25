/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISecretWait } from "../../interfaces/i-secret-wait.js";

export class ModelListWait implements ISecretWait {
  private readonly follow: (read: Promise<unknown>) => void;

  public constructor(follow: (read: Promise<unknown>) => void) {
    this.follow = follow;
  }

  public watch(read: Promise<unknown>): void {
    this.follow(read);
  }

  public awaitAsync<T>(read: Promise<T>): Promise<T> {
    this.watch(read);
    return read;
  }

  public untilStoppedAsync<T>(work: Promise<T>): Promise<T> {
    return work;
  }
}
