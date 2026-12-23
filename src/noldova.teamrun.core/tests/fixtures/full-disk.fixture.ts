/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CoreHost } from "./core-host.fixture.js";

export class FullDisk implements AsyncDisposable {
  private readonly allowAsync: () => Promise<unknown>;
  private isFull: boolean = true;

  public count: number = 0;

  public constructor(host: CoreHost, refusals: number, allowAsync: () => Promise<unknown>) {
    this.allowAsync = allowAsync;
    const insertAsync = host.messages.insertAsync.bind(host.messages);
    host.messages.insertAsync = async (message, transaction) => {
      if (this.isFull) {
        this.count += 1;
        if (this.count <= refusals)
          throw new Error("The disk is full");
      }
      await insertAsync(message, transaction);
    };
  }

  public async endAsync(): Promise<void> {
    this.isFull = false;
    await this.allowAsync();
  }

  public [Symbol.asyncDispose](): Promise<void> {
    return this.endAsync();
  }
}
