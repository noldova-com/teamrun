/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WindowsElevation } from "@noldova/desktop.runtime";

import "@noldova/context.core";

export class AppDataFolder {
  private static readonly ELEVATED_SUFFIX: string = "-elevated";

  public static of(data: string, elevation: WindowsElevation | null): string {
    return !Object.isNull(elevation) && elevation.isElevated() ? `${data}${AppDataFolder.ELEVATED_SUFFIX}` : data;
  }
}
