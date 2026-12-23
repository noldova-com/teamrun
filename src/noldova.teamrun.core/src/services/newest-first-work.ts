/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class NewestFirstWork {
  private readonly waiting: (() => Promise<void>)[] = [];
  private isWorking: boolean = false;

  public runAsync<T>(work: () => Promise<T>): Promise<T> {
    const result = Promise.withResolvers<T>();
    this.waiting.push(() => work().then(result.resolve, result.reject));
    if (!this.isWorking)
      void this.workAsync();
    return result.promise;
  }

  private async workAsync(): Promise<void> {
    this.isWorking = true;
    for (let next = this.waiting.pop(); !Object.isUndefined(next); next = this.waiting.pop())
      await next();
    this.isWorking = false;
  }
}
