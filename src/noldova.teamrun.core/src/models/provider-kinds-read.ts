/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ProviderKindsRead {
  public readonly checksLatest: boolean;
  public isUnasked: boolean;
  public done: Promise<void> = Promise.resolve();

  public constructor(checksLatest: boolean, isUnasked: boolean) {
    this.checksLatest = checksLatest;
    this.isUnasked = isUnasked;
  }
}
