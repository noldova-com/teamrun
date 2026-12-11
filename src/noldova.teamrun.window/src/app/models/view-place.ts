/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IViewOptions } from "@noldova/desktop.window";

export class ViewPlace implements IViewOptions {
  public readonly defaultGroup: number;
  public readonly defaultOrder: number;

  public constructor(defaultGroup: number, defaultOrder: number) {
    this.defaultGroup = defaultGroup;
    this.defaultOrder = defaultOrder;
  }
}
