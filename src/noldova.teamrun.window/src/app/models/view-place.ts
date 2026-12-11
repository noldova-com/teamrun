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
  public constructor(public readonly defaultGroup: number, public readonly defaultOrder: number) {
  }
}
