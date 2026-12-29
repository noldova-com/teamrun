/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IComputerZone } from "../../interfaces/i-computer-zone.js";
import { Resources } from "../../resources.js";

export class ComputerZone implements IComputerZone {
  public read(): string {
    if (Object.isUndefined(process.env[Resources.zoneVariable]))
      Reflect.deleteProperty(process.env, Resources.zoneVariable);
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
}
