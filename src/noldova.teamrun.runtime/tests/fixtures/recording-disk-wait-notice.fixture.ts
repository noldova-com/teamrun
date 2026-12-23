/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IDiskWaitNotice } from "@noldova/teamrun.runtime";

export class RecordingDiskWaitNotice implements IDiskWaitNotice {
  public readonly calls: string[] = [];

  public show(): void {
    this.calls.push("show");
  }

  public hide(): void {
    this.calls.push("hide");
  }
}
