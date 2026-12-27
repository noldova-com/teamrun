/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComposerFanOut } from "./composer-fan-out";
import type { FanOutMessage } from "./fan-out-message";
import { PendingValue } from "./pending-value";

export class FanOutSend {
  private readonly message: PendingValue<FanOutMessage | null> = new PendingValue();
  private readonly delivered: Promise<boolean>;

  public constructor(fanOut: ComposerFanOut) {
    this.delivered = fanOut.send(this.message.promise);
  }

  public deliver(message: FanOutMessage): Promise<boolean> {
    this.message.resolve(message);
    return this.delivered;
  }

  public leave(): void {
    this.message.resolve(null);
  }
}
