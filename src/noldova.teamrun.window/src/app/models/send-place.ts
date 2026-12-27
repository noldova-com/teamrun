/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PendingValue } from "./pending-value";

export class SendPlace {
  private readonly end: PendingValue<null> = new PendingValue();

  public readonly earlier: Promise<void> | null;
  public readonly left: Promise<void>;

  public constructor(earlier: Promise<void> | null) {
    this.earlier = earlier;
    this.left = Promise.all([earlier, this.end.promise]).then(() => undefined);
  }

  public leave(): void {
    this.end.resolve(null);
  }
}
