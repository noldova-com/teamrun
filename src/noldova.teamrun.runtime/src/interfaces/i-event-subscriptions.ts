/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EventSubscription, IEventListener } from "@noldova/teamrun.core";

export interface IEventSubscriptions {
  subscribe(listener: IEventListener): EventSubscription;
}
