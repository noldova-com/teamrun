/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class ClippedCase {
  public constructor(public readonly detail: MessageDetail, public readonly whole: string, public readonly opens: readonly string[],
    public readonly loading: string, public readonly retry: string, public readonly shown: string,
    public readonly text: string) {
  }
}
