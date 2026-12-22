/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ProviderMode } from "@noldova/teamrun.protocol";

export class UnaskedLevel {
  public static readonly READS: number = 0;
  public static readonly UNRESTRICTED: number = 4;

  public static of(mode: ProviderMode | undefined, unknown: number): number {
    if (Object.isUndefined(mode))
      return unknown;
    if (mode.unrestricted)
      return UnaskedLevel.UNRESTRICTED;
    if (mode.editsUnasked)
      return 3;
    return mode.asksBeforeEdits ? 1 : mode.readOnly ? UnaskedLevel.READS : 2;
  }
}
