/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class OrderedWork {
  private readonly urgent: (() => Promise<void>)[] = [];
  private readonly waiting: (() => Promise<void>)[] = [];
  private isWorking: boolean = false;

  public runAsync<T>(work: () => Promise<T>, isUrgent: boolean): Promise<T> {
    const result = Promise.withResolvers<T>();
    (isUrgent ? this.urgent : this.waiting).push(() => work().then(result.resolve, result.reject));
    if (!this.isWorking)
      void this.workAsync();
    return result.promise;
  }

  private async workAsync(): Promise<void> {
    this.isWorking = true;
    for (let next = this.take(); !Object.isUndefined(next); next = this.take())
      await next();
    this.isWorking = false;
  }

  private take(): (() => Promise<void>) | undefined {
    return this.urgent.shift() ?? this.waiting.shift();
  }
}
