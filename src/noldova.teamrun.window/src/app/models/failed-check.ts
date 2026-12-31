/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Provider } from "@noldova/teamrun.protocol";

export class FailedCheck {
  public readonly message: string;
  private readonly checkedAt: string | null;

  public constructor(message: string, checkedAt: string | null) {
    this.message = message;
    this.checkedAt = checkedAt;
  }

  public isLatestOf(provider: Provider): boolean {
    return provider.lastCheckedAt === this.checkedAt;
  }
}
