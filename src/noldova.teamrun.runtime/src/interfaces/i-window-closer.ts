/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WindowIdParams } from "@noldova/teamrun.protocol";

export interface IWindowCloser {
  close(params: WindowIdParams): void;
}
