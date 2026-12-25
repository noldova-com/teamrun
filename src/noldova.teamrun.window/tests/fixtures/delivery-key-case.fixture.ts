/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageDelivery } from "@noldova/teamrun.protocol";

export class DeliveryKeyCase {
  public readonly way: string;
  public readonly delivery: MessageDelivery;
  public readonly options: KeyboardEventInit;

  public constructor(way: string, delivery: MessageDelivery, options: KeyboardEventInit) {
    this.way = way;
    this.delivery = delivery;
    this.options = options;
  }
}
