/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IToolDeadline } from "@noldova/desktop.runtime";

export class ShortToolDeadline implements IToolDeadline {
  public readonly default: number = 5_000;
  public readonly maximum: number = 10_000;
}
