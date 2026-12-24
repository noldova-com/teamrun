/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LightRowLook } from "../models/light-row-look";

export interface ILightRowModel {
  readonly element: HTMLElement;
  readonly isLaidOut: boolean;
  readonly look: () => LightRowLook | null;
}
