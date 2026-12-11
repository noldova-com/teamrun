/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IHostEventsListener } from "./i-host-events-listener";

export interface IHostEvents {
  covers(host: string, path: string): boolean;
  watch(host: string, path: string, listener: IHostEventsListener): void;
  unwatch(host: string, path: string, listener: IHostEventsListener): void;
}
