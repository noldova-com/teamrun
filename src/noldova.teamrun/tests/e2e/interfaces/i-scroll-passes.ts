/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IFastPass } from "./i-fast-pass.ts";
import type { ISlowPass } from "./i-slow-pass.ts";

export interface IScrollPasses {
  readonly rowCount: number;
  readonly fast: IFastPass;
  readonly slow: ISlowPass;
}
