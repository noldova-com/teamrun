/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ISecretWait {
  watch(read: Promise<unknown>): void;
  awaitAsync<T>(read: Promise<T>): Promise<T>;
  untilStoppedAsync<T>(work: Promise<T>): Promise<T>;
}
