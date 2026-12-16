/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { WakeTurn } from "@noldova/teamrun.core";

export class FollowableWakeTurn extends WakeTurn {
  private readonly followable: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor() {
    super({});
  }

  public followableAsync(): Promise<void> {
    return this.followable.promise;
  }

  public override onFollowed(handler: () => void): void {
    super.onFollowed(handler);
    this.followable.resolve();
  }
}
