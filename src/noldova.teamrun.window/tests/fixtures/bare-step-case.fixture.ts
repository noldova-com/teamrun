/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageStatus } from "@noldova/teamrun.protocol";

export class BareStepCase {
  public readonly status: MessageStatus;
  public readonly again: string | null;

  public constructor(status: MessageStatus, again: string | null) {
    this.status = status;
    this.again = again;
  }
}
