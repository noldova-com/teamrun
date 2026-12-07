/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IEventListener } from "@noldova/teamrun.core";

export class EventCallback implements IEventListener {
  private readonly callback: () => void;

  public constructor(callback: () => void) {
    this.callback = callback;
  }

  public onEvent(): void {
    this.callback();
  }
}
