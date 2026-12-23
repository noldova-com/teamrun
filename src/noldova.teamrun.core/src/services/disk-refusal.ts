/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class DiskRefusal {
  public static isRefusal(error: unknown): boolean {
    return error instanceof Error && ("errcode" in error && Object.isNumber(error.errcode)
      && Resources.sqliteDiskCodes.includes(error.errcode % Resources.sqlitePrimaryCodes) || "code" in error && error.code === Resources.fullDiskCode);
  }
}
