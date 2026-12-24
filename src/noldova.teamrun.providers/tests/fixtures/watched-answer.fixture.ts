/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WatchedAnswer extends Promise<void> {
  private readonly waiting: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public static override get [Symbol.species](): PromiseConstructor {
    return Promise;
  }

  public constructor(answer: Promise<void>) {
    super(resolve => resolve(answer));
  }

  public get waitedFor(): Promise<void> {
    return this.waiting.promise;
  }

  public override then<T = void, E = never>(onDone?: ((value: void) => T | PromiseLike<T>) | null,
    onFailed?: ((reason: unknown) => E | PromiseLike<E>) | null): Promise<T | E> {
    this.waiting.resolve();
    return super.then(onDone, onFailed);
  }
}
