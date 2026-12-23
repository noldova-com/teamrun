/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITurnListener } from "@noldova/teamrun.core";

export class ForegroundAcpCommand {
  public readonly listener: ITurnListener;
  public readonly settled: PromiseWithResolvers<boolean> = Promise.withResolvers<boolean>();

  public constructor(listener: ITurnListener) {
    this.listener = listener;
  }
}
